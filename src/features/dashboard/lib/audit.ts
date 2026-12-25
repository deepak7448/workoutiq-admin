/* Audit lines, as in the prototype: "{name} ({role}) {action} {target}". The server sends the names it may
   (AuditRow.who_name / target_name / report type): never an app user's, so a person is "an app user" here;
   config settings and old 3D body lines are labelled here. */
import { hasCopy, t, tk } from '@/shared/copy';
import type { AuditRow } from '@/shared/lib/api/types';
import { CONFIG_TARGETS, configLabel, roleLabel } from '@/shared/lib/people';
import { AREA_ICONS } from '@/shared/layout/SideNav';
import type { IconName } from '@/shared/ui/Icon';

const REPORT_TYPE = { content_error: 'reports.type_content_error', bug: 'reports.type_bug', coach_answer: 'reports.type_coach_answer' } as const;

/** The verb of an audit action ("suspended", "published"). An action the copy doesn't know shows its id. */
export function actionLabel(action: string): string {
  const key = `dashboard.audit_actions.${action}`;
  return hasCopy(key) ? tk(key) : action;
}

export function targetLabel(e: AuditRow): string {
  const tg = e.target;
  if (tg.type === 'report') {
    return e.report ? t('dashboard.audit_target_report', { type: t(REPORT_TYPE[e.report.type]) }) : tg.id;
  }
  if (CONFIG_TARGETS.includes(tg.type)) return configLabel(tg.id);
  if (tg.type === 'anatomy') {
    return tg.version ? t('dashboard.audit_target_version', { version: tg.version }) : t('anatomy.card_title');
  }
  if (tg.type === 'user') return t(e.action.startsWith('staff.') ? 'dashboard.audit_target_staff' : 'dashboard.audit_target_user');
  return e.target_name ?? tg.name ?? tg.id;
}

/** Who made the change: a name, "An app user" (the server never names one), or the system (who is null). */
export function whoLabel(e: AuditRow): string {
  if (!e.who) return t('common.system');
  return e.role === 'user' ? t('dashboard.audit_app_user') : e.who_name ?? t('common.unnamed_staff');
}

/** A person changing their own account ("changed their password"), or null for any other change. */
function selfAction(e: AuditRow): string | null {
  const key = `dashboard.audit_self_actions.${e.action}`;
  return e.target.type === 'user' && e.target.id === e.who && hasCopy(key) ? tk(key) : null;
}

/** The "who" at the start of every audit line: "Meera K. (Admin)", "System" or "An app user" (shown bold). */
export function auditWho(e: AuditRow): string {
  return e.role === 'user' || e.role === 'system' ? whoLabel(e) : `${whoLabel(e)} (${roleLabel(e.role)})`;
}

/** "Meera K. (Admin) suspended an app user" */
export function auditLine(e: AuditRow): string {
  // A server task or script has no role to show beside "System".
  const own = selfAction(e);
  if (own) return t('dashboard.audit_line_self', { name: auditWho(e), action: own });
  if (e.role === 'system') return t('dashboard.audit_line_system', { name: whoLabel(e), action: actionLabel(e.action), target: targetLabel(e) });
  return t('dashboard.audit_line', { name: whoLabel(e), role: roleLabel(e.role), action: actionLabel(e.action), target: targetLabel(e) });
}

/** The Action column of All changes: the verb and its item in one sentence ("suspended Ishaan T."). */
export const actionSentence = (e: AuditRow) => selfAction(e) ?? `${actionLabel(e.action)} ${targetLabel(e)}`;

/** The kind of a change: its tag on the dashboard's Recent changes. */
export type AuditKind = 'staff' | 'user' | 'config' | 'content' | 'report' | 'anatomy';

/** The admin area of each content target, so its row shows that area's nav icon. */
const CONTENT_AREA: Partial<Record<string, keyof typeof AREA_ICONS>> = {
  exercise: 'exercises', muscle: 'muscles', muscle_group: 'muscles', media: 'media', program: 'programs', food: 'nutrition', featured: 'featured',
};

/** The kind of a change and the icon of its row, from the target type and the action. */
export function auditKind(e: AuditRow): { kind: AuditKind; icon: IconName } {
  const type = e.target.type;
  if (type === 'user') {
    if (e.action.startsWith('staff.')) return { kind: 'staff', icon: 'person_add' };
    return { kind: 'user', icon: e.action === 'google.link' ? 'link' : 'person' };
  }
  if (CONFIG_TARGETS.includes(type)) return { kind: 'config', icon: 'settings' };
  if (type === 'report') return { kind: 'report', icon: 'flag' };
  if (type === 'anatomy') return { kind: 'anatomy', icon: AREA_ICONS.anatomy };
  // a mapping change targets its exercise, but it was made on the Muscle mapping screen
  if (e.action === 'mapping.edit') return { kind: 'content', icon: AREA_ICONS.mapping };
  const area = CONTENT_AREA[type];
  return { kind: 'content', icon: area ? AREA_ICONS[area] : 'edit_note' };
}
