/* Audit lines, as in the prototype: "{name} ({role}) {action} {target}". The server sends the names it may
   (AuditRow.who_name / target_name / report type): never an app user's, so a person is "an app user" here;
   config settings and old 3D body lines are labelled here. */
import { hasCopy, t, tk } from '@/shared/copy';
import type { AuditRow } from '@/shared/lib/api/types';
import { CONFIG_TARGETS, configLabel, roleLabel } from '@/shared/lib/people';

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
  if (tg.type === 'user') return t('dashboard.audit_target_user');
  return e.target_name ?? tg.name ?? tg.id;
}

/** Who made the change: a name, or the system (a server task or the seed command, who is null). */
export const whoLabel = (e: AuditRow): string => (e.who ? e.who_name ?? t('common.unnamed_staff') : t('common.system'));

/** "Meera K. (Admin) suspended an app user" */
export function auditLine(e: AuditRow): string {
  // A server task or script has no role to show beside "System".
  if (e.role === 'system') return t('dashboard.audit_line_system', { name: whoLabel(e), action: actionLabel(e.action), target: targetLabel(e) });
  return t('dashboard.audit_line', { name: whoLabel(e), role: roleLabel(e.role), action: actionLabel(e.action), target: targetLabel(e) });
}

/** The Action column of All changes: the verb and its item in one sentence ("suspended Ishaan T."). */
export const actionSentence = (e: AuditRow) => `${actionLabel(e.action)} ${targetLabel(e)}`;
