# CourierTrack Lite: Step-by-Step Build Plan (2 Developers, 3 Weeks)

This plan says **what to build, how to build it, and in which order**, module by module. It matches `schema.dbml`, `schema_constraints.sql` and `PROJECT_OVERVIEW_ROLES.md`.

**Decisions already fixed (do not re-discuss):**
- The delivery round is called a **run** everywhere (table `runs`, buttons Start Run and End Run).
- Arriving distance is **200 m** (a named setting). Test with 190 m and 210 m.
- Latest rider position is stored in `runs.last_lat`, `last_lng`, `last_seen_at`.
- Phones are stored as 10 digits. The API removes `+91` and spaces first.
- Price is `Rs 50 + Rs 30 x kg`, stored as integer paise.
- Only `apply_transition()` may change `parcels.status`.

---

## 1. Tech stack and folders

| Part | Choice |
|---|---|
| Backend | Python, FastAPI, SQLAlchemy 2, Alembic, pytest, ruff |
| Database | PostgreSQL (local or Docker), separate test database |
| Frontend | React, Vite, React Router, Leaflet + OpenStreetMap, vitest |
| Live updates | FastAPI WebSockets |
| Routing / ETA | OSRM public demo, with straight-line fallback |
| Auth | JWT, password hashing with bcrypt or argon2 |

```
courier-track-lite/
  backend/
    app/
      core/        config.py, security.py, errors.py, deps.py
      models/      users.py, parcels.py, events.py, runs.py, locations.py
      services/    status_machine.py, pricing.py, tracking_id.py, otp.py,
                   runs.py, location.py, geo.py, routing.py, tracking_view.py
      api/         auth.py, riders.py, parcels.py, runs.py, location.py,
                   live.py, track.py, ws.py
      ws/          hub.py
    alembic/
    tests/
  frontend/src/    api/, auth/, components/, pages/{admin,rider,track}/, hooks/
  simulator/
  docs/            api.md, phone-notes.md, plan files
```

---

## 2. The build order (dependency chain)

```
M0 setup
 ├─ M1 login/roles ───────────┐
 ├─ M2 status machine ────────┼─> M3 parcels ─> M4 assign
 └─ M7 simulator (first)      │
        M1+M2 ─> M5 runs/OTP ─> M6 location ─> M8 admin map ─> M9 receiver page
                                                 (routing.py hand-off)
 M5+M6+M9 ─> M10 delivery proof ─> M11 failed follow-up ─> M12 sweep ─> M13 deploy
```

**The one rule that keeps two people unblocked:** agree `api.md` for a module **before** coding it. The frontend uses mock data until the backend is ready.

---

## 3. Phase 0: Setup (Days 1 to 2, both)

**Goal:** both developers can run everything locally.

| Step | What to do | How | Who |
|---|---|---|---|
| 0.1 | Create repo and branches | `/backend /frontend /simulator /docs`, branches `main` and `dev`, protect both, require 1 review | A |
| 0.2 | Copy docs | Put plan, rules and task files in `/docs`; rules also in `.agent/rules` | A |
| 0.3 | Backend skeleton | FastAPI app, `GET /health`, settings from environment, `.env.example` | A |
| 0.4 | Database | Run Postgres in Docker, create `courier` and `courier_test` databases | A |
| 0.5 | Models and first migration | Build 5 SQLAlchemy models exactly as `schema.dbml`, then put everything from `schema_constraints.sql` into the first Alembic migration with `op.execute` | A |
| 0.6 | Frontend skeleton | Vite React app, routes `/login`, `/admin/*`, `/rider/*`, `/track/:token`, one `api/client.js` | B |
| 0.7 | Shared map | `<Map>` component with Leaflet and OSM tiles | B |
| 0.8 | Test setup | pytest with a test database fixture (rollback per test), one `/health` test; vitest with one component test | B |
| 0.9 | Write `api.md` | Every endpoint, request, response, error code. Use the permission matrix in `PROJECT_OVERVIEW_ROLES.md` | Both |
| 0.10 | Seed script | 1 admin, 3 riders, 6 parcels with pins in one city, all with valid 10-digit phones | B |
| 0.11 | Lint and format | `ruff`, `eslint`, `prettier`, commands in README | B |

**Done when:** a fresh clone starts backend, frontend and database, shows the API docs page and an empty map, runs tests, and pushes a branch.

**Check:** run `alembic upgrade head` on an empty database, then try inserting a parcel with weight 0. It must fail (CHECK works).

---

## 4. Week 1: Basics and the first moving dot

### Day 1 to 2

#### M1: Login, roles, riders (Dev A, 8 h)

**What:** admin and rider log in. Every endpoint knows who is calling.

**How, in order:**
1. Write tests first: right password OK, wrong password fails, inactive user fails, rider on admin endpoint gives 403, no token gives 401.
2. `core/security.py`: hash and verify password, create and decode JWT (include `sub`, `role`, expiry).
3. `core/deps.py`: `get_current_user`, `require_admin`, `require_rider`. Each reloads the user and checks `is_active`.
4. `POST /login`, `GET /me`. Normalize phone before lookup. Return the same error for "no user" and "wrong password".
5. `POST /riders`, `GET /riders` (admin). Phone unique (database also enforces it).
6. Login rate limit: 5 per minute per IP and phone.
7. Frontend: login page, auth context (token in memory plus sessionStorage), route guards by role, logout, Riders page with add form.
8. Frontend test: form validation and wrong-role redirect.

**Done when:** admin lands in admin area, rider in rider area, rider cannot open admin pages, admin can add a rider.

#### M7: Rider simulator, first part (Dev B, 8 h total, M7.1 to M7.5 now)

**What:** fake riders that move on real roads.

**How:**
1. Script with arguments: `--base-url`, `--riders 3`, `--speed 1`.
2. Log in as seed riders, call `POST /runs/start` (if M5 is not ready, post to a stub and switch later).
3. OSRM client: request a road route between two points in the city, convert it to a list of points.
4. Walk the list. Every 2 to 3 seconds `POST /location` with the next point (multiply step size by `--speed`).
5. Run 3 riders in parallel with asyncio.
6. Finish later in the week: cache routes in `routes.json`, refuse non-local URL without `--allow-remote`, stretch `--drop-signal`, README.

**Done when:** one command makes 3 riders move and rows appear in `locations`.

### Day 3

#### M2: Status machine and audit trail (Dev A, 6 h, done by Day 3)

**What:** one function is the only place status changes. **Dev B waits on this.**

**How, in order:**
1. Table-driven test. Allowed moves:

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
   - build **one UPDATE** that sets the new status together with the side fields for that move (see pattern in section 7)
   - insert the `parcel_events` row (`from_status`, `to_status`, `rider_id`, `reason`, `user_id`, `note`)
   - all in one transaction
4. Test: every move writes one event; a rejected move writes nothing and changes nothing.
5. `GET /parcels/{id}/events` (admin).
6. Frontend: `<StatusBadge>` (text plus colour) and `<EventTimeline>`.

**Done when:** all pairs are tested, and a search of the code finds no other place writing `parcels.status`. **Hand off to Dev B today.**

#### M5: Runs and OTP (Dev B, 7 h)

**What:** Start Run turns assigned parcels into out-for-delivery with OTPs.

**How:**
1. Tests: no parcels gives 409/400; two parcels both become `out_for_delivery` with the same `run_id` and a 4-digit OTP each; second start gives 409; DB test that a second active run row fails (partial unique index).
2. `otp.py`: `generate_otp()` returns 4 digits with `secrets.randbelow(10000)` formatted with zero padding.
3. `start_run(rider)` in one transaction: create `runs` row, load the rider's `assigned` parcels ordered by `stop_order`, call `apply_transition` for each with `run_id`, a new OTP, `otp_attempts=0`. Until Dev A hands off, use a stub that sets the same fields in one UPDATE.
4. `POST /runs/start`, `GET /runs/current`.
5. Frontend rider page: privacy notice ("Your location is shared only while a run is active."), large Start Run button disabled with no parcels, then "run active" view with stops in order.
6. Component test: notice is visible before Start Run.

**Done when:** rider taps Start Run, parcels have OTPs, second run is blocked.

### Day 3 to 5

#### M3: Parcels (Dev A, 12 h)

**What:** create, list, detail, price, tracking ID.

**How, in order:**
1. Pricing tests: 1 kg = 8000 paise, 2.5 kg = 12500, 10 kg = 35000; 0, negative and over 50 kg rejected.
2. `pricing.py`: `Decimal`, `5000 + 3000 * weight`, round half up to integer paise.
3. Test: 50 parallel creates give 50 unique IDs.
4. `tracking_id.py`: `'CT-' + lpad(nextval('parcel_tracking_seq'), 6, '0')`.
5. Token: `secrets.token_urlsafe(32)`.
6. `POST /parcels`: validate (10-digit phones, weight, lat/lng), status `created`, save price, write the first event (`from_status` null), return tracking ID, price and link.
7. `GET /parcels` with `status`, `rider_id`, `q` (tracking ID or receiver name), `limit`, `offset`. `GET /parcels/{id}` with events.
8. Frontend: New parcel form with **map pin drop** and live price preview; Parcels table with badge, rider, search, filter, pagination, empty state; Detail page with tracking link and **Copy** button.
9. Permission tests: rider cannot create or list.

**Done when:** admin creates a parcel, sees ID and price, finds it, opens detail with the link.

#### M4: Assignment (Dev A, 5 h)

**What:** admin gives a parcel to a rider.

**How:**
1. Tests: assign works from `created` and `failed`; reassign while `assigned` works and keeps one rider; fails for `out_for_delivery`, `delivered`, `cancelled`, `returned`; fails if the user is not an active rider.
2. `POST /parcels/{id}/assign`: call `apply_transition` to `assigned` with `rider_id`. `stop_order` = (max `stop_order` of that rider's open parcels) + 1, calculated while the rider row is locked.
3. On retry (from `failed`) the same UPDATE clears `run_id`, `otp_code`, `failure_reason`, `failure_note` and sets `otp_attempts=0`.
4. `GET /my/parcels` (rider, own parcels, `assigned` and `out_for_delivery` only, ordered by `stop_order`).
5. Frontend: assign drop-down on detail and in list; rider "My run" page with empty state.
6. Isolation test: rider A cannot see rider B's parcels.

**Done when:** assigned parcel appears only for its rider.

#### M6: Location ingest and rider GPS (Dev B, 10 h)

**What:** phone sends location only during a run.

**How:**
1. Tests: no run gives 409 `NO_ACTIVE_RUN`; active run gives 201 with correct `run_id`; after end gives 409; two posts within 1 second save one; bad lat/lng gives 422.
2. `location.py`: find active run for the rider; reject if last point is under 2 seconds old; insert into `locations`; update `runs.last_lat`, `last_lng`, `last_seen_at` in the same transaction.
3. `POST /location` (rider only). `GET /live/riders` (admin): for each active run, name, last position, `last_seen_at`, count of open parcels.
4. Frontend `useGeolocation` hook (watchPosition, errors for denied and unavailable).
5. Rider page: while run is active send position every 3 to 5 seconds, show "Sharing location", show clear message if permission denied.
6. Stop watch on End Run, logout, page unload.
7. Real phone test over https (tunnel). Write `docs/phone-notes.md`: screen lock behaviour, battery.

**Done when:** simulator or phone posts are saved; posts before start and after end are rejected.

**Week 1 merge checkpoint:** admin creates and assigns a parcel, simulated rider starts a run, locations are saved. Merge `dev` into `main`.

---

## 5. Week 2: The star feature

### Day 1 to 2

#### M8 part 1: geo and routing (Dev A) **hand off by Day 2**

1. Tests: `haversine_m` for known city points; `is_arriving` true at 190 m, false at 210 m; routing parses a mocked OSRM response; timeout or failure uses straight distance / 20 km/h and sets `approximate=true`.
2. `geo.py`: `haversine_m`, `is_arriving(distance_m, threshold_m=ARRIVING_M)` with `ARRIVING_M = 200` in config.
3. `routing.py`: `get_eta(from, to)` with 2 second timeout and the fallback. It never blocks location saving (called from the tracking view, not from `POST /location`).
4. WebSocket hub (`ws/hub.py`): admin channel, rejects connections without a valid **admin** JWT.
5. On every accepted location, broadcast `rider_position`. On run end, broadcast `run_ended`.

#### M9 part 1: tracking view (Dev B)

1. Tests: wrong token 404; tracking ID used as token 404; `created` and `assigned` show no rider and no OTP; `out_for_delivery` shows rider position, OTP, ETA, stops ahead; `delivered`, `failed`, `returned`, `cancelled` show only the final status.
2. `tracking_view.py`: one function that builds the receiver response from the parcel status. **Nothing else may build receiver data.**
3. Stops ahead = parcels with the same `run_id`, lower `stop_order`, status `out_for_delivery`.
4. `GET /track/{token}` public, rate limited. Until `routing.py` arrives, use a straight-line ETA function.

### Day 3 to 4

#### M8 part 2: live map (Dev A)

1. Stale test with a fake clock: 59 s not stale, 61 s stale, new point clears it.
2. Background task every 10 seconds: runs with `last_seen_at` older than 60 s that are not yet marked stale get `rider_stale` broadcast.
3. `useWebSocket` hook with auto reconnect and a "reconnecting" state.
4. Live map page: first load `GET /live/riders`, then WebSocket updates. Marker per rider with name and "last updated N seconds ago".
5. Stale marker: grey with "signal lost", still at last known position.
6. Destination pins for active parcels; side panel with riders and remaining stops, click to centre.
7. Test: a rider token is rejected on the admin WebSocket.

#### M9 part 2: receiver page (Dev B)

1. `WS /ws/track/{token}`: on each position of the parcel's run, push the same payload `GET /track/{token}` returns. Close the socket when the parcel reaches a final status.
2. Page `/track/:token`: status banner, map with destination and rider.
3. ETA, stops ahead, "Arriving" notice (200 m or less).
4. OTP box ("Give this code to the rider at the door") only while out for delivery.
5. Stale notice with last known time; reconnecting state.

### Day 5

- M8: tests, fixes. M9: final states (delivered with time, failed message, "This link is not valid"), 360 px layout check, component tests for before run, out for delivery, stale, delivered, invalid link.
- **Deploy a first version** (https needed for phone GPS).

**Week 2 merge checkpoint:** with the simulator running, the admin map shows riders moving, "last updated" counts up, a rider goes stale after 60 s of silence, and the receiver link shows the rider approaching.

---

## 6. Week 3: Delivery proof, polish, demo

### Day 1 to 3

#### M10: Delivery proof (Dev B, 12 h)

1. Tests: correct OTP delivers and clears the OTP; wrong OTP gives 400 `WRONG_OTP` and `otp_attempts+1`; after 3 wrong, `OTP_LOCKED`; a used OTP does not work again; another rider's parcel is refused; fail needs a valid reason; `other` needs a note; a parcel not `out_for_delivery` cannot fail; end run blocked while any parcel is `out_for_delivery` (409 `RUN_HAS_OPEN_PARCELS`).
2. `POST /parcels/{id}/deliver`: check ownership and status, lock row, compare OTP with `hmac.compare_digest`, on mismatch increment attempts, on match call `apply_transition` to `delivered` (clears OTP in the same UPDATE).
3. `POST /parcels/{id}/fail`: `apply_transition` to `failed` with `reason` and `note`; event stores the reason; OTP cleared.
4. `POST /runs/end`: all run parcels must be `delivered` or `failed`; set `ended_at`, `is_active=false`; broadcast `run_ended`.
5. Frontend: Stop detail (address, receiver name, tap-to-call phone, OTP input, Deliver, clear wrong-OTP message); Fail with reason list and note when `other`; End Run enabled only when every stop is done and it stops the GPS watch.
6. Component tests for OTP input, reason list, End Run disabled.

#### M11: Failed follow-up and history (Dev A, 8 h)

1. Tests: `failed` to `assigned` works; `failed` to `returned` works; `returned` cannot be assigned; every move writes an event.
2. `POST /parcels/{id}/return` (admin). Optional `POST /parcels/{id}/cancel` for `created` or `assigned`.
3. Retry uses assign (already clears old data, see M4).
4. Detail page: failure reason and note, **Retry** and **Mark as returned** buttons; polished timeline with time, from to status, user name, rider name, reason.
5. `GET /parcels/summary`: counts created, out for delivery, delivered today, failed today. "Today" counts use `parcel_events.created_at` (index `to_status, created_at`).
6. Frontend dashboard strip and "Failed" filter.

### Day 3 to 4: M12 Security sweep (both)

| Check | Who |
|---|---|
| Every rule R1 to R19 has a passing test | A |
| Permission matrix test: every endpoint as admin, rider, receiver, anonymous, compared to `api.md` | B |
| No response leaks `password_hash`, other riders' data, or an OTP outside the allowed case | A |
| Logs contain no tokens, OTPs or passwords | B |
| CORS, JWT expiry, rate limits on login and tracking | B |
| Loading, error and empty states on every page | Both |
| Real phone test of rider and receiver pages | Both |
| Run simulator with 3 riders for 10 minutes: watch errors, memory, WebSocket drops | Both |
| Stretch: delete locations older than 30 days in batches | A |

### Day 4 to 5: M13 Deploy and demo

1. Deploy backend and database on Render, Railway or Fly.io with https (A). Run migration and seed (A).
2. Deploy frontend, set CORS and environment variables (B). Test GPS, WebSockets and tracking link on a real phone (B).
3. README: overview, flow diagram, rules, setup, screenshots or GIF. Add the **privacy note**: what is tracked (rider position), when (only during an active run), for how long (30 days).
4. Record the 2-minute demo using the script in the task file.
5. Resume bullet with real numbers (simulated riders, number of tests).

**Week 3 merge checkpoint:** all items in the plan's "Definition of done" are ticked.

---

## 7. Key code patterns (give these to the AI agent)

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
- OTP appears in a response only for the receiver of an `out_for_delivery` parcel (and never in rider or admin parcel lists, unless the admin override stretch is built).
- Rider endpoints always filter by `rider_id = current_user.id`.

**Pattern 3: error codes (agree in `api.md`).**
`ILLEGAL_STATUS_MOVE` 409, `NO_ACTIVE_RUN` 409, `RUN_ALREADY_ACTIVE` 409, `RUN_HAS_OPEN_PARCELS` 409, `WRONG_OTP` 400, `OTP_LOCKED` 423 or 409 (pick one and keep it), `INVALID_LINK` 404, `FORBIDDEN` 403, `UNAUTHENTICATED` 401, `RATE_LIMITED` 429.

---

## 8. Hand-offs (who waits for whom)

| Date | From | To | Item | Until then |
|---|---|---|---|---|
| W1 D2 | Dev A | Dev B | Login and `require_rider` | Fake current user in tests |
| W1 D3 | Dev A | Dev B | `apply_transition()` | Dev B stub (single UPDATE) |
| W1 D3 | Dev B | Dev A | Simulator (M7.1 to M7.5) | A few manual `POST /location` calls |
| W1 D5 | Dev B | Dev A | Run and location tables, endpoints | Seed data |
| W2 D2 | Dev A | Dev B | `geo.py`, `routing.py` | Straight-line function |

If an API shape changes: update `api.md` in the same pull request and message the other developer.

---

## 9. Time plan at a glance

| Week | Dev A | Dev B |
|---|---|---|
| Days 1-2 | Setup (repo, FastAPI, DB, models, migration) | Setup (frontend, map, tests, seed) |
| W1 | M1, M2, M3, M4 (about 31 h) | M7, M5, M6 (about 25 h) |
| W2 | M8 (18 h) | M9 (14 h) |
| W3 | M11 (8 h), M12, M13 | M10 (12 h), M12, M13 |

Note: Dev B has about 6 spare hours in Week 1 and 4 in Week 2. Use them to help Dev A with frontend pages (M3.10, M3.11) or to finish the simulator extras and `phone-notes.md`.

---

## 10. If you fall behind (cut in this order)

1. Stretch tasks (OTP override, maps-app button, location cleanup, `--drop-signal`)
2. Failure reason list (keep one generic reason)
3. Dashboard counts strip
4. Timeline polish (keep a plain list)
5. ETA (show distance only)
6. Stale marker styling (keep the text label)

**Never cut:** live admin map, receiver tracking link, "location only during a run", OTP delivery, and tests for rules R4 (status machine), R9 (location only during run), R12 (receiver sees own parcel only) and R14 (OTP).

---

## 11. Daily and per-task routine

1. 10-minute check-in: finished, doing, blocked.
2. Per task: read task and rules, write tests first, build backend then frontend, run lint, format and tests, open a pull request into `dev`, reviewer approves within one working day.
3. Branch names: `feat/m3-parcel-create`, `test/m2-status-machine`. Task IDs in commits and pull requests.
4. Merge `dev` into `main` only at the weekly checkpoint when "Done when" passes.

**Agent prompt (copy for every task):**

```
Follow AGENT_RULES_CourierTrack_Lite.md and schema.dbml.

Task: M<number>.<step> - <title>
Rules touched: R<numbers>

1. Read the task and rules.
2. Show a short plan: files, functions, tests.
3. Write tests first.
4. Implement the smallest change that passes them.
5. Run lint, format and tests, fix failures.
6. Tell me what changed, how to run it, what is left.

Status changes only through apply_transition (one UPDATE per move).
Do not add features, libraries, tables or endpoints that are not in the task.
Ask before changing anything on the "Ask before doing" list.
```
