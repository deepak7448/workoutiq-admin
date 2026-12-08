/* App config rules (pure). Own module so the App config screen doesn't pull in every content rule
   (content.ts re-exports these for existing callers). */
import type { Msg } from '@/shared/lib/api/errors';

export function validateMaintenance(v: string, max: number): Msg | null {
  return v.length > max ? { key: 'config.maintenance_too_long', params: { max } } : null;
}
export function validateMinVersion(v: string, pattern: string): Msg | null {
  return new RegExp(pattern).test(v.trim()) ? null : { key: 'config.min_version_format' };
}
