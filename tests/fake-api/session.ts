/* TEST-ONLY. The fake backend's session: kept in sessionStorage (validated on read), re-checked against the staff list on every
   call. */
import type { Session } from '@/shared/types/admin';
import type { Id, StaffRole } from '@/shared/types/data';
import { ApiError } from '@/shared/lib/api/errors';
import { readSession, writeSession } from '@/shared/lib/api/sessionStore';
import type { DbShape } from './types';
import { ADMIN_DEMO } from './data';
import { getDb } from './store';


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

/** Tests: sign in as the seed's staff account for a role, without the form (null signs out). Not part of AdminApi. */
export function devSignInAs(role: StaffRole | null): Session | null {
  if (!role) { writeSession(null); return null; }
  const acct = ADMIN_DEMO.admin_staff.accounts.find((a) => a.role === role);
  if (!acct) throw new Error(`no staff account for ${role}`);
  const s = sessionFor(acct.user_id);
  writeSession(s);
  return s;
}
