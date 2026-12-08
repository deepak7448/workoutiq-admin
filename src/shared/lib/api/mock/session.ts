/* The demo server's session: kept in localStorage (validated on read), re-checked against the staff list on every
   call. */
import { ADMIN_DEMO } from '@/shared/data/admin';
import type { DbShape, Session } from '@/shared/types/admin';
import type { Id, StaffRole } from '@/shared/types/data';
import { ApiError } from '../errors';
import { readSession, writeSession } from './sessionStore';
import { getDb } from './store';

export { readSession, writeSession, subscribeSession, __resetSessionForTests } from './sessionStore';

/** The server's view of who is calling: the stored session, re-checked against the staff list on every call. The
    account must still be staff and active, and the stored role must be the server's (a session edited in storage,
    or one from before a role change, is not trusted: it ends, and the user signs in again). */
export function caller(db: DbShape): Session {
  const s = readSession();
  if (!s) throw new ApiError('unauthenticated');
  const staff = ADMIN_DEMO.admin_staff.accounts.find((a) => a.user_id === s.userId);
  const u = db.users.find((x) => x.id === s.userId);
  if (!staff || !u || u.status !== 'active' || staff.role !== s.role) throw new ApiError('unauthenticated');
  return { ...s, role: staff.role };
}

export function sessionFor(userId: Id): Session {
  const db = getDb();
  const u = db.users.find((x) => x.id === userId);
  const staff = ADMIN_DEMO.admin_staff.accounts.find((a) => a.user_id === userId);
  if (!u || !staff) throw new Error(`no staff account ${userId}`);
  return { userId: u.id, role: staff.role, name: u.display_name, email: u.email };
}

/** Review tools: is this role's sample account suspended right now (in the demo data, not the seed)? */
export function staffSuspended(role: StaffRole): boolean {
  const acct = ADMIN_DEMO.admin_staff.accounts.find((a) => a.role === role);
  return getDb().users.find((u) => u.id === acct?.user_id)?.status === 'suspended';
}

/** Review tools only ("Sign in as"): skips the form, like the prototype's sidebar. Not part of AdminApi. A suspended
    account can't sign in this way either: it rejects with the Sign-in form's suspended message. */
export function devSignInAs(role: StaffRole | null): Session | null {
  if (!role) { writeSession(null); return null; }
  const acct = ADMIN_DEMO.admin_staff.accounts.find((a) => a.role === role);
  if (!acct) throw new Error(`no staff account for ${role}`);
  if (staffSuspended(role)) throw new ApiError('validation', { message: { key: 'sign_in.error_suspended' } });
  const s = sessionFor(acct.user_id);
  writeSession(s);
  return s;
}

