/* Audit lines, as in the prototype: "{name} ({role}) {action} {target}". The server sends names it knows
   (AuditRow.who_name / target_name / report); config settings and anatomy models are labelled here. */
import { hasCopy, t, tk } from '@/shared/copy';
import type { AuditRow } from '@/shared/lib/api/types';
import { configLabel, roleLabel } from '@/shared/lib/people';

const REPORT_TYPE = { content_error: 'reports.type_content_error', bug: 'reports.type_bug', coach_answer: 'reports.type_coach_answer' } as const;
const MODEL = { male: 'anatomy.model_male', female: 'anatomy.model_female' } as const;

/** The verb of an audit action ("suspended", "published"). An action the copy doesn't know shows its id. */
export function actionLabel(action: string): string {
  const key = `dashboard.audit_actions.${action}`;
  return hasCopy(key) ? tk(key) : action;
}

export function targetLabel(e: AuditRow): string {
  const tg = e.target;
  if (tg.type === 'report') {
    return e.report
      ? t('dashboard.audit_target_report', { type: t(REPORT_TYPE[e.report.type]), name: e.report.reporter_name })
      : tg.id;
  }
  if (tg.type === 'config') return configLabel(tg.id);
  if (tg.type === 'anatomy') {
    const model = tg.id === 'male' || tg.id === 'female' ? t(MODEL[tg.id]) : tg.id;
    return tg.version ? t('dashboard.audit_target_version', { model, version: tg.version }) : t('anatomy.card_title', { model });
  }
  return e.target_name ?? tg.name ?? tg.id;
}

/** "Meera K. (Admin) suspended Ishaan T." */
export function auditLine(e: AuditRow): string {
  return t('dashboard.audit_line', { name: e.who_name, role: roleLabel(e.role), action: actionLabel(e.action), target: targetLabel(e) });
}

/** The Action column of All changes: the verb and its item in one sentence ("suspended Ishaan T."). */
export const actionSentence = (e: AuditRow) => `${actionLabel(e.action)} ${targetLabel(e)}`;
