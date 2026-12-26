'use client';
/* Sign in (prototype screen 0 / 0a): a staff email + password, checked by the backend through NextAuth. Field
   errors sit under each field; a wrong email/password, a non-staff or suspended account or too many tries shows one
   danger box above the form (titled per reason) and takes focus; offline / server failures are error toasts via
   useAction. Layout from the user's mockup (2026-12-26): a brand panel with a picture on the left (on top, compact,
   on narrow screens), the form on the right. "Remember me" asks the server for a longer session. No "Forgot
   password?" link (user 2026-12-26: left out). After sign-in the user goes to ?next= when it is a same-origin admin path, else the dashboard. Sent here by the page gate for an expired session
   (?ended=), it says why and signs that session out (NextAuth and the backend). */
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { t, type CopyKey } from '@/shared/copy';
import { useAction } from '@/shared/hooks/useAction';
import { useLiveErrors } from '@/shared/hooks/useLiveErrors';
import { Wordmark } from '@/shared/layout/Brand';
import { getApi } from '@/shared/lib/api';
import type { Msg } from '@/shared/lib/api/errors';
import { fieldTexts, msgText } from '@/shared/lib/api/msg';
import { clearQueryCache } from '@/shared/lib/api/query';
import { ackSessionEnded, sessionEndNote } from '@/shared/lib/api/sessionEnd';
import { isSessionEnd, SESSION_EXPIRED_MSG } from '@/shared/lib/api/sessionLimits';
import { readSession } from '@/shared/lib/api/sessionStore';
import { focusPageTitle, requestTitleFocus, takeTitleFocusRequest } from '@/shared/lib/focus';
import { safeNext } from '@/shared/lib/nav';
import { checkSignIn } from '@/shared/lib/api/signIn';
import { Button, IconButton } from '@/shared/ui/Button';
import { FieldError } from '@/shared/ui/Field';
import { Icon, type IconName } from '@/shared/ui/Icon';
import { LogoMark } from '@/shared/ui/LogoMark';
import { SignInArt } from '@/shared/ui/SignInArt';
import { AlertBox, NoteBox } from '@/shared/ui/States';
import { Tag } from '@/shared/ui/Tag';
import { useAnnounce } from '@/shared/store/announce';
import { useSession } from '../lib/session';

/** The refusal's title and icon, by its message key; any other refusal (wrong email or password) is the default. */
const REFUSALS: Record<string, { title: CopyKey; icon: IconName }> = {
  'sign_in.not_staff': { title: 'sign_in.not_staff_title', icon: 'shield_alert' },
  'sign_in.error_suspended': { title: 'sign_in.suspended_title', icon: 'block' },
  'errors.rate_limited': { title: 'sign_in.rate_limited_title', icon: 'schedule' },
};
const DEFAULT_REFUSAL = { title: 'sign_in.error_title', icon: 'error' } as const;

const FIELD_ID = (path: string) => (path === 'email' ? 'si-email' : 'si-pw');

export function SignInForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get('next'));
  const endedParam = params.get('ended');
  const endedBy = isSessionEnd(endedParam) ? endedParam : null;
  // the page gate refused this tab's session: its stored name must not send the user straight back
  const refused = useRef(endedBy ? readSession() : null);
  const me = useSession();
  const act = useAction('signin');
  const say = useAnnounce();
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [show, setShow] = useState(false);
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  // live checks with the same rules the sign-in call checks before it sends anything
  const live = useLiveErrors(useMemo(() => fieldTexts(checkSignIn(email, pw) ?? {}), [email, pw]), FIELD_ID);
  const errors = useMemo(() => ({ ...serverErrors, ...live.errors }), [serverErrors, live.errors]);
  /** Typing in a field drops what the server said about it. */
  const edited = useCallback((field: 'email' | 'password') => setServerErrors(({ [field]: _gone, ...rest }) => rest), []);
  const [err, setErr] = useState<Msg | null>(null);
  const [ended, setEnded] = useState(() => sessionEndNote() ?? (endedBy ? SESSION_EXPIRED_MSG : null));

  useEffect(() => { if (me && me !== refused.current) router.replace(next); }, [me, next, router]);
  useEffect(() => { if (endedBy) void getApi().auth.signOut().catch(() => undefined); }, [endedBy]);
  // arriving after Sign out: focus this page's title, not <body>
  useEffect(() => { if (takeTitleFocusRequest()) focusPageTitle(); }, []);
  // sent here because the session ended (time limit, suspended, signed out elsewhere, role changed): say so once
  useEffect(() => { if (ended) { ackSessionEnded(); say(msgText(ended)); } }, [ended, say]);
  // a refusal takes focus, so it is read out and the next Tab goes back into the form
  useEffect(() => { if (err) document.getElementById('si-err')?.focus(); }, [err]);

  /** Both fields filled: until then the button looks off and does nothing (user 2026-12-24). */
  const ready = email.trim() !== '' && pw !== '';
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    // Read the fields themselves too: a browser's autofill can fill them without React seeing it.
    const form = e.currentTarget.elements;
    const em = (form.namedItem('email') as HTMLInputElement | null)?.value ?? email;
    const p = (form.namedItem('password') as HTMLInputElement | null)?.value ?? pw;
    if (!em.trim() || !p) return;
    if (em !== email) setEmail(em);
    if (p !== pw) setPw(p);
    setErr(null);
    const r = await act.run((signal) => getApi().auth.signIn(em, p, { signal }), { kind: 'signin', label: t('sign_in.submit'), busy: t('sign_in.loading') });
    if (r.ok) {
      setServerErrors({});
      setEnded(null);
      clearQueryCache();
      say(''); // the "Signing in" announcement is over; the dashboard's title takes focus next
      requestTitleFocus();
      return;
    }
    if (r.error.kind !== 'validation') return;
    const fe = fieldTexts(r.error.fields);
    setServerErrors(fe);
    // Two fields: their own red lines say it all, so no counting toast (user 2026-12-24); focus goes to the first.
    if (Object.keys(fe).length) document.getElementById(fe.email ? 'si-email' : 'si-pw')?.focus();
    else if (r.error.msg) setErr(r.error.msg);
  };

  const emailDesc = [errors.email ? 'si-email-e' : '', err ? 'si-err' : ''].filter(Boolean).join(' ') || undefined;
  const refusal = err ? REFUSALS[err.key] ?? DEFAULT_REFUSAL : null;
  return (
    <div className="card signin">
      <div className="signin-intro">
        <div className="brand">
          <span className="brand-tile"><LogoMark /></span>
          <Wordmark />
        </div>
        <Tag tone="accent">{t('shell.console_name')}</Tag>
        <p className="signin-hero">{t('sign_in.hero_title')}</p>
        <p className="signin-hero-lead">{t('sign_in.hero_lead')}</p>
        <SignInArt />
      </div>
      <div className="signin-main stack">
        <header className="signin-head">
          <Tag icon="shield_check" tone="strong">{t('sign_in.staff_tag')}</Tag>
        </header>
        <h1 className="title" tabIndex={-1} data-page-title>{t('sign_in.title')}</h1>
        <p className="lead">{t('sign_in.lead')}</p>
        {ended && !err && <NoteBox icon="logout">{msgText(ended)}</NoteBox>}
        {err && refusal && <AlertBox id="si-err" icon={refusal.icon} title={t(refusal.title)}>{msgText(err)}</AlertBox>}
        <form className="stack" noValidate onSubmit={submit} onBlur={live.onBlur}>
          <div className="fld">
            <label htmlFor="si-email">{t('sign_in.email_label')}</label>
            <div className="in-lead">
              <Icon name="mail" />
              <input className="in" id="si-email" name="email" type="email" autoComplete="username" placeholder={t('sign_in.placeholders.email')} value={email} onChange={(e) => { setEmail(e.target.value); edited('email'); }}
                aria-invalid={errors.email ? true : undefined} aria-describedby={emailDesc} />
            </div>
            {errors.email && <FieldError id="si-email-e">{errors.email}</FieldError>}
          </div>
          <div className="fld">
            <label htmlFor="si-pw">{t('sign_in.password_label')}</label>
            <div className="pw in-lead">
              <Icon name="lock" />
              <input className="in" id="si-pw" name="password" type={show ? 'text' : 'password'} autoComplete="current-password" placeholder={t('sign_in.placeholders.password')} value={pw} onChange={(e) => { setPw(e.target.value); edited('password'); }}
                aria-invalid={errors.password ? true : undefined} aria-describedby={errors.password ? 'si-pw-e' : undefined} />
              <IconButton icon={show ? 'visibility_off' : 'visibility'} label={t('sign_in.show_password')} aria-pressed={show} onClick={() => setShow((v) => !v)} />
            </div>
            {errors.password && <FieldError id="si-pw-e">{errors.password}</FieldError>}
          </div>
          {act.statusSlot}
          <Button type="submit" id="si-submit" variant="primary" icon="login" data-off={!ready || undefined} {...act.buttonProps}>{t('sign_in.submit')}</Button>
        </form>
        <p className="signin-foot"><Icon name="shield_check" /><span>{t('sign_in.footer')}</span></p>
      </div>
    </div>
  );
}
