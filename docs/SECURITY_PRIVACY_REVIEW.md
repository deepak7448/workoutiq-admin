# workoutIQ admin: security and DPDP privacy review

- **Date:** 2026-12-23
- **Reviewer:** security-auditor
- **Scope:** `workoutiq-admin/` (Next.js 16.5.0, React 19, next-auth 4.24.15) as connected today to the live API
  (`https://workoutiq-backend.fastapicloud.dev/api/v1`) through the admin's own `/api/v1` forwarder. The backend was
  read only to confirm what the admin receives (roles, fields, audit, deletion, retention, grievance contact). The
  backend itself was audited in earlier phases.

**How this was done:**
- Read-only: the code was read, nothing was built or run.
- No call was made to the live server (no sign-in, no GET). Findings about the forwarder are from reading the code
  and the Next.js / Starlette behaviour, not from probes.
- `.env.local` was inspected for its keys, file mode, git status and the secret's length only. Its value was never
  printed; a byte search confirmed it is not in the `.next` build output.
- `npm audit` was not run (it needs the network). See S15.

**Verdict: CHANGES REQUESTED.** There are no critical or high findings. The main issues are staff session length,
no second factor for staff, and sign-in limits that every staff member now shares.

**This is not a statement of compliance.** The DPDP section below is a gap assessment. Every legal point in it
needs confirmation by legal counsel.

---

## 1. Summary

| Severity | Count | Of which already known (pending.md / earlier audits) |
|---|---|---|
| Critical | 0 | 0 |
| High | 0 | 0 |
| Medium | 3 | 1 (S3 = pending "Admin ↔ API integration", decide with the user) |
| Low | 9 | 2 (S10 CSP `unsafe-inline`, S11 storage CORS `*`) |
| Info | 3 | 0 |

DPDP gaps: 24 across areas A–I (section 4). The most important are listed in section 5.

### Verified OK (by reading the code)
**Tokens stay on the server**
- The backend access and refresh tokens live only inside NextAuth's encrypted (JWE) httpOnly session cookie
  (`src/server/auth.ts:131-139`). The `session` callback gives the browser only `{id, name, email, role}`.
- The browser client calls only same-origin `/api/v1` (`http/client.ts:12,77`). No token is in page reach.
- The refresh cache is keyed by the refresh token itself (`auth.ts:84-101`). Only a request whose cookie decrypts to
  that token can get the result, so one staff member's tokens can't reach another's session.

**Forwarder** (`src/server/apiProxy.ts`)
- Only `/me` and `/admin/*` pass (`:22`). `.` / `..` segments are refused (`:46`). Every segment is re-encoded (`:47`).
- Request headers are an allow-list (`accept`, `accept-language`, `content-type`, `if-none-match`, `:17`). The
  browser's cookies, `Authorization` and `X-Forwarded-*` are never forwarded.
- Response headers are an allow-list (`:19`), so the backend's `Set-Cookie` never reaches the browser.
  `Cache-Control: no-store` is set on every answer (`:76`).
- Writes need this admin's exact `Origin` (`:49`). The session cookie is `SameSite=Lax`, `httpOnly`, and `Secure` on
  https (`:77-80`).
- `/internal/cron/*` is outside the allow-list, and it needs the cron secret header, which the forwarder can't send.

**Sign-in and sign-out**
- NextAuth's own CSRF token protects the credentials callback and sign-out.
- `?next=` after sign-in is same-origin and area-only (`src/shared/lib/nav.ts:7-18`).
- Sign-out calls `POST /auth/logout` (`auth.ts:106-110,141-143`). The backend accepts an expired access token there
  and revokes the whole sign-in family (`workoutiq-backend/app/services/auth.py:348-357`).

**Access**
- Every admin route checks the permission server-side (`require_perm`), and only for tokens from an admin sign-in
  (`cli: admin`, ARCHITECTURE §6.4). The admin per-person limit is 120 a minute (`app/api/deps.py:373-378`).
- The role shown in the UI is re-read from `GET /me` on load (`http/api.ts:119-126`). A stored role is never
  trusted.

**Web hardening**
- There is no `dangerouslySetInnerHTML`, `eval` or `console` (lint errors). User text (report descriptions, names)
  is rendered as React text.
- The error boundary shows no error text (`src/app/(admin)/error.tsx`).
- Headers (`next.config.ts:36-46`): CSP with `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`,
  `form-action 'self'`, and `connect-src 'self'` plus the storage origin. Also HSTS (2 years, subdomains),
  `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, COOP, Permissions-Policy and
  `X-Robots-Tag: noindex`.
- There is no CSV export, copy-all or download of user lists anywhere in the admin.

**Secrets**
- `.env.local` has mode 0600, is git-ignored (`.gitignore: .env.*`) and is not tracked. It holds a 43-character
  generated `NEXTAUTH_SECRET` (value not read). The secret does not appear anywhere under `.next/`.
- `.env.example` holds placeholders only. Its placeholder secret (31 characters) fails the 32-character start-up check
  (`src/server/env.ts:41`), so the app can't run with it.
- A key-pattern grep (`sk-`, `AKIA`, private keys, `password=`) over `src`, `tools`, `tests` and the config found
  nothing.

---

## 2. Security findings

| ID | Severity | Where | Scenario | Fix | Safe fix or approval | Known / new | Status |
|---|---|---|---|---|---|---|---|
| S1 | Medium | `src/server/auth.ts:17-18,115`; `src/server/apiProxy.ts:78-79`; backend `app/core/config.py:54` | **Staff sessions are long and have no idle timeout.** The NextAuth cookie lives 7 days and slides: every token refresh re-encodes it for another 7 days, and so does NextAuth's session read. The backend sign-in ends 30 days after sign-in (`REFRESH_TOKEN_TTL_DAYS=30`, not extended by refresh). So a staff browser left open, or a copied cookie, keeps full access to every user's email for up to 30 days, as long as it is used once a week. The code comment says the backend refresh lasts 7 days. That is wrong: `retention.refresh_token_days` is how long ended sign-ins are kept, not the token's life. | Add an idle timeout (for example 30 minutes; keep `lastSeen` in the JWT and have the forwarder refuse and clear the cookie when it is older) and an absolute limit (for example 12 hours: `session.maxAge`, not slid past `signedInAt + 12 h`). Optionally a shorter backend refresh life for `client=admin`. Fix the comment. | needs approval (times are a product choice) | new | **Fixed 2026-12-23** (admin side: 30 min idle, 12 h absolute; backend refresh life is a separate change). **2026-12-25: idle sign-out removed by the user; 12 h kept.** |
| S2 | Medium | backend `app/services/auth.py:159-168`; `src/server/auth.ts:121-127` | **No second factor for staff.** Staff accounts can list every user's email and name, close accounts and change privacy settings, with a password alone. Staff passwords follow the app-user rule (8–128 characters). A phished or reused staff password is full access. | Add TOTP (or a passkey) for staff accounts at `/auth/admin/login`. A backend change plus an admin screen. At least require a longer password for staff and send the `new_sign_in` email for admin sign-ins. | needs approval (backend feature) | new | open |
| S3 | Medium | `src/server/auth.ts:66-67`; backend `app/services/auth.py:43-49,174-175,193-199` | **Every staff sign-in now comes from one IP**, the admin server's. The backend limits are 20 sign-ins an hour per IP, and a 15-minute pause after 10 failures per IP and email. Anyone who can open the admin sign-in page can: (a) send 20 wrong sign-ins an hour and lock out **all staff**; (b) send 10 wrong passwords for a known staff email and keep that person locked out (each further failure restarts the pause). NextAuth adds no limit of its own. Also, the audit trail and backend logs can no longer tell staff members' addresses apart, which weakens breach investigation (F2). | The decision already in pending.md: have the forwarder and `authorize()` send the browser's IP in `X-Forwarded-For`, and trust it on the backend only from the admin server (`FORWARDED_ALLOW_IPS` = the admin host). Until then, keep the admin off the public internet (IP allow-list or VPN). | needs approval | **known** (pending.md "Admin ↔ API integration", backend-engineer: decide with the user) | open |
| S4 | Low | `src/server/apiProxy.ts:22,46-48` | **The forwarder's path check works on decoded segments.** Next decodes `%2F` inside a catch-all segment. So `/api/v1/admin/x%2F..%2F..%2Fme%2Fexport` arrives as one segment `x/../../me/export`, which is not `..`. It is re-encoded to `%2F` and passes the `/admin/` prefix check. uvicorn decodes `%2F` back to `/`. Starlette doesn't normalise dot segments, so today this matches no route (404). But any proxy in front of the API that normalises the decoded path would turn it into `/api/v1/me/export` with the staff member's Bearer token. Separately, `/me` is allowed for every method, so `DELETE /api/v1/me` (staff account deletion, password required) can be reached from the admin, though no screen uses it. | Accept only segments matching `^[A-Za-z0-9._~-]{1,200}$` (ids are UUIDs or slugs) after decoding. Refuse `/`, `\`, `%` and control characters. Allow `/me` for `GET` only. Add tests. | safe fix | new | **Fixed 2026-12-23** |
| S5 | Low | `src/server/apiProxy.ts:40,67`; `src/server/auth.ts:44` | **No body limit and no timeout in the forwarder.** `req.arrayBuffer()` reads any size into memory (route handlers have no default cap). Forwarded calls pass `req.signal`, which replaces the 20 s timeout in `backendFetch`, so a hung backend holds the request until the browser gives up. Only a signed-in staff member can send a body (the token is checked first), so this is availability only. | Refuse `Content-Length` over about 6 MB (the image limit is 5 MB; videos go straight to storage) with 413, and stop reading at the cap when there is no length. Use `AbortSignal.any([req.signal, AbortSignal.timeout(30_000)])`. | safe fix | new | **Fixed 2026-12-23** |
| S6 | Low | `src/server/apiProxy.ts:49` | **Cross-site GETs are forwarded.** `SameSite=Lax` sends the session cookie on a top-level cross-site navigation. A link to `https://<admin>/api/v1/admin/users/<id>` (in an email, or in a report the staff member opens elsewhere) makes the forwarder call `users.get`. That writes a `user.view` audit row in the staff member's name for a person they never chose to open (audit poisoning). The attacker can't read the answer. | Refuse any forwarder request whose `Sec-Fetch-Site` is present and not `same-origin`, on all methods. Keep the Origin check for writes. | safe fix | new | **Fixed 2026-12-23** |
| S7 | Low | `src/server/auth.ts:21-23,84-101`; `src/server/apiProxy.ts:66,77-85` | **A refreshed token pair can be lost, which triggers the backend's theft response.** (a) If the browser aborts a request after the forwarder refreshed (navigation), the 499 answer carries no new cookie. (b) On a multi-instance or serverless host the in-memory refresh cache isn't shared. In both cases the old refresh token comes back more than 30 s later (the backend's grace is 15 s). The backend then revokes the sign-in as `token_reused`: the staff member is signed out, and the logs get a false theft signal that would mislead breach monitoring. | Keep the cache entry until the new access token expires (about 15 minutes), not 30 s. Set the refreshed cookie on the 499/5xx answers too. Run the admin as one long-lived Node process (it is `output: standalone` today), or move the cache to Redis if it is ever hosted serverless. | safe fix (cache length); hosting part needs approval | new | **Cache length + cookie on 499/5xx fixed 2026-12-23**; hosting part open |
| S8 | Low | `src/shared/layout/TopBar.tsx:42-47`; `src/shared/lib/api/http/api.ts:114-118`; `src/shared/lib/api/sessionEnd.ts:11-16`; `src/shared/lib/api/sessionStore.ts:22-26` | **Personal data outlives sign-out in the browser.** (a) Sign out doesn't clear the in-memory query cache (users list with emails, reports). Only the next sign-in clears it (`SignInForm.tsx:57`). (b) When a call answers 401, `endSession()` clears the local session but not the NextAuth cookie. (c) The staff member's name, email and role sit in `localStorage` with no expiry, after the browser closes and after the cookie expires. On a shared computer the next person sees who used it. | Call `clearQueryCache()` in `auth.signOut`. Call NextAuth `signOut({redirect:false})` from `endSession()`. Keep the display session in `sessionStorage`, or drop the email from it. | safe fix | new | **Fixed 2026-12-23** |
| S9 | Low | `src/server/env.ts:21-22,38-43` | **Production accepts `http://`.** `NEXTAUTH_URL` and `WORKOUTIQ_API_URL` may be plain http in a production build. Then the session cookie loses `Secure` (`apiProxy.ts:25`), and the backend tokens, staff passwords and user data travel in cleartext between the admin server and the API. | When `NODE_ENV=production`, require `https://` for both, except `localhost` / `127.0.0.1`. | safe fix | new | **Fixed 2026-12-23** |
| S10 | Low | `next.config.ts:24` | `script-src 'unsafe-inline'` (Next inlines the RSC payload). An HTML injection bug would become script execution, with the forwarder as a confused deputy. No sink exists today (lint bans them). | Nonce-based CSP via `src/proxy.ts` once pages are dynamic. Revisit at deployment, as already noted. | needs approval | **known** (pending.md "security policy still allows inline scripts") | open |
| S11 | Low | storage bucket (Supabase), `.env.local` `WORKOUTIQ_STORAGE_ORIGIN` | Storage CORS is `*` for presigned PUT. The presigned URL is the capability, so the risk is small. A wider CORS makes it easier to misuse a leaked URL from any site. | Restrict CORS to the admin's https origin. | operational | **known** (pending.md "You (live)") | open |
| S12 | Low | `src/shared/lib/api/http/api.ts:136`; `src/proxy.ts:14-16` | **Search terms travel in URLs.** A user search by exact email is `GET …/admin/users?q=<email>`, so the email lands in the access logs of the admin host (not chosen yet) and of any proxy in front of the API. The page guard also copies path and query into `?next=`. | Make sure the admin host and the API host drop query strings from access logs (the backend runs without uvicorn's access log), or send the search as a POST body. Keep `?next=` but never log it. | needs approval (host settings / API change) | new | open |
| S13 | Info | `src/server/auth.ts:17`; `workoutiq-backend/docs/ARCHITECTURE.md` §6.3; `docs/API.md` §19 header | **Doc drift.** The docs still describe the admin as using backend cookies with `X-CSRF-Token` and CORS. Today it uses Bearer tokens through the forwarder, with an Origin check, and needs no CORS. The 7-day comment is wrong (S1). | Update §6.3 and the §19 header, and say whether `ADMIN_ORIGIN` CORS is still needed. | safe fix | new | **Fixed 2026-12-23** (docs; `ADMIN_ORIGIN` CORS left to a backend decision) |
| S14 | Info | `.env.local` (live API URL, `NEXTAUTH_URL=http://localhost:3000`) | **A developer laptop is now a live-data endpoint.** `next dev` against the live API serves real users' emails with the dev CSP (`'unsafe-eval'`), dev tools and source maps. The laptop and its browser profile are then in breach-runbook scope. | Use staging or a local backend for development, and keep live access to the deployed admin. Or record that the laptop is in scope (disk encryption, screen lock). | needs approval | new | open |
| S15 | Info | `package.json`, `package-lock.json` | **Dependencies not audited online here.** next 16.5.0; next-auth 4.24.15 (v4 gets security fixes only; Auth.js v5 is the successor); jose 4.15.9, openid-client 5.7.1, cookie 0.7.2, uuid 11.1.1, @panva/hkdf 1.2.1, preact 10.29.8. The engineer reported `npm audit --omit=dev` = 0. NextAuth v4's default logger writes errors with metadata to the console. | Run `npm audit --omit=dev` (and optionally `osv-scanner --lockfile=package-lock.json`) online before each deploy. Plan the move to Auth.js v5. Set a NextAuth `logger` that logs only codes. | safe fix (logger); audit is a step for the user | new | **Logger fixed 2026-12-23**; online audit is a step for the user |

---

## 3. Personal data shown to staff, per role

The role matrix is `fitzone-design/data/admin_demo.json roles.matrix`, enforced by the backend. (2026-12-23: the admin bundles only that matrix, as `src/data/roles_matrix.json`; the mock mode and `NEXT_PUBLIC_WORKOUTIQ_API` are gone, so the admin always talks to the backend.)

| Screen / API | Personal data shown | admin | support | content_editor | Needed? |
|---|---|---|---|---|---|
| Users list `GET /admin/users` (`UsersScreen.tsx:27-36`; backend `AdminUser`, `app/schemas/admin.py:149-160`) | display name (**the email when no name is set**, `app/services/admin/people.py:39`), **email**, plan, status, role, joined date, last active date, workouts logged. Up to 500 per page, the whole user base by paging. **Not audited** (only opening one person is). | yes | yes | no | Support needs to find a person. The full email of every user in a browsable list is more than needed (A1, I1). |
| User detail `GET /admin/users/{id}` (`UserDetailScreen.tsx:47-55`) | the same fields. No password, health data or anything logged. Opening it writes `user.view` (who, whom, when). | yes (+suspend, delete) | yes (+suspend app users) | no | yes |
| Reports list and detail (`ReportsScreen.tsx:33`, `ReportDetailScreen.tsx:40-45`; `ReportView`) | **reporter name** (the email when no name is set, `app/repositories/admin.py:157`), reporter id, the **free-text description** (can hold health or personal details), platform, app version, staff note, assignee name | yes (edit) | yes (edit) | no | Mostly yes. The description is shown in full in the list too. |
| Subscriptions `GET /admin/subscriptions` (`SubscriptionsScreen.tsx:37-38`) | subscriber display name (**the email when no name is set**, `app/repositories/admin.py:261`), user id, store, product, status, sandbox flag, start, renewal and access dates | yes | yes | no | Support needs it for store queries. Showing the email as a name is unnecessary. |
| Audit log `GET /admin/audit` and dashboard "Recent changes" | staff names and roles, action, target (a user target has an id, no name), time, report type | yes | yes | no (dashboard without Recent) | Admin yes. Support reading every staff action, including who opened which user, is a choice (B3). |
| Dashboard KPIs and series | counts only | yes | yes | yes | yes |
| Media versions | uploader (staff) names | yes | yes | yes | yes (staff work data) |
| Config | grievance officer name and email, breach contact email, `sandbox_purchase_accounts` (user ids) | yes (edit) | no | no | yes |
| The staff member's own session | own name, email, role in `localStorage`. Own full `GET /me` (including own date of birth) in memory. | own | own | own | The name and role yes. The email in persistent storage no (S8). |

Not shown to any role: passwords, tokens, date of birth or age, health data, workouts' contents, photos, consent
history, IP addresses, devices.

---

## 4. DPDP Act 2023 gap assessment (admin side)

### Commencement (to be confirmed by legal counsel; not verified here)
This uses the same reading as the phone review (`workoutiq-mobile/docs/SECURITY_PRIVACY_REVIEW.md` §4). Our
understanding is that the DPDP Rules 2025 were notified in **November 2025** with phased commencement:
- the Data Protection Board provisions applied at once;
- the consent-manager provisions after about **12 months**;
- most Data Fiduciary obligations after about **18 months, around May 2027**: notice, consent, security safeguards
  (including access control and logs that show who accessed personal data), breach notification, retention and
  erasure, children's data, rights and grievance.

Two more points for counsel:
- Until those obligations commence, the **IT Act s.43A and the SPDI Rules 2011 may still apply**. They ask for
  "reasonable security practices" (for example ISO 27001 or an equivalent documented programme), and treat
  passwords and health data as sensitive. A body corporate that is negligent with sensitive data can owe
  compensation. The staff console is where that duty of care is most visible.
- So some gaps below may matter **now**, not only from 2027.

Every gap is tagged **[legal]**, **[operational]**, **[contractual]** or **[technical]**. "Known" means it is already
in `pending.md`.

### A. Personal data visible to staff (minimisation, purpose limitation)
- **A1 [technical] (new)** The users list shows **every user's full email** to admin and support, and the API
  pages through the whole base at 500 a page. Support's purpose is to find a specific person. Options: mask emails
  in the list (`ra•••@gmail.com`) and show the full email only on the audited detail page; require a search term
  (exact email or name) before listing; cap browsing.
- **A2 [technical] (new)** Three places use the **email as a display name** when the person set no name: users
  (`people.py:39`), reporters (`admin.py:157`), subscribers (`admin.py:261`). Use a neutral label ("No name set",
  plus a short id) instead.
- **A3 [operational] (new)** Report descriptions are free text and can hold health details. They are shown in full
  in the list. Show them only on the detail page, and add a hint in the app's report form not to include health or
  personal details (same as phone review C4).
- **A4 [operational]** "Last active" and "workouts logged" are usage profiling of a named person. Confirm support
  needs them. They help with "the app lost my workouts" tickets, so keeping them is defensible if the purpose is
  written down.

### B. Staff access controls
- **B1 [technical] (new)** **No MFA for staff** (S2). Given that staff see every user's email and can close
  accounts, a second factor is the single biggest access-control gap.
- **B2 [technical] (new)** **Session length:** 7 days of idle time, 30 days in total (S1). A staff console handling
  personal data normally has a short idle timeout.
- **B3 [operational] (new)** **Least privilege:**
  - content_editor sees no personal data (good).
  - support has `users.view`, `users.edit` (suspend), `reports.*`, `subscriptions.view` and `audit.view`.
    `audit.view` lets support see every staff action, including which person each colleague opened. Decide whether
    support needs it (the user decided it on 2026-12-11; revisit with a privacy lens). The audit log is the control
    over staff, so it is usually limited to admin / the grievance officer.
  - The role matrix lives in a seed JSON file. Changing a role needs a deploy, which is good. Write down who
    approves a change.
- **B4 [technical] (new)** **Bulk exposure:** there is no export button. But the forwarder and API let any admin
  or support member script `?limit=500` pages of the whole user list at 120 calls a minute, with no audit row. Add
  an audit row per list or search call (`users.list`, the filters but not the search text), and alert on unusual
  volume.
- **B5 [operational] (new)** **Staff account lifecycle:**
  - Create: only `scripts/create_staff.py`, run on the server. No record of who approved it.
  - Disable: an admin can suspend a staff member (ends their sessions at once). Staff accounts can't be deleted
    (by design).
  - Role change: no admin screen. Done in the database.
  - Joiner/mover/leaver checklist, a periodic access review (for example quarterly) and a rule that a staff account
    is personal (no shared logins) are missing. Staff accounts are also users of the phone app (one device at a
    time), so a staff member who also trains in the app signs themselves out of one or the other.
- **B6 [technical]** Staff sign-in limits are now shared by all staff (S3, **known**).

### C. Audit logging
What is recorded:
- every successful admin write (one row each);
- `user.view` when a person's page is opened;
- `config.set` with old and new value (for `grievance_contact` only the field names, pending.md);
- `users.delete`, `account.delete`, media uploads by the worker.

Rows hold no personal data in their names: a user target has no name. They are append-only (database trigger
refuses UPDATE, DELETE and TRUNCATE, migrations `0015`, `0017`, `0018`) and kept at least 24 months (setting range 24–120;
the database refuses to delete a younger row). Readable by admin and support.

Gaps:
- **C1 [technical] (new)** **Reads of lists and searches are not logged.** The users list, a search by email and
  the subscriber and report lists leave no trace. The Rules (as we understand them) ask for logs that give
  visibility of access to personal data, kept for at least a year (to be confirmed by counsel).
- **C2 [technical] (new)** Audit rows have no staff IP or device. Since this integration the backend would only
  see the admin server's address anyway (S3). Record the real client IP (forwarded by the admin) and a short
  user-agent hash on staff rows.
- **C3 [technical] (new)** Audit poisoning by cross-site links (S6) can put `user.view` rows in a staff member's
  name.
- **C4 [technical] (known, phase 11)** The append-only trigger can be dropped by the database owner. A separate
  role without owner rights is open in phase 11.
- **C5 [operational] (new)** `config.set` stores old and new values. For `sandbox_purchase_accounts` these are user
  ids (pseudonymous personal data) kept for at least 2 years. Acceptable, but write it in the record of processing.
- **C6 [operational]** The audit list has no filter by staff member, action or target, and no export for an
  investigation. A breach or grievance investigation would need database access.

### D. Rights handling through the admin
- **D1 Erasure [operational] (new)** `users.delete` (admin only, typed email) closes the account and starts the
  purge, which works (ARCHITECTURE §18). But there is **no place to record why**: which request, how the person was
  identified, when it arrived. A grievance or Board question ("you deleted my account" / "you didn't delete it
  within the time") can't be answered from the audit row alone. Add a required reason or request reference (kept in
  the audit details without personal data), or keep a separate request register (D3).
- **D2 Correction [operational]** Staff can't edit a person's name or email. People correct their own data in the
  app (`/v1/me/*`, email change). Requests that come by email have no admin tool. Acceptable if the notice tells
  people to use the app, and the grievance officer has a written way to help someone locked out.
- **D3 Grievance and requests [technical][operational] (new)** There is **no way to log and track data-principal
  requests or grievances** (access, correction, erasure, withdrawal, nomination, complaint): no type, no received
  date, no due date, no status, no answer. Reports are only `content_error`, `bug` and `coach_answer`, from the
  phone. That is not enough: they don't come from the grievance email, and they have no deadline. As we understand
  the Rules there is an outer time limit for answering grievances (we read it as 90 days); the SPDI Rules say one
  month. Both are to be confirmed by counsel. Options: a "Privacy requests" area (admin + grievance officer) with
  type, received, due, status and note, and **no copy of the person's data**; or a ticketing tool outside the admin
  with a documented process.
- **D4 Consent records [legal] (new)** Staff can't see a person's consent history (`user_consents`: notice
  version, heart-rate and activity switches). That is good for minimisation. But to answer "when did I agree, to
  which version?", the grievance officer needs a way. Either the person's own export (it includes consents), or a
  narrow read for the grievance role only. Decide with counsel.
- **D5 Nomination [legal] (known, phone review E4)** There is no nomination route, and no admin flow to act for a
  nominee (proof of death or incapacity, then erasure or access).

### E. Retention and grievance contact settings
- Retention (`retention.*`) and the grievance contact (`grievance_contact`) are editable **by admin only**
  (`config.edit`).
  - Both are checked by the server: retention ranges, audit log at least 24 months; the officer name pattern, the
    email format and `privacy_notice_version` `^[A-Za-z0-9._-]{1,20}$`.
  - The admin form mirrors those checks.
  - Every change is audited.
  - The grievance contact can't be cleared once set, and production refuses to start without it.
- **E1 [legal] (known, D-9)** The periods themselves need counsel's confirmation.
- **E2 [technical] (new)** **User reports have no retention period.** Their free text and the staff note are kept
  until the reporter deletes the account. Add `retention.reports_months` (for example, delete or blank the text
  N months after resolution).
- **E3 [operational] (new)** One admin can change retention or the grievance contact alone. Consider a second
  person's approval, or at least an email to the breach contact when either changes.
- **E4 [operational] (known, pending.md "You (live)")** Set `grievance_contact` on live if it isn't set. The phone
  app still doesn't read it (phone review).
- **E5 [technical] (new)** `store_events_months` can be lowered to 12 in the form, while D-9 decided 2 years.
  Raise the minimum to 24, or record why 12 is allowed.

### F. Breach readiness
- **F1 [operational] (known)** `workoutiq-backend/docs/runbooks/breach.md` is a **DRAFT for legal review**. It names
  "suspend the staff account in the admin" as containment. As we understand the Rules, each affected person and the
  Board must be told without delay, with a fuller report to the Board within 72 hours (to be confirmed by counsel).
- **F2 [technical] (new)** The admin has **no detection**: no alert on unusual staff activity (bulk list paging,
  many `user.view` rows, sign-ins at odd hours, `token_reused`). The audit can't be filtered (C6). Staff IPs are
  lost (S3, C2). Add a daily summary or threshold alert, for example by email to the breach contact.
- **F3 [operational] (new)** Add admin-specific steps to the runbook: rotate `NEXTAUTH_SECRET` (signs every staff
  member out at once), revoke a staff member's backend sign-in, review the admin host's logs. The runbook only
  covers backend secrets today.
- **F4 [technical] (new)** False `token_reused` events from S7 would create noise in exactly the signal the runbook
  relies on.

### G. Processors
| Processor | What it gets through the admin | DPA | Region |
|---|---|---|---|
| FastAPI Cloud (API hosting) | everything the API serves; staff tokens; request logs | open | open |
| Supabase (Postgres + storage) | all data at rest; exercise media | open | open |
| Redis Cloud | rate-limit keys (email hashes), sign-in denylist, caches | open | open |
| Email provider (D-5) | account notices (`account_deleted`, `new_sign_in`) | open | open |
| **Admin host (not chosen)** | staff passwords in transit, the encrypted session cookie, `NEXTAUTH_SECRET`, every admin page and API answer (user emails), access logs with `?q=` (S12) | open | open |

- **G1 [contractual] (known, phone review)** DPAs and data region for FastAPI Cloud, Supabase, Redis Cloud and
  the email provider.
- **G2 [contractual][operational] (new)** The **admin host is a new processor** with the same exposure as the API
  host. Choose it with a DPA, an India or documented region, log retention matching D-9, and no request-body
  logging. Prefer one long-lived Node process (S7) over serverless.
- **G3 [legal] (known)** Cross-border transfer wording in the notice if any of these store data outside India.

### H. Children
- **H1 [technical]** Staff can't see age or date of birth (good minimisation). But that means **staff can't find or
  handle an under-18 account**: a parent's complaint can't be checked, and there is no "under 18: close and erase"
  action with its own reason. Together with the phone gap (the DOB check runs after the account exists, phone
  review H1), an under-18 account can exist and stay.
- **H2 [legal] (known, phone review H2)** Whether self-declaration plus a DOB check is enough due diligence for
  "18+ only" is for counsel. If it isn't, the admin needs a minimal "age flag" (adult yes/no), not the DOB.

### I. Privacy by design and by default
- **I1 [technical] (new)** No masking: emails are shown in full in lists by default (A1, A2).
- **I2 [technical] (new)** The default users view lists everyone, newest first. A privacy-friendly default is an
  empty list with a search box.
- **I3 [technical] (new)** Staff session timeout (S1) and browser leftovers after sign-out (S8).
- **I4 [technical]** Good defaults already in place:
  - no health data in the admin;
  - no user names in the audit;
  - no exports;
  - no third-party scripts, fonts or analytics;
  - `noindex`;
  - the typed-email confirmation before a delete.

---

## 5. Recommendations, in order

1. **S4, S5, S6, S8, S9** (safe fixes in the admin, about half a day): segment allow-list and `/me` GET-only; body
   cap and timeout; `Sec-Fetch-Site` check; clear the cache and the NextAuth cookie on sign-out or 401, and
   `sessionStorage` for the display session; https required in production. Add tests for each.
2. **S7** cache life until the access token expires, plus the cookie on aborted answers (safe). Choose a single
   long-lived Node process when you pick the admin host (G2).
3. **S3 / B6** decide the sign-in limit design (forwarded client IP from the admin server only). Until then, keep the
   admin off the public internet.
4. **S1 / B2** staff idle timeout and absolute session limit (approval of the times).
5. **S2 / B1** MFA for staff (backend + admin; approval).
6. **A1, A2, I1, I2** mask emails in lists and stop using the email as a name; search-first users view (approval:
   changes what support sees).
7. **C1, C2, B4, F2** audit list and search reads, record the real staff IP, and a simple unusual-activity alert to
   the breach contact.
8. **D1, D3** a reason on admin deletes, and a privacy-request register with due dates (in the admin or a tool
   outside it, with a written process).
9. **E2, E3, E5** reports retention, a second approver or notice for privacy settings, and the store-events minimum.
10. **B3, B5** decide support's `audit.view`; write the staff joiner/mover/leaver process and a quarterly access
    review.
11. **Before go-live:** the admin host with a DPA (G2), storage CORS (S11), `grievance_contact` on live (E4), the
    breach runbook with admin steps and counsel's review (F1, F3), and `npm audit` online (S15).

---

## 6. Items needing approval

| Item | What to decide | Who |
|---|---|---|
| S1 / B2 staff session | **Decided 2026-12-23: 30 min idle, 12 h absolute (applied in the admin).** **2026-12-25: idle removed by the user; 12 h kept.** Shorter backend refresh for admin sign-ins: being changed separately on the backend | user |
| S2 / B1 staff MFA | TOTP or passkeys; enrolment and recovery process | user |
| S3 / B6 sign-in limits | Trust the admin server's forwarded IP, or per-email only; keep the admin private until then | user (pending.md item) |
| S7 / G2 admin hosting | Host, single Node process vs serverless, region, DPA, log settings | user |
| S10 CSP nonces | Dynamic rendering for a nonce-based CSP | user (at deployment) |
| S12 search in URLs | Host log settings, or POST search | user |
| S14 live data on a laptop | Use staging for development, or accept the laptop as in scope | user |
| A1 / A2 / I1 / I2 masking and search-first | What support sees by default | user |
| B3 support `audit.view` | Keep or remove (user decision of 2026-12-11) | user |
| B5 staff lifecycle | Approval of new staff, access reviews, leaver steps | user |
| C1 / C2 / F2 audit of reads, staff IP, alerts | Scope and who gets alerts | user |
| D1 delete reason; D3 request register | In the admin or outside; required fields; deadlines | user + counsel |
| D4 consent history for the grievance officer | Show or not, and to which role | user + counsel |
| E2 reports retention | Period after resolution | user + counsel |
| E3 four-eyes on privacy settings | Second approver or notice email | user |
| H1 / H2 under-18 handling | An admin "under 18" close action; age assurance | user + counsel |
| G1 / G2 / G3 processors | DPAs, data region, cross-border wording | user + counsel |
| F1 / F3 breach runbook | Counsel review; admin-specific steps | user + counsel |
| Commencement and the SPDI Rules question | Which obligations apply now | counsel |
