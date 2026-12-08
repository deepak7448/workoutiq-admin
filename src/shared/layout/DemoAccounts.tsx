'use client';
/* Demo build only (IS_DEMO): the sample staff accounts (one per role, admin_demo.json admin_staff) and the labelled
   demo password from demo.json (prototype mock data, not a secret). Shown on the sign-in page, where "Use this
   account" fills the form, and in Review tools. Loaded lazily (it pulls in demo.json): import it with next/dynamic. */
import { t, tk } from '@/shared/copy';
import { ADMIN_DEMO } from '@/shared/data/admin';
import { DEMO_AUTH } from '@/shared/data/content';
import type { StaffRole } from '@/shared/types/data';
import { Button } from '@/shared/ui/Button';
import { SampleTag } from '@/shared/ui/Tag';

export interface DemoAccount { role: StaffRole; email: string }

/** One account per staff role, in the order admin_demo.json lists them. */
export function demoAccounts(): DemoAccount[] {
  const people = new Map(ADMIN_DEMO.users.map((u) => [u.id, u]));
  return ADMIN_DEMO.admin_staff.accounts
    .map((a) => ({ role: a.role, email: people.get(a.user_id)?.email ?? '' }))
    .filter((a) => a.email);
}

export const DEMO_PASSWORD = DEMO_AUTH.demo_password;

export function DemoAccounts({ onUse, headingLevel = 2 }: { onUse?: (email: string, password: string, role: StaffRole) => void; headingLevel?: 2 | 3 }) {
  const H = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <section className="demo-acc" aria-labelledby="demo-acc-h">
      <div className="demo-acc-head">
        <H className="lbl" id="demo-acc-h">{t('demo_accounts.title')}</H>
        <SampleTag />
      </div>
      <ul className="demo-acc-list">
        {demoAccounts().map((a) => {
          const role = tk(`top_bar.role_${a.role}`);
          return (
            <li key={a.role}>
              <span className="demo-acc-who"><b>{role}</b><span className="mono">{a.email}</span></span>
              {onUse && (
                <Button size="sm" aria-label={t('demo_accounts.use_label', { role, email: a.email })} onClick={() => onUse(a.email, DEMO_PASSWORD, a.role)}>
                  {t('demo_accounts.use')}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      <p className="cap">{t('demo_accounts.password_line', { pw: DEMO_PASSWORD })}</p>
    </section>
  );
}
