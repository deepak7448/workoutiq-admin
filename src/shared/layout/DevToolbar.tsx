'use client';
/* Review tools (demo build only, IS_DEMO): the admin prototype's sidebar controls for reviewers. Not product UI:
   sign in as a role, simulate the connection, pick what the next upload returns, reset the demo data.
   The panel floats over the side nav, so it behaves like a popover: Escape (focus back on the toggle) or a click
   outside it closes it. */
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { t, tk } from '@/shared/copy';
import { useConnectionMode } from '@/shared/hooks/useConnection';
import { MODES, setMode } from '@/shared/lib/api/connection';
import { devSignInAs, staffSuspended } from '@/shared/lib/api/mock/server';
import { GLB_SCENARIOS, MEDIA_SCENARIOS, getScenarios, setScenario, subscribeScenarios, type GlbScenario, type MediaScenario } from '@/shared/lib/api/mock/scenarios';
import { resetDb } from '@/shared/lib/api/mock/store';
import { clearQueryCache } from '@/shared/lib/api/query';
import { requestTitleFocus } from '@/shared/lib/focus';
import { STAFF_ROLES } from '@/shared/lib/rbac';
import { useConfirmLeave } from '@/shared/store/navGuard';
import { useToast } from '@/shared/store/toast';
import type { StaffRole } from '@/shared/types/data';
import { useSession } from '@/features/auth/lib/session';
import { Button } from '@/shared/ui/Button';
import { SelectField } from '@/shared/ui/Field';
import { NoteBox } from '@/shared/ui/States';
import { DemoAccounts } from './DemoAccounts';

const scenarioSnap = () => getScenarios();

export function DevToolbar() {
  const [open, setOpen] = useState(false);
  const me = useSession();
  const mode = useConnectionMode();
  const scen = useSyncExternalStore(subscribeScenarios, scenarioSnap, scenarioSnap);
  const toast = useToast();
  const router = useRouter();
  const confirmLeave = useConfirmLeave();
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      setOpen(false);
      root.current?.querySelector<HTMLElement>('.devtools-toggle')?.focus();
    };
    const onDown = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('pointerdown', onDown); };
  }, [open]);

  const signInAs = (v: string) => confirmLeave(() => {
    const role = (STAFF_ROLES as readonly string[]).includes(v) ? (v as StaffRole) : null;
    // a suspended sample account is refused, as the Sign-in form refuses it
    if (role && staffSuspended(role)) { toast.show(t('sign_in.error_suspended'), 'error', { key: 'dev' }); return; }
    devSignInAs(role);
    clearQueryCache();
    toast.show(role ? t('sidebar.role_now', { role: tk(`top_bar.role_${role}`) }) : t('top_bar.signed_out_toast'), 'info', { key: 'dev' });
    if (!role) { requestTitleFocus(); router.replace('/sign-in'); }
  });

  return (
    <aside className="devtools" aria-label={t('sidebar.title')} ref={root}>
      {open && (
        <div className="card devtools-panel" id="devtools-panel">
          <h2 className="h3">{t('sidebar.title')}</h2>
          <SelectField label={t('sidebar.sign_in_as')} value={me?.role ?? ''} placeholder={t('sidebar.sign_in_as_signed_out')}
            options={STAFF_ROLES.map((r) => {
              const label = tk(`sidebar.sign_in_as_${r}`);
              return { value: r, label: staffSuspended(r) ? t('sidebar.sign_in_as_suspended', { role: label }) : label };
            })} onChange={(e) => signInAs(e.target.value)} />
          <SelectField label={t('sidebar.simulate_connection')} value={mode} placeholder={null}
            options={MODES.map((m) => ({ value: m.id, label: tk(`sidebar.connection_${m.id}`) }))}
            onChange={(e) => { setMode(e.target.value as typeof mode); toast.show(t('sidebar.sim_now', { mode: tk(`sidebar.connection_${e.target.value}`) }), 'info', { key: 'dev' }); }} />
          <SelectField label={t('sidebar.upload_scenario')} help={t('sidebar.upload_scenario_note_web')} value={scen.glb} placeholder={null}
            options={GLB_SCENARIOS.map((s) => ({ value: s, label: tk(`sidebar.upload_scenario_${s}`) }))} onChange={(e) => setScenario('glb', e.target.value as GlbScenario)} />
          <SelectField label={t('sidebar.media_scenario')} help={t('sidebar.media_scenario_note')} value={scen.media} placeholder={null}
            options={MEDIA_SCENARIOS.map((s) => ({ value: s, label: tk(`sidebar.media_scenario_${s}`) }))} onChange={(e) => setScenario('media', e.target.value as MediaScenario)} />
          <div className="stack tight sec-sm">
            <p className="cap">{t('shell.review_reset_note')}</p>
            <div><Button size="sm" icon="restart_alt" onClick={() => confirmLeave(() => { resetDb(); clearQueryCache(); toast.show(t('sidebar.reset_done'), 'info', { key: 'dev' }); })}>{t('sidebar.reset_now')}</Button></div>
          </div>
          <div className="stack tight sec-sm">
            <p className="cap">{t('sidebar.staff_accounts_note')}</p>
            <DemoAccounts headingLevel={3} />
          </div>
          <NoteBox icon="science">{t('sidebar.sample_note')}</NoteBox>
        </div>
      )}
      <Button size="sm" className="devtools-toggle" icon={open ? 'close' : 'construction'} aria-expanded={open} aria-controls="devtools-panel" onClick={() => setOpen((v) => !v)}>
        <span className="devtools-lbl">{t(open ? 'shell.review_tools_close' : 'shell.review_tools_open')}</span>
      </Button>
    </aside>
  );
}
