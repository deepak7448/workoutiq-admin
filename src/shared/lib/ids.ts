/* Record ids from the URL are untrusted: only snake_case-ish ids (as in the seed data) reach the API. Anything else
   is treated as "no such record" without a request. */
const RX_ID = /^[a-z0-9][a-z0-9_-]{0,79}$/;

export const isSafeId = (raw: unknown): raw is string => typeof raw === 'string' && RX_ID.test(raw);
