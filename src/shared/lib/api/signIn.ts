/* The Sign-in form's own checks, the same in both API modes (the server checks again). */
import type { FieldErrors } from '@/shared/lib/domain/content';

const EMAIL_RX = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Field errors for an empty or malformed email and an empty password; null when the form can be sent. */
export function checkSignIn(email: string, password: string): FieldErrors | null {
  const fields: FieldErrors = {};
  const em = email.trim();
  if (!em) fields.email = { key: 'sign_in.error_email_required' };
  else if (!EMAIL_RX.test(em)) fields.email = { key: 'sign_in.error_email_format' };
  if (!password) fields.password = { key: 'sign_in.error_password_required' };
  return Object.keys(fields).length ? fields : null;
}
