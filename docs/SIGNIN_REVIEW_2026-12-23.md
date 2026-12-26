# Staff sign-in / session review — 2026-12-23

Scope: the staff session and sign-in changes of 2026-12-23 (admin security review S1, S4–S9, S15).
- Admin: Next 16.5.0 + next-auth 4.24.15.
- Backend: FastAPI.

Method:
- Read-only review of the code (comments not trusted) and of next-auth's own `core/routes/session.js` and `jwt/index.js` and Next's instrumentation loader.
- No dev server, no live calls, no `.env*` read.

**Verdict: PASS.** Every approved requirement is met in the code. There are no critical, high or medium findings. Below are 5 low findings, 7 info items and 5 test gaps, none of them blocking.

Test runs (real output):
- `npx vitest run tests/server-auth.test.ts tests/env.test.ts tests/http-api.test.tsx`: 3 files, 78 tests passed.
- `uv run pytest tests/integration/test_single_session.py` (ENV=dev, `workoutiq_test`, Redis 2/10): 24 passed.

## Findings

| ID | Severity | file:line | Problem and scenario | Fix | Type |
|---|---|---|---|---|---|
| R1 | Low | `workoutiq-backend/app/services/auth.py:250-275` (refresh), `app/repositories/tokens.py:49-81` | **Only the admin enforces the 30-minute idle limit; the backend does not.** The admin's idle check lives in `lastSeen` inside the NextAuth cookie. A staff member who walks away (or closes the browser) leaves the backend sign-in live until sign-in + 12 h. Whoever holds the raw refresh token can keep minting access tokens for up to 11.5 h after the admin considers the session idle. That includes anyone with admin-server memory or `NEXTAUTH_SECRET`, who can decrypt the cookie. The admin only calls `/auth/logout` when a later request arrives. | For admin-client rows, refuse `rotate` when `now - last_used_at` is over about 45–60 min. (Access tokens last 15 min and an active admin refreshes at least every ~45 min, so this never hits an active user.) Answer `session_idle`. | needs approval (new backend rule and a number) |
| R2 | Low | `workoutiq-backend/app/api/v1/auth.py:152-155`; `app/services/auth.py:413-425` | **The password change picks the new sign-in's client by transport, not by the sign-in it replaces.** It uses `"mobile" if "Authorization" in headers else "admin"`. Two scenarios: (a) A staff member signed in on the **phone** sends their mobile access token as a `__Host-wiq_at` cookie with a self-chosen CSRF cookie and header (curl). They get a `cli=admin` family, i.e. staff powers, without `/auth/admin/login`. (b) An admin cookie sign-in changed via Bearer becomes a **30-day** `mobile` family. Neither path needs more than the current password, so it isn't an escalation beyond what the password already gives. But it breaks the rule "admin sign-ins last 12 h", and the client stops being a property of how the person signed in. | Pass `caller.client` to `auth.change_password`. Keep the header test only to choose the answer shape (body vs cookies). Add a test for both directions. | safe fix |
| R3 | Low | `workoutiq-admin/src/shared/lib/api/http/api.ts:74-77` | **An unbounded background poll keeps the idle timer from running.** The video check polls `GET /admin/media/uploads/{id}` every second while the status is `pending`. The backend never expires a `pending` upload; only `awaiting_upload` past `expires_at` becomes `expired` (`uploads.py:289-291`). If the video worker is down or a job is lost, a tab left on the media screen polls for ever. Every poll moves `lastSeen`, so the 30-minute idle sign-out never happens (the 12 h limit still does). This is the only timer-driven API call found; `verify` runs once per load, and there is no SessionProvider or refetch interval. | Give the loop a deadline (e.g. 10 min), then stop with an "still being checked, look again later" state. Optionally, `pending` uploads older than X become `expired` in the backend sweeper. | safe fix (admin deadline); the backend expiry needs approval |
| R4 | Low | `workoutiq-admin/src/proxy.ts:12-13` | **The page gate checks only `token?.user`, not `sessionEndReason`.** An idle session, a session past 12 h (inside the 30-minute `ENDED_NOTICE_S` window, or after a `/api/auth/session` read re-encoded it for 12 h) and a legacy cookie with no `signedInAt` all still get the admin shell. The shell shows the staff name and email from sessionStorage until `verify` gets its 401. No data leaks, because every data call goes through the forwarder, which refuses. It is inconsistent, though, and a physical visitor sees who was signed in. | In `proxy.ts`, treat `sessionEndReason(token)` like no token: redirect to `/sign-in?next=`. The backend logout is then done by the next forwarder call or by the sign-in replacing the row. Add proxy tests for idle, expired and no-`signedInAt`. | safe fix |
| R5 | Low | `workoutiq-backend/app/core/config.py:54-56` | **The token lifetimes have no bounds.** `ADMIN_REFRESH_TOKEN_TTL_HOURS` (and `REFRESH_TOKEN_TTL_DAYS`, `ACCESS_TOKEN_TTL_S`) are plain ints. A typo such as `120` silently gives staff refresh tokens 5 days. The admin's own 12 h still caps use through the admin, but not a raw refresh token. `0` or a negative value would break sign-in. | `Field(default=12, ge=1, le=12)` for admin. Give the other two sane `ge`/`le` too. The app then refuses to start on a bad value. | safe fix |
| I1 | Info | `workoutiq-admin/src/server/auth.ts:54-56` | **`backendFetch` follows redirects (the fetch default).** A 307/308 from the backend or from a proxy in front of it would re-send the `/auth/refresh` JSON body, i.e. the refresh token, to the redirect target. This needs a misconfigured or compromised upstream. undici drops `Authorization` on cross-origin hops, but not the body. | Add `redirect: 'error'` (or `'manual'`) in `backendFetch`. The API never needs redirects; the forwarder never sends a trailing slash. | safe fix |
| I2 | Info | `workoutiq-backend/app/services/auth.py:302-316` | An access token minted by a refresh just before sign-in + 12 h is still valid on the backend for up to 15 min past 12 h. The admin refuses at 12 h itself, so this only matters for a raw stolen access token. | Optional: `ttl=min(access_ttl, row.expires_at - now)` in `token_pair` for refreshes. | safe fix (optional) |
| I3 | Info | `workoutiq-backend/app/services/auth.py:413-425` | **The password change starts a fresh 12 h on the backend.** Judged **not to matter**: it requires the current password, which is a re-authentication equal to signing in again. `/auth/password/change` isn't reachable through the admin forwarder (only `/admin/*` and `GET /me`). The admin's `signedInAt` is untouched, so the admin session still ends at its own 12 h. R2 is the real issue on this route. | none | — |
| I4 | Info | `workoutiq-admin/src/server/auth.ts:96-126` | **The refresh cache serves stale cookies.** It keeps `old refresh token -> new pair` until the new access token expires (~15 min). During that window a stale copy of the session cookie (a stolen copy, or a Set-Cookie lost or reordered) gets the current pair instead of tripping the backend's `token_reused`. After a sign-out, the Redis `revoked_fam` block still stops those access tokens, so the cache can't revive an ended sign-in. This is the approved trade-off for S7. | none (accepted design) | — |
| I5 | Info | next-auth `core/routes/session.js` (used by `src/app/api/auth/[...nextauth]/route.ts`) | **A session read can write back a pre-refresh pair.** Every `GET`/`POST /api/auth/session` re-encodes the cookie from the token it read, with the session's 12 h maxAge. If one runs at the same moment as a forwarder refresh, the older Set-Cookie can win. That puts the used refresh token back, which heals through the refresh cache within ~15 min and otherwise becomes `token_reused` (signed out, not unsafe). `signedInAt` and `lastSeen` are carried unchanged, so this **cannot extend the 12 h or reset idle**. Today only `signIn` calls `getSession()`. | none now. Don't add `SessionProvider` or `useSession` polling (it would also re-encode on every focus). | — |
| I6 | Info | `workoutiq-admin/src/server/auth.ts:17-18` | The comment is stale: it says the backend refresh ends "on its own schedule (REFRESH_TOKEN_TTL_DAYS)". Admin sign-ins now end at `ADMIN_REFRESH_TOKEN_TTL_HOURS` = 12 h. | Update the comment. | safe fix |
| I7 | Info | `workoutiq-backend/app/api/v1/auth.py:186-208` | `set_session_cookies` sets the `wiq_rt` and CSRF cookie Max-Age to a full 12 h on every rotation, not the time the sign-in has left. This is harmless (the token's own `exp` and the row's `expires_at` rule), and only the old cookie mode uses it; the admin now uses Bearer through the forwarder. | Optional: Max-Age = `expires_at - now`. | safe fix (optional) |

### Test gaps (would still pass with a fix removed, or path not tested)

| ID | Where | Gap | Add |
|---|---|---|---|
| T1 | `workoutiq-backend/tests/integration/test_single_session.py:120-136` | The admin 12 h refresh test uses **cookie** refresh. The admin really refreshes with the token **in the body**. Nothing checks that a body refresh of an admin sign-in keeps `cli=admin` and the 12 h `expires_at`. | Body-refresh variant: decode the new access token and check `cli == "admin"`, `expires_at` unchanged, and 401 `token_expired` after 12 h. |
| T2 | backend | No test that a password change keeps the caller's client (R2). | Phone token as cookie → still `mobile`; admin token as Bearer → still `admin`, 12 h. |
| T3 | `workoutiq-admin/tests/server-auth.test.ts:339-353` | The proxy.ts tests cover only "no session" and "signed in", not ended sessions (R4). | Idle, expired and no-`signedInAt` cases → redirect. |
| T4 | `tests/server-auth.test.ts:226-250` | The segment tests pass segments directly, so they skip Next's decoding. That is fine, because the regex decides. Missing cases: the bare `['admin']` (path `/admin`), the case `['Admin','x']`, `HEAD /me`, and a non-ASCII letter (`'é'`, a full-width `'ａdmin'`). | Add to the `it.each`. |
| T5 | `tests/server-auth.test.ts:216-224` | The ended-session test calls the `jwt` callback directly. That NextAuth then clears the cookie (`sessionStore.clean()` on throw) was verified only by reading next-auth 4.24.15. | Optional: call the NextAuth route handler with an idle cookie and check that `Set-Cookie` has Max-Age=0. This guards against a next-auth upgrade changing it. |

## Verified OK (by reading the code; tests ran green)

**12 h cannot be extended**
- `signedInAt` is set only in the `jwt` callback's `user` branch, i.e. a real credentials sign-in.
- The `update` trigger's `session` argument is ignored.
- The forwarder copies `signedInAt` unchanged.
- A token without `signedInAt` counts as expired, in the forwarder and in the callback.
- `sessionEndReason` is checked on every forwarder call and on every `/api/auth/session` read. The callback throws, and next-auth answers `{}` and clears the cookie.
- On the backend, `rotate` keeps `expires_at` and requires `expires_at > now` in the UPDATE. The refresh JWT's `exp` equals `expires_at`.
- The admin's 12 h starts after the backend login returns, so it never ends after the backend's.

**Idle**
- `lastSeen` moves only on a forwarder call that reaches the auth step: a 404 path, a 403 CSRF or a 413 don't count.
- Session reads never move it.
- It is written at most once a minute.
- No background timer calls the API except R3.

**The 30-minute `ENDED_NOTICE_S` window is good for nothing beyond the notice.** In it:
- the forwarder refuses, ends the backend sign-in and clears the cookie;
- the session route refuses and clears;
- sign-out works;
- only the page gate lets the shell through (R4), and it gets no data.

**Sign-out and ending**
- `POST /auth/logout` accepts an expired access token. Signature, issuer and type are still checked.
- It revokes the family's row and sets `revoked_fam` in Redis, so access tokens stop at once.
- It is called on idle or expiry (forwarder and callback) and from the NextAuth `signOut` event.
- In the browser, a 401 clears sessionStorage, which drops the query cache, and calls NextAuth `signOut` (cookie plus backend).
- The display session lives in sessionStorage, and old localStorage copies are removed.

**Path allow-list**
- Each decoded segment must match `^[A-Za-z0-9._~-]{1,200}$` (ASCII only, no `u`/`i` flags). `.` and `..` are refused.
- An encoded `/`, `\`, `%`, controls, empty segments and Unicode all fail.
- The prefix test is case-sensitive (`/admin/`), and the bare `/admin` is refused.
- `/me` is GET only; `HEAD /me` gets 404.
- The query string can't change the path.

**CSRF**
- A `Sec-Fetch-Site` that is present and not `same-origin` is refused for every method, including `none` (a typed URL).
- Writes also need `Origin` equal to `NEXTAUTH_URL`'s origin; a missing or `null` Origin is refused.
- NextAuth's own POSTs keep its double-submit token.

**Body cap**
- The `Content-Length` pre-check gives 413 when over 6 MB.
- The stream is counted and cancelled past the cap, whatever the header says. Chunked bodies are counted too; Node frames a lying Content-Length.
- The body is read only after the session check, so nobody signed out can make the server buffer 6 MB.
- GET and HEAD bodies are never forwarded.

**Timeouts and refreshed cookies**
- Each forward has its own 30 s limit and also stops when the browser goes.
- A timeout gives 503, an unreachable backend 502, an aborted call 499.
- The refreshed pair goes back in the cookie on 2xx/4xx/5xx/499/502/503.
- `latestTokens` stops a slower call from writing a used refresh token back.
- The refresh cache is keyed by refresh token, so pairs can't mix between staff.

**Headers and leaks**
- Request headers are passed from an allow-list. Browser cookies and `Authorization` are not forwarded.
- Response headers come back from an allow-list, so the backend's `Set-Cookie` is stripped.
- Forwarder errors carry codes only.
- `backendLogin` and `refreshTokens` throw codes only.
- The NextAuth logger prints the code only (error and warn), and debug is off.
- No `console.*` with tokens or emails in the changed files.
- Tokens exist only inside the JWE; `session()` exposes id, name, email and role.
- A realistic cookie is about 2.2 KB, under the 4 KB cookie limit. So the forwarder's single, unchunked cookie write is safe.

**Production https**
- With `NODE_ENV=production`, `readEnv` refuses non-https `NEXTAUTH_URL` and `WORKOUTIQ_API_URL`, except the hosts `localhost` and `127.0.0.1` (checked with `URL.hostname`, so `localhost.evil` and `x@evil` fail).
- It runs at the standalone server's start: `register()` throws, Next rethrows it as "An error occurred while loading instrumentation hook" and `prepare()` fails. It also runs on every request (proxy, forwarder, NextAuth route).

**Backend 12 h versus 30 days**
- `session_life("admin")` is 12 h and phone sign-ins stay 30 days (tests pass).
- Refresh never extends either.
- Theft detection is unchanged: a 15 s grace, a reuse after it ends the family, a replaced family answers `session_replaced`, and a logout inside the grace still ends refresh.

**Redirect after sign-in**
- `safeNext` allows only same-origin admin paths. `//` and `\` are refused.

## Fixed in the admin (2026-12-23, after the review)
| ID | Status | Where |
|---|---|---|
| R3 (admin part) | **Fixed** | `src/shared/lib/api/http/api.ts`: the video check polls for at most 10 minutes (`CHECK_DEADLINE_MS`), then the slot shows the failed / upload-again state (`errors.upload_failed`), so a lost check can't keep `lastSeen` moving. Test: `tests/http-api.test.tsx` "a check that never ends…". The backend expiry of old `pending` uploads is still open (below). |
| R4 | **Fixed** | `src/proxy.ts`: the page gate treats `sessionEndReason(token)` like no session and redirects to `/sign-in?next=…&ended=session_idle|session_expired`. Sign in shows the idle / 12 h note, signs that session out (NextAuth + backend) and doesn't send the user back on the stale name in sessionStorage. The limits and the note now live in one place (`src/shared/lib/api/sessionLimits.ts`), used by `auth.ts`, the forwarder, the gate and Sign in. |
| I1 | **Fixed** | `backendFetch` uses `redirect: 'error'`: a redirect is a failure (`offline`), never a resend of the body. |
| I6 | **Fixed** | `src/server/auth.ts`: the comment now names the backend's 12 h admin sign-in (`ADMIN_REFRESH_TOKEN_TTL_HOURS`) as a backstop. |
| T3 | **Added** | `tests/server-auth.test.ts`: idle, past 12 h and no-`signedInAt` cookies are redirected with `ended=`; `tests/review-ui.test.tsx`: Sign in with `?ended=session_idle`. |
| T4 | **Added** | `tests/server-auth.test.ts`: bare `['admin']`, `['Admin','x']`, `é`, full-width `ａdmin` (in a segment and as the prefix) are 404; `HEAD /me` is 404. |
| T5 | **Added** | `tests/server-auth.test.ts`: NextAuth's own handler, given an idle cookie, answers `{}` with `Set-Cookie … Max-Age=0` and ends the backend sign-in. |

## 2026-12-25: idle sign-out removed by the user; 12 h kept
The user asked to remove the admin's 30-minute idle sign-out ("You were signed out after 30 minutes without
activity"). The admin no longer keeps `lastSeen`, never answers `session_idle`, and the forwarder writes the session
cookie back only after a token refresh. The 12-hour limit (`SESSION_MAX_AGE_S`), token refresh, CSRF, sign-out and the
401 handling are unchanged. The rows above that mention idle (R1, R3, R4, I5, T3, T5) describe the state on 2026-12-23.
The backend drops its own idle rule (R1's `ADMIN_IDLE_MINUTES`) separately. Test: `tests/server-auth.test.ts` "a
session unused for 2 hours is still signed in".

## Fixed in the backend (2026-12-23, after the review)
| ID | Status | Where |
|---|---|---|
| R1 | **Fixed** (user approved 45 min) | `app/repositories/tokens.py` `rotate`: an admin row is rotated only if `last_used_at` (set at sign-in and on every refresh) is within `ADMIN_IDLE_MINUTES` = 45 (`app/core/config.py`). `app/services/auth.py` `refuse_refresh`: an idle admin sign-in answers 401 `token_expired` (as at the 12 h end), and the row is revoked and the family blocked, so a retry gets `unauthenticated`. 45 = the admin's 30 idle minutes + one 15-minute access-token life. Phone sign-ins unchanged. |
| R2 | **Fixed** | `change_password` uses `caller.client`; an admin sign-in keeps its original `expires_at` (a sign-in already ended refuses with 401 `unauthenticated`); a phone one stays mobile with a fresh 30 days as before. The `Authorization` header now only picks the answer shape (body vs cookies). |
| R5 | **Fixed** | `Field` bounds: `ACCESS_TOKEN_TTL_S` 60–900, `REFRESH_TOKEN_TTL_DAYS` 1–90, `ADMIN_REFRESH_TOKEN_TTL_HOURS` 1–12, `ADMIN_IDLE_MINUTES` 5–60. A bad value fails at settings load (`tests/test_config.py::test_token_lifetimes_are_bounded`). |
| T1 | **Added** | `tests/integration/test_single_session.py`: body refresh of an admin sign-in every 40 min for 12 h keeps `cli=admin` and `expires_at`, then 401 `token_expired`; idle refusal at 45 min + 1 s, success at 45 min − 1 s; phone not affected after 3 days. |
| T2 | **Added** | same file: admin token as Bearer → stays `admin` with the same `expires_at`; phone token as a cookie → stays `mobile`. |

## Needs a user decision
- ~~R1~~: decided 2026-12-23 (45 min) and fixed, above.
- R3 (backend part): should a `pending` upload expire after some time?
