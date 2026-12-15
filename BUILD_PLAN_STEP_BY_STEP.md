# CourierTrack Lite: Build Plan in Product Flow Order (2 Developers)

This plan builds the product **in the order a real user would use it**:

1. First admin logs in
2. Admin creates parcels
3. Admin creates riders (invites them)
4. Admin assigns parcels to riders
5. Rider logs in and sees the rider page
6. Rider starts a run, shares location
7. Admin watches the live map, receiver watches the rider
8. Rider delivers with OTP or fails
9. Admin handles failures
10. Hardening, deploy, demo

There are no dates. Each phase is finished and demonstrated before the next one starts. It matches `schema.dbml`, `schema_constraints.sql`, `PROJECT_OVERVIEW_ROLES.md` and `AUTH_AND_ACCOUNT_FLOW.md`. Until `schema.dbml` is updated, the four auth tables are defined in section 4 of the auth file.

**Decisions already fixed (do not re-discuss):**
- The delivery round is called a **run** (table `runs`, buttons Start Run and End Run).
- Arriving distance is **200 m** (a named setting). Test with 190 m and 210 m.
- Latest rider position is stored in `runs.last_lat`, `last_lng`, `last_seen_at`.
- Phones are stored as 10 digits. The API removes `+91` and spaces first.
- Price is `Rs 50 + Rs 30 x kg`, stored as integer paise.
- Only `apply_transition()` may change `parcels.status`.
- **No passwords.** Everyone logs in with email plus a 6-digit code. There is no public sign-up.
- The first admin is created by the `create_admin` server command. Everyone else is **invited** by an admin.
- Account states: `invited`, `active`, `deactivated`. Status `active` is checked on every request.
- Sessions are secure cookies (access 15 min, refresh 7 days, rotated). Frontend and backend run on **one domain**. If that is impossible, use the header fallback in the auth file (Flow E).
- The 6-digit **login code** is not the 4-digit **delivery OTP**. Keep the names apart in code and UI.

---

## 1. Tech stack and folders

| Part | Choice |
|---|---|
| Backend | Python, FastAPI, SQLAlchemy 2, Alembic, pytest, ruff |
| Database | PostgreSQL (local or Docker), separate test database |
| Frontend | React, Vite, React Router, Leaflet + OpenStreetMap, vitest |
| Live updates | FastAPI WebSockets (authenticated by the session cookie) |
| Routing / ETA | OSRM public demo, with straight-line fallback |
| Auth | Email one-time codes, no passwords. Short-lived JWT access cookie plus rotating refresh session (httpOnly cookies). Email goes through a small service: console in dev, SMTP provider in production |

```
courier-track-lite/
  backend/
    app/
      core/        config.py, security.py, errors.py, deps.py
      models/      users.py, parcels.py, events.py, runs.py, locations.py,
                   login_codes.py, sessions.py, invitations.py, audit_log.py
      services/    status_machine.py, pricing.py, tracking_id.py, otp.py,
                   runs.py, location.py, geo.py, routing.py, tracking_view.py,
                   email.py, auth_codes.py, sessions.py, invites.py, audit.py
      scripts/     create_admin.py
      api/         auth.py, team.py, invites.py, audit.py, riders.py,
                   parcels.py, runs.py, location.py, live.py, track.py, ws.py
      ws/          hub.py
    alembic/
    tests/
  frontend/src/    api/, auth/, components/, pages/{admin,rider,track}/, hooks/
  simulator/
  docs/            api.md, phone-notes.md, plan files
```

---

## 2. The phases at a glance

| Phase | What gets built | Main owner | Needs |
|---|---|---|---|
| 0 | Setup | Both | nothing |
| 1 | First admin and admin login | Dev A | 0 |
| 2 | Parcels (status machine, create, list, detail, price, tracking link) | Dev A | 1 |
| 3 | Team: invite riders, accept, rider login, deactivate | Dev B | 1 |
| 4 | Assign parcels to riders | Dev A | 2, 3 |
| 5 | Rider page: my parcels | Dev A | 3, 4 |
| 6 | Start run and delivery OTPs | Dev B | 4, 5 |
| 7 | Location sharing from the rider phone | Dev B | 6 |
| 8 | Rider simulator | Dev B | 6 (extends with 7) |
| 9 | Admin live map, stale signal, routing | Dev A | 7, 8 |
| 10 | Receiver tracking page | Dev B | 7, 9 (routing part) |
| 11 | Delivery proof: OTP, fail, end run | Dev B | 6, 10 |
| 12 | Failed follow-up, history, dashboard, audit page | Dev A (audit page: Dev B) | 3, 11 |
| 13 | Security sweep and polish | Both | all |
| 14 | Deploy, README, demo | Both | 13 |

**Parallel work that is safe:** after Phase 1, Dev A builds Phase 2 while Dev B builds Phase 3. After Phase 6, Dev B continues with 7 and 8 while Dev A builds Phase 9 with seed data, then switches to the simulator.

**The one rule that keeps two people unblocked:** agree the `api.md` entries for a phase **before** coding it. The frontend uses mock data until the backend is ready.

---

## 3. Phase 0: Setup (both)

**Goal:** both developers can run everything locally.

| Step | What to do | How | Who |
|---|---|---|---|
| 0.1 | Create repo and branches | `/backend /frontend /simulator /docs`, branches `main` and `dev`, protect both, require 1 review | A |
| 0.2 | Copy docs | Put plan, rules and task files in `/docs`; rules also in `.agent/rules` | A |
| 0.3 | Backend skeleton | FastAPI app, `GET /health`, settings from environment, `.env.example` | A |
| 0.4 | Database | Run Postgres in Docker, create `courier` and `courier_test` databases | A |
| 0.5 | Core models and first migration | Build the 5 core SQLAlchemy models as `schema.dbml`, then put everything from `schema_constraints.sql` into the first Alembic migration with `op.execute`. Auth tables come later in their own migrations (Phase 1 and Phase 3) | A |
| 0.6 | Frontend skeleton | Vite React app, routes `/login`, `/accept-invite/:token`, `/admin/*`, `/rider/*`, `/track/:token`, one `api/client.js` | B |
| 0.7 | Shared map | `<Map>` component with Leaflet and OSM tiles | B |
| 0.8 | Test setup | pytest with a test database fixture (rollback per test), one `/health` test; vitest with one component test | B |
| 0.9 | Write `api.md` | Every endpoint, request, response, error code. Use the permission matrix in `PROJECT_OVERVIEW_ROLES.md` | Both |
| 0.10 | Lint and format | `ruff`, `eslint`, `prettier`, commands in README | B |

**Done when:** a fresh clone starts backend, frontend and database, shows the API docs page and an empty map, runs tests, and pushes a branch.

**Check:** run `alembic upgrade head` on an empty database, then try inserting a parcel with weight 0. It must fail (CHECK works).

---

## 4. Phase 1: First admin and admin login (Dev A, about 10 h)

**Goal:** the first admin is created by a command, logs in with an email code, and sees a protected admin page.

**Steps, in order:**
1. **Tests first:** code request gives the same reply for every email; right code logs in; wrong code counts; 5 wrong tries kill the code; expired and used codes fail; a deactivated user is blocked on the next request; refresh rotates and reuse of an old secret cancels the session; logout cancels the session; a rider cookie on an admin route gives 403; a wrong Origin on a POST gives 403; `lower(email)` is unique.
2. **One migration:** change `users` (email required and unique on `lower(email)`, `status` enum `user_status` replaces `is_active`, `last_login_at`, `invited_by`, no `password_hash`). Add `login_codes` and `sessions`. Details: section 4 of `AUTH_AND_ACCOUNT_FLOW.md`.
3. **`create_admin` command:** `python -m app.scripts.create_admin --name --email --phone`. Creates an active admin, refuses duplicates, never prints secrets.
4. **Settings:** `ENV`, `JWT_SECRET`, `CODE_HASH_SECRET`, `FRONTEND_ORIGIN`, `COOKIE_SECURE`, token lifetimes, `DEV_FIXED_CODE` (dev only). `email.py` prints to the console in dev, SMTP later.
5. **Endpoints:** `POST /auth/code/request`, `POST /auth/code/verify`, `POST /auth/refresh`, `POST /auth/logout`, `GET /me`. Codes stored as HMAC, compared in constant time, never logged.
6. **`deps.py`:** `get_current_user` (verifies the access cookie, **loads the user**, requires status `active`), `require_admin`, `require_rider`. Origin check on every non-GET request. CORS only for `FRONTEND_ORIGIN`, with credentials.
7. **Seed script (local only):** 1 admin, 3 riders, 6 parcels with pins in one city. Users have emails, status `active`, no passwords. Refuse to run when `ENV=production`. (Parcels need Phase 2 tables, so add the parcel part when Phase 2 is merged.)
8. **Frontend:** API client with cookies and one silent refresh on 401; auth context that calls `/me` on load; two-step login (email, then code, resend after 60 s); route guards by role with a loading state; placeholder `/admin` and `/rider` pages with Logout.
9. **Frontend tests:** two-step form validation, wrong-role redirect, page refresh keeps the user.

**Done when:** `create_admin` makes an admin; login with the console code lands on `/admin` showing the admin's name; refresh keeps the session; logout returns to login; a deactivated user is blocked at once; all tests pass.

**Milestone 1:** the admin can enter the system.

---

## 5. Phase 2: Parcels (Dev A, about 18 h)

**Goal:** the admin creates parcels with a unique tracking ID, a saved price and a private tracking link, and can find them again.

### 2A. Status machine and history (first, about 6 h)

1. **Table-driven test.** Allowed moves:

| From | To |
|---|---|
| created | assigned, cancelled |
| assigned | assigned (reassign), out_for_delivery, cancelled |
| out_for_delivery | delivered, failed |
| failed | assigned, returned |

   Every other pair must be rejected, including all moves out of `delivered`, `returned`, `cancelled`.
2. `status_machine.py`: `ALLOWED` dict and pure `is_allowed(from, to)`.
3. `apply_transition(session, parcel, to_status, user, *, rider_id=None, run_id=None, reason=None, note=None, extra=None)`:
   - lock the row (`SELECT ... FOR UPDATE`)
   - check `is_allowed`, else raise `ILLEGAL_STATUS_MOVE` (HTTP 409)
   - build **one UPDATE** that sets the new status together with the side fields for that move (pattern 1 in section 17)
   - insert the `parcel_events` row (`from_status`, `to_status`, `rider_id`, `reason`, `user_id`, `note`)
   - all in one transaction
4. Tests: every move writes one event; a rejected move writes nothing and changes nothing.
5. `GET /parcels/{id}/events` (admin).
6. Frontend: `<StatusBadge>` (text plus colour) and `<EventTimeline>`.

### 2B. Parcels (about 12 h)

1. **Pricing tests:** 1 kg = 8000 paise, 2.5 kg = 12500, 10 kg = 35000; 0, negative and over 50 kg rejected.
2. `pricing.py`: `Decimal`, `5000 + 3000 * weight`, round half up to integer paise.
3. **Test:** 50 parallel creates give 50 unique tracking IDs.
4. `tracking_id.py`: `'CT-' + lpad(nextval('parcel_tracking_seq'), 6, '0')`.
5. Tracking token: `secrets.token_urlsafe(32)`.
6. `POST /parcels`: validate (10-digit phones, address, weight; destination coordinates are optional but must be provided as a pair), status `created`, save price, write the first event (`from_status` null), return tracking ID, price and link.
7. `GET /parcels` with `status`, `rider_id`, `q` (tracking ID or receiver name), `limit`, `offset`. `GET /parcels/{id}` with events.
8. **Frontend:** New parcel form with a complete address input and live price preview (no map required); Parcels table with status badge, rider, search, filter, pagination, empty state; Detail page with all fields, tracking link with a **Copy** button, and the event timeline. Location-based features must handle address-only parcels with no coordinates.
9. Permission tests: a rider cannot create or list parcels.

**Done when:** the admin creates a parcel, sees its ID and price, finds it in the list, opens the detail page, copies the tracking link, and the timeline shows "Created". (The link opens a real page in Phase 10.)

---

## 6. Phase 3: Team, invite riders (Dev B, about 8 h)

**Goal:** the admin creates riders by invitation. Riders accept and can log in. The admin can deactivate people.

**Steps, in order:**
1. **Tests first:** only an admin can invite; the role comes from the admin's choice; duplicate email or phone rejected; a valid link works once; expired, used, cancelled and replaced links fail with the same message; deactivate blocks login and kills sessions at once; the last active admin cannot be deactivated; a rider with an active run cannot be deactivated; a rider cannot call any team endpoint.
2. **Migration:** `invitations` (token stored scrambled, expires in 3 days, `used_at`, `cancelled_at`, only one open invite per user) and `audit_log` (append only, same trigger style as `parcel_events`).
3. **Endpoints:** `POST /team/invite`, `GET /team`, `PATCH /team/{id}` (name, phone, email, role), `POST /team/{id}/resend-invite`, `/cancel-invite`, `/deactivate`, `/reactivate`, `GET /invites/{token}`, `POST /invites/{token}/accept`. Changing email or role cancels that person's sessions.
4. **Audit rows** for every account action (invited, resent, cancelled, accepted, deactivated, reactivated, role or email changed, login, logout).
5. **Frontend:** Team page (name, email, phone, role, state, last login, action buttons), Invite dialog, Accept-invite page with a clear "This invite is not valid" message, and a "copy invite link" button for WhatsApp sharing.

**Done when:** the admin invites a rider, the rider opens the link, accepts, logs in with an email code and lands on `/rider`; the admin deactivates the rider and the rider's next request fails; the last-admin rule holds.

**Fallback if time is short (Team-lite, about 3 h):** the admin adds a person directly with status `active`, and the person logs in with the email code. Keep deactivation and the last-admin rule.

**Milestone 2 (after Phases 2 to 5):** admin creates a parcel, invites a rider, assigns the parcel, and the rider sees it.

---

## 7. Phase 4: Assign parcels to riders (Dev A, about 5 h)

**Goal:** the admin gives a parcel to a rider.

**Steps, in order:**
1. **Tests:** assign works from `created` and `failed`; reassign while `assigned` works and keeps one rider; fails for `out_for_delivery`, `delivered`, `cancelled`, `returned`; fails if the user is not a rider with status `active`.
2. `GET /riders` (admin): riders with status `active`, for the drop-down.
3. `POST /parcels/{id}/assign`: call `apply_transition` to `assigned` with `rider_id`. `stop_order` = (max `stop_order` of that rider's open parcels) + 1, calculated while the rider row is locked.
4. On retry (from `failed`) the same UPDATE clears `run_id`, `otp_code`, `failure_reason`, `failure_note` and sets `otp_attempts=0`.
5. **Frontend:** assign drop-down on the parcel detail page, and quick assign in the parcel list.

**Done when:** the admin assigns a parcel, the status becomes `assigned`, and the timeline shows "Assigned to <rider>".

---

## 8. Phase 5: Rider page, my parcels (Dev A, about 3 h)

**Goal:** the rider logs in and sees only their own parcels.

**Steps, in order:**
1. **Tests:** rider A cannot see rider B's parcels; admin gets 403 on rider endpoints.
2. `GET /my/parcels` (rider only): own parcels in `assigned` and `out_for_delivery`, ordered by `stop_order`.
3. **Frontend:** the rider home page shows the stops in order (address, receiver name), with the empty state "No parcels assigned yet". Layout checked at 360 px.

**Done when:** the invited rider logs in and sees exactly the parcels assigned to them, and nobody else's.

---

## 9. Phase 6: Start run and delivery OTPs (Dev B, about 7 h)

**Goal:** Start Run turns assigned parcels into out-for-delivery with OTPs.

**Steps, in order:**
1. **Tests:** no parcels gives a clear error; two parcels both become `out_for_delivery` with the same `run_id` and a 4-digit OTP each; a second start gives 409; a DB test that a second active run row fails (partial unique index).
2. `otp.py`: `generate_otp()` returns 4 digits with `secrets.randbelow(10000)` formatted with zero padding.
3. `start_run(rider)` in one transaction: create the `runs` row, load the rider's `assigned` parcels ordered by `stop_order`, call `apply_transition` for each with `run_id`, a new OTP, `otp_attempts=0`.
4. `POST /runs/start`, `GET /runs/current` (rider only).
5. **Frontend:** the rider page shows the privacy notice ("Your location is shared only while a run is active.") and a large **Start Run** button, disabled when there are no parcels. After start, the page switches to the "run active" view with stops in order.
6. Component test: the notice is visible before Start Run.

**Done when:** the rider taps Start Run, parcels become `out_for_delivery` with OTPs, and a second run is blocked.

---

## 10. Phase 7: Location sharing (Dev B, about 10 h)

**Goal:** the phone sends location only during a run, and the server saves it.

**Steps, in order:**
1. **Tests:** no run gives 409 `NO_ACTIVE_RUN`; active run gives 201 with the correct `run_id`; after the run ends gives 409; two posts within 1 second save one; bad lat/lng gives 422.
2. `location.py`: find the active run for the rider; reject if the last point is under 2 seconds old; insert into `locations`; update `runs.last_lat`, `last_lng`, `last_seen_at` in the same transaction.
3. `POST /location` (rider only).
4. `GET /live/riders` (admin): for each active run, name, last position, `last_seen_at`, count of open parcels.
5. **Frontend:** `useGeolocation` hook (watchPosition, errors for denied and unavailable). While a run is active, send the position every 3 to 5 seconds, show "Sharing location", and show a clear message if permission is denied. Stop the watch on End Run, logout and page unload.
6. **Real phone test** over https (use a tunnel). Write `docs/phone-notes.md`: screen lock behaviour, battery.

**Done when:** the phone (or a manual call) posts locations during a run and they are saved; posts before start and after end are rejected.

---

## 11. Phase 8: Rider simulator (Dev B, about 8 h)

**Goal:** fake riders move on real roads, so nobody has to walk around with a phone.

**Steps, in order:**
1. Script with arguments: `--base-url`, `--riders 3`, `--speed 1`.
2. Log in as the seed riders. In dev the simulator uses `DEV_FIXED_CODE` to complete the email-code login and keep the cookies (never allowed outside `ENV=dev`).
3. Call `POST /runs/start`.
4. OSRM client: request a road route between two points in the city and convert it to a list of points.
5. Walk the list. Every 2 to 3 seconds call `POST /location` with the next point (multiply the step size by `--speed`).
6. Run 3 riders in parallel with asyncio.
7. Cache routes in `routes.json` so the demo works if OSRM is slow.
8. Refuse a non-local URL unless `--allow-remote` is passed.
9. Stretch: `--drop-signal` stops posting for 70 seconds (tests the stale marker).
10. A short README with the exact commands.

**Done when:** one command makes 3 riders move and rows appear in `locations`.

**Milestone 3 (after Phases 6 to 8):** a rider starts a run, locations are saved, and the simulator moves 3 riders.

---

## 12. Phase 9: Admin live map (Dev A, about 18 h)

**Goal:** the admin sees every rider moving on one map.

### 9A. Geo and routing (hand off to Phase 10 as soon as it is done)

1. **Tests:** `haversine_m` for known city points; `is_arriving` true at 190 m and false at 210 m; routing parses a mocked OSRM response; a timeout or failure uses straight distance divided by 20 km/h and sets `approximate=true`.
2. `geo.py`: `haversine_m`, `is_arriving(distance_m, threshold_m=ARRIVING_M)` with `ARRIVING_M = 200` in config.
3. `routing.py`: `get_eta(from, to)` with a 2-second timeout and the fallback. It never blocks location saving (it is called from the tracking view, not from `POST /location`).

### 9B. Live map

1. WebSocket hub (`ws/hub.py`): admin channel, rejects connections without a valid **admin session cookie** (the browser sends it when connecting).
2. On every accepted location, broadcast `rider_position`. On run end, broadcast `run_ended`.
3. **Stale test** with a fake clock: 59 s not stale, 61 s stale, a new point clears it.
4. Background task every 10 seconds: runs with `last_seen_at` older than 60 s that are not yet marked stale get `rider_stale` broadcast.
5. `useWebSocket` hook with auto reconnect and a "reconnecting" state.
6. **Live map page:** first load `GET /live/riders`, then WebSocket updates. One marker per rider with name and "last updated N seconds ago".
7. Stale marker: grey with "signal lost", still at the last known position.
8. Destination pins for active parcels; side panel with riders and remaining stops, click to centre.
9. **Test:** a rider session cookie is rejected on the admin WebSocket.

**Done when:** with the simulator running, the map shows riders moving, "last updated" counts up, and a rider turns stale after 60 seconds without updates.

---

## 13. Phase 10: Receiver tracking page (Dev B, about 14 h)

**Goal:** the receiver opens the private link and watches the rider arrive.

**Steps, in order:**
1. **Tests:** wrong token gives 404; tracking ID used as a token gives 404; `created` and `assigned` show no rider and no OTP; `out_for_delivery` shows rider position, OTP, ETA, stops ahead; `delivered`, `failed`, `returned`, `cancelled` show only the final status; another parcel's data never appears.
2. `tracking_view.py`: one function that builds the receiver response from the parcel status. **Nothing else may build receiver data.**
3. Stops ahead = parcels with the same `run_id`, lower `stop_order`, status `out_for_delivery`.
4. `GET /track/{token}` (public, rate limited). Until `routing.py` arrives, use a straight-line ETA function.
5. `WS /ws/track/{token}`: on each position of the parcel's run, push the same payload `GET /track/{token}` returns. Close the socket when the parcel reaches a final status.
6. **Frontend** at `/track/:token`: status banner, map with destination and rider, ETA, stops ahead, "Arriving" notice (200 m or less).
7. OTP box ("Give this code to the rider at the door") only while out for delivery.
8. Stale notice with the last known time, and a reconnecting state.
9. Final states: delivered (with time), failed (friendly message), invalid link ("This link is not valid").
10. Layout check at 360 px and component tests for before run, out for delivery, stale, delivered, invalid link.

**Done when:** with the simulator running, the receiver link shows the rider approaching, ETA falling, stops ahead dropping, and "Arriving" near the end. Before and after delivery it shows nothing live.

**Milestone 4 (after Phases 9 and 10):** live map and receiver page work. **Deploy a first version now** (https is needed for phone GPS) and test on real phones.

---

## 14. Phase 11: Delivery proof (Dev B, about 12 h)

**Goal:** the rider completes a delivery with the OTP, or records why it failed, and ends the run.

**Steps, in order:**
1. **Tests:** correct OTP delivers and clears the OTP; wrong OTP gives 400 `WRONG_OTP` and `otp_attempts+1`; after 3 wrong tries `OTP_LOCKED`; a used OTP does not work again; another rider's parcel is refused; fail needs a valid reason; `other` needs a note; a parcel not `out_for_delivery` cannot fail; end run is blocked while any parcel is `out_for_delivery` (409 `RUN_HAS_OPEN_PARCELS`).
2. `POST /parcels/{id}/deliver`: check ownership and status, lock the row, compare the OTP with `hmac.compare_digest`, on mismatch increment attempts, on match call `apply_transition` to `delivered` (clears the OTP in the same UPDATE).
3. `POST /parcels/{id}/fail`: `apply_transition` to `failed` with `reason` and `note`; the event stores the reason; OTP cleared.
4. `POST /runs/end`: all run parcels must be `delivered` or `failed`; set `ended_at`, `is_active=false`; broadcast `run_ended`.
5. **Frontend:** Stop detail page (address, receiver name, tap-to-call phone, OTP input, **Deliver**, clear wrong-OTP message); **Fail** with the reason list and a note when "other"; **End Run** enabled only when every stop is done, and it stops the GPS watch.
6. Stretch: a button that opens the next stop in a maps app.
7. Component tests for the OTP input, the reason list, and the End Run disabled state.

**Done when:** one parcel goes from `out_for_delivery` to `delivered` with the OTP, another goes to `failed` with a reason, the run ends only after both are done, and tracking stops.

---

## 15. Phase 12: Failed follow-up, history, dashboard (Dev A, about 8 h, plus audit page by Dev B, about 3 h)

**Goal:** the admin deals with failed parcels and sees the full story of every parcel and account.

**Steps, in order:**
1. **Tests:** `failed` to `assigned` works; `failed` to `returned` works; `returned` cannot be assigned; every move writes an event.
2. `POST /parcels/{id}/return` (admin). Optional `POST /parcels/{id}/cancel` for `created` or `assigned`.
3. Retry uses assign (already clears old data, see Phase 4).
4. **Detail page:** failure reason and note, **Retry** and **Mark as returned** buttons; polished timeline with time, from and to status, user name, rider name, reason.
5. `GET /parcels/summary`: counts created, out for delivery, delivered today, failed today. "Today" counts use `parcel_events.created_at` (index `to_status, created_at`).
6. **Frontend:** dashboard strip and a "Failed" filter on the parcel list.
7. Stretch: admin OTP override with a written reason for a locked parcel (needs an endpoint and an event).
8. **Audit page (Dev B):** `GET /audit` (admin) with `limit`, `offset`, filter by person and action; page showing time, who, action, target. Test: every account action has a row, rows cannot be updated or deleted, a rider gets 403.

**Done when:** the admin can retry or return a failed parcel, sees the complete history of any parcel and account, and the dashboard counts match the data.

**Milestone 5 (after Phases 11 and 12):** the whole delivery flow works end to end.

---

## 16. Phase 13 and 14: Hardening, deploy, demo (both)

### Phase 13: Security sweep and polish

| Check | Who |
|---|---|
| Every rule R1 to R19 has a passing test | A |
| All auth tests in section 8 of `AUTH_AND_ACCOUNT_FLOW.md` pass | A |
| Permission matrix test: every endpoint as admin, rider, receiver, anonymous, compared to `api.md` | B |
| No response leaks code hashes, token hashes, session data, other riders' data, or an OTP outside the allowed case | A |
| Logs contain no tokens, cookies, login codes or delivery OTPs | B |
| CORS with credentials, cookie flags (HttpOnly, Secure, SameSite), Origin check on non-GET requests, token expiry, rate limits on code request, code verify, invite accept and tracking | B |
| Loading, error and empty states on every page | Both |
| Real phone test of rider and receiver pages | Both |
| Run the simulator with 3 riders for 10 minutes: watch errors, memory, WebSocket drops | Both |
| Stretch: delete locations older than 30 days in batches | A |

### Phase 14: Deploy, README, demo

1. Deploy backend and database on Render, Railway or Fly.io with https (A). Run migrations (A). **Do not run the seed on the live database.** Run `create_admin` once with your real email (A). Set `JWT_SECRET`, `CODE_HASH_SECRET`, `COOKIE_SECURE=true`, `FRONTEND_ORIGIN` and the email provider settings.
2. Serve the frontend from the same domain as the backend so cookies work on phones, and set CORS and environment variables (B). Test GPS, WebSockets and the tracking link on a real phone (B).
3. README: overview, flow diagram, rules, setup (including **how to create the first admin**), screenshots or GIF. Add the **privacy note**: what is tracked (rider position), when (only during an active run), for how long (30 days).
4. Record the 2-minute demo: admin logs in, creates a parcel, invites a rider, assigns; rider starts a run; admin map and receiver page; deliver with OTP; fail one with a reason; show the history; close with "Location is collected only during a run, and the receiver sees only their own parcel."
5. Resume bullet with real numbers (simulated riders, number of tests).

**Milestone 6:** all items in the plan's "Definition of done" are ticked.

---

## 17. Key code patterns (give these to the AI agent)

**Pattern 1: one UPDATE per transition.** CHECK constraints are tested after each statement, so side fields must change together with the status.

| Move | Fields set in the same UPDATE |
|---|---|
| created to assigned | `status`, `rider_id`, `stop_order` |
| assigned to assigned | `rider_id`, `stop_order` |
| assigned to out_for_delivery | `status`, `run_id`, `otp_code`, `otp_attempts=0` |
| out_for_delivery to delivered | `status`, `otp_code=NULL` |
| out_for_delivery to failed | `status`, `failure_reason`, `failure_note`, `otp_code=NULL` |
| failed to assigned (retry) | `status`, `rider_id`, `stop_order`, `run_id=NULL`, `otp_code=NULL`, `otp_attempts=0`, `failure_reason=NULL`, `failure_note=NULL` |
| failed to returned | `status` |
| created or assigned to cancelled | `status` |

**Pattern 2: who may see what.**
- Receiver data only from `tracking_view.py`.
- The delivery OTP appears in a response only for the receiver of an `out_for_delivery` parcel (never in rider or admin parcel lists, unless the admin override stretch is built).
- Rider endpoints always filter by `rider_id = current_user.id`.
- Auth: the current user is always loaded from the database and must have status `active`. Roles are set only by an admin on the server. Login codes, invite tokens and refresh secrets are stored scrambled and never logged.

**Pattern 3: error codes (agree in `api.md`).**
`ILLEGAL_STATUS_MOVE` 409, `NO_ACTIVE_RUN` 409, `RUN_ALREADY_ACTIVE` 409, `RUN_HAS_OPEN_PARCELS` 409, `WRONG_OTP` 400, `OTP_LOCKED` 423 or 409 (pick one and keep it), `INVALID_LINK` 404, `FORBIDDEN` 403, `UNAUTHENTICATED` 401, `RATE_LIMITED` 429, `INVALID_CODE` 400, `INVALID_INVITE` 410, `LAST_ADMIN` 409, `RIDER_HAS_ACTIVE_RUN` 409.

---

## 18. Sync points (who waits for whom)

| When this is merged | Phase | The other developer can then |
|---|---|---|
| Session login, `deps.py`, `email.py`, `create_admin` | 1 (A) | Start Phase 3 (team and invites), and write protected endpoints |
| `apply_transition()` and `parcels` table | 2 (A) | Build Phase 6 (start run) on real code instead of a stub |
| Team and invites, riders can log in | 3 (B) | Test Phase 5 (rider page) with a real rider login |
| Assignment | 4 (A) | Start Phase 6 with real assigned parcels |
| Run and location endpoints | 6, 7 (B) | Build the live map on real data (Phase 9) |
| Simulator | 8 (B) | Watch riders move while building Phase 9 |
| `geo.py` and `routing.py` | 9A (A) | Replace the straight-line stub in Phase 10 |

Until a dependency is merged, use seed data, a stub that sets the same fields in one UPDATE, or a fake current user in tests. If an API shape changes: update `api.md` in the same pull request and message the other developer.

---

## 19. Effort at a glance

| Phase | Hours | Owner |
|---|---|---|
| 0 Setup | 8 each | Both |
| 1 First admin and login | 10 | A |
| 2 Parcels | 18 | A |
| 3 Team and invites | 8 | B |
| 4 Assignment | 5 | A |
| 5 Rider page | 3 | A |
| 6 Start run and OTP | 7 | B |
| 7 Location sharing | 10 | B |
| 8 Simulator | 8 | B |
| 9 Live map | 18 | A |
| 10 Receiver page | 14 | B |
| 11 Delivery proof | 12 | B |
| 12 Failed follow-up and dashboard | 8 | A |
| 12 Audit page | 3 | B |
| 13 Sweep and polish | 6 each | Both |
| 14 Deploy and demo | 6 each | Both |

Dev A about 62 h and Dev B about 62 h in total, including the shared phases. Dev A carries most of the early phases, so Dev B can take frontend pages from Phase 2 (parcel list and detail) if Dev A is behind.

---

## 20. If you fall behind (cut in this order)

1. Stretch tasks (OTP override, maps-app button, location cleanup, `--drop-signal`, log out everywhere, email and role change, audit page polish)
2. Failure reason list (keep one generic reason)
3. Dashboard counts strip
4. Timeline polish (keep a plain list)
5. ETA (show distance only)
6. Stale marker styling (keep the text label)
7. Full invite flow: fall back to Team-lite (admin adds a person who logs in with the email code). Keep deactivation and the last-admin rule.

**Never cut:** live admin map, receiver tracking link, "location only during a run", OTP delivery, email-code login, the active-status check on every request, deactivation that blocks at once, and tests for rules R4 (status machine), R9 (location only during run), R12 (receiver sees own parcel only) and R14 (OTP).

---

## 21. Routine for every phase

1. Short check-in: finished, doing, blocked.
2. Per task: read the task and rules, write tests first, build backend then frontend, run lint, format and tests, open a pull request into `dev`, the reviewer approves within one working day.
3. Branch names: `feat/p2-parcel-create`, `test/p2-status-machine`. Phase and step in commits and pull requests.
4. Merge `dev` into `main` at each milestone, when that phase's "Done when" passes.
5. Demo each phase's "Done when" to the other developer before starting the next dependent phase.

**Agent prompt (copy for every task):**

```
Follow AGENT_RULES_CourierTrack_Lite.md and schema.dbml (and AUTH_AND_ACCOUNT_FLOW.md for any auth work).

Task: Phase <number> - <step> - <title>
Rules touched: R<numbers>

1. Read the task and rules.
2. Show a short plan: files, functions, tests.
3. Write tests first.
4. Implement the smallest change that passes them.
5. Run lint, format and tests, fix failures.
6. Tell me what changed, how to run it, what is left.

Status changes only through apply_transition (one UPDATE per move).
Never log codes, tokens, cookies or OTPs.
Do not add features, libraries, tables or endpoints that are not in the task.
Ask before changing anything on the "Ask before doing" list.
```