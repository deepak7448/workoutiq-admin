'use client';
/* Sign in (prototype screen 0 / 0a): a staff email + password, checked by the backend through NextAuth. Field
   errors sit under each field; a wrong email/password, a non-staff or suspended account shows one line above the
   form; offline / server failures are error toasts via useAction. After sign-in the user goes to ?next= when it is
   a same-origin admin path, else the dashboard. Sent here by the page gate for an idle or expired session
   (?ended=), it says why and signs that session out (NextAuth and the backend). */
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { t } from '@/shared/copy';
import { useAction } from '@/shared/hooks/useAction';
import { useInvalidToast } from '@/shared/hooks/useInvalidToast';
import { getApi } from '@/shared/lib/api';
import { fieldTexts, msgText } from '@/shared/lib/api/msg';
import { clearQueryCache } from '@/shared/lib/api/query';
import { ackSessionEnded, sessionEndNote } from '@/shared/lib/api/sessionEnd';
import { isSessionEnd, sessionEndMsg } from '@/shared/lib/api/sessionLimits';
import { readSession } from '@/shared/lib/api/sessionStore';
import { focusPageTitle, requestTitleFocus, takeTitleFocusRequest } from '@/shared/lib/focus';
import { safeNext } from '@/shared/lib/nav';
import { Button, IconButton } from '@/shared/ui/Button';
import { FieldError } from '@/shared/ui/Field';
import { Icon } from '@/shared/ui/Icon';
import { NoteBox } from '@/shared/ui/States';
import { useAnnounce } from '@/shared/store/announce';
import { Brand } from '@/shared/layout/Brand';
import { useSession } from '../lib/session';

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
  const invalid = useInvalidToast();
  const say = useAnnounce();
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [show, setShow] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [err, setErr] = useState('');
  const [ended, setEnded] = useState(() => sessionEndNote() ?? (endedBy ? sessionEndMsg(endedBy) : null));

  useEffect(() => { if (me && me !== refused.current) router.replace(next); }, [me, next, router]);
  useEffect(() => { if (endedBy) void getApi().auth.signOut().catch(() => undefined); }, [endedBy]);
  // arriving after Sign out: focus this page's title, not <body>
  useEffect(() => { if (takeTitleFocusRequest()) focusPageTitle(); }, []);
  // sent here because the session ended (idle, time limit, suspended, signed out elsewhere, role changed): say so once
  useEffect(() => { if (ended) { ackSessionEnded(); say(msgText(ended)); } }, [ended, say]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErr('');
    const r = await act.run((signal) => getApi().auth.signIn(email, pw, { signal }), { kind: 'signin', label: t('sign_in.submit'), busy: t('sign_in.loading') });
    if (r.ok) {
      setErrors({});
      setEnded(null);
      clearQueryCache();
      say(''); // the "Signing in" announcement is over; the dashboard's title takes focus next
      requestTitleFocus();
      return;
    }
    if (r.error.kind !== 'validation') return;
    const fe = fieldTexts(r.error.fields);
    setErrors(fe);
    if (Object.keys(fe).length) invalid(fe, fe.email ? 'si-email' : 'si-pw');
    else if (r.error.msg) { setErr(msgText(r.error.msg)); document.getElementById('si-email')?.focus(); }
  };

  const emailDesc = [errors.email ? 'si-email-e' : '', err ? 'si-err' : ''].filter(Boolean).join(' ') || undefined;
  return (
    <div className="card signin stack">
      <Brand />
      <h1 className="title" tabIndex={-1} data-page-title>{t('sign_in.title')}</h1>
      {ended && !err && <NoteBox icon="logout">{msgText(ended)}</NoteBox>}
      {err && <p className="st-act" id="si-err" role="alert"><Icon name="error" /><span>{err}</span></p>}
      <form className="stack" noValidate onSubmit={submit}>
        <div className="fld">
          <label htmlFor="si-email">{t('sign_in.email_label')}</label>
          <input className="in" id="si-email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)}
            aria-invalid={errors.email ? true : undefined} aria-describedby={emailDesc} />
          {errors.email && <FieldError id="si-email-e">{errors.email}</FieldError>}
        </div>
        <div className="fld">
          <label htmlFor="si-pw">{t('sign_in.password_label')}</label>
          <div className="pw">
            <input className="in" id="si-pw" type={show ? 'text' : 'password'} autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)}
              aria-invalid={errors.password ? true : undefined} aria-describedby={errors.password ? 'si-pw-e' : undefined} />
            <IconButton icon={show ? 'visibility_off' : 'visibility'} label={t('sign_in.show_password')} aria-pressed={show} onClick={() => setShow((v) => !v)} />
          </div>
          {errors.password && <FieldError id="si-pw-e">{errors.password}</FieldError>}
        </div>
        {act.statusSlot}
        <Button type="submit" id="si-submit" variant="primary" {...act.buttonProps}>{t('sign_in.submit')}</Button>
      </form>
    </div>
  );
}
