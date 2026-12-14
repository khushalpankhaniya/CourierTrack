# CourierTrack Lite: Project Overview and Role Guide

This file explains **what the project is** and **how each role works in it**. It matches `schema.dbml`, `schema_constraints.sql` and the task file. Words are kept simple on purpose.

**Naming decision (used everywhere):** the delivery round is called a **run** (not "trip"). The database table is `runs`, the buttons are **Start Run** and **End Run**.

---

## 1. What the project is

**One line:** a rider moves on a map, and the receiver watches the parcel arrive.

A courier agency today answers "Where is my parcel?" by calling the rider. CourierTrack Lite replaces that phone call with live tracking:

- The **admin** adds parcels, gives them to riders, and sees all riders on one live map.
- The **rider** starts a run on their phone. The phone then shares its location.
- The **receiver** opens a private link and watches the rider come closer.
- At the door, the receiver tells the rider a **4-digit OTP**. The rider types it in. That is the proof of delivery.

**Core privacy rule:** a rider's location is saved **only while a run is active**.

---

## 2. Roles at a glance

There are **3 roles**. Only 2 exist in the database.

| Role | In DB (`user_role`)? | Login | Main job | Sees |
|---|---|---|---|---|
| **Admin** | Yes | Phone + password | Runs the office: parcels, riders, assignment, live map, failures | Everything |
| **Rider** | Yes | Phone + password | Runs the delivery round: start, deliver or fail, end | Only own parcels |
| **Receiver** | No (no account) | None. Private link only | Watches own parcel, gives OTP at the door | Only own parcel |

A fourth caller type, **Anonymous** (not logged in, no link), exists only for permission tests. It can call only `POST /login` and `GET /health`. It is not a role. There is **no** counter-staff role in this version.

---

## 3. Role 1: Admin

**Who:** agency owner or dispatcher, on a desktop browser.

### What the admin does

| Step | Action | How it works (technical) |
|---|---|---|
| 1 | Log in | `POST /login` returns a JWT. All later calls carry it. |
| 2 | Add riders | Riders page: name, phone, password. `POST /riders`. Phone must be unique. Admin can set a rider inactive, who then cannot log in. |
| 3 | Create a parcel | Form with sender, receiver, address, weight, and a **map pin** for the destination. The price shows live while typing. `POST /parcels` saves it with status `created`, a tracking ID (`CT-000041`), a saved price, and a secret tracking token. |
| 4 | Share the tracking link | Parcel detail page shows the link built from the secret token, with a **Copy** button. Admin sends it by WhatsApp or SMS by hand. |
| 5 | Assign to a rider | Drop-down on the parcel. `POST /parcels/{id}/assign`. Status becomes `assigned`. Reassigning to another rider is allowed until the run starts. |
| 6 | Watch the live map | Page loads `GET /live/riders`, then stays connected by WebSocket. Each rider is a marker with name, "last updated N seconds ago", and a grey **signal lost** marker if no update for 60 seconds. |
| 7 | Handle failed parcels | Reads the failure reason, then chooses **Retry** (assign again) or **Mark as returned** (`POST /parcels/{id}/return`). |
| 8 | Read history | Event timeline on the parcel detail page (`GET /parcels/{id}/events`). |
| 9 | Dashboard strip | Counts for created, out for delivery, delivered, failed today (`GET /parcels/summary`). |

Optional: cancel a parcel before it goes out (`POST /parcels/{id}/cancel`), admin OTP override for a locked parcel (stretch).

### What the admin cannot do
- Cannot change a parcel status by hand. Only valid moves through the status machine are allowed.
- Cannot edit or delete history events.

---

## 4. Role 2: Rider

**Who:** delivery person, on a phone (360 px wide screen, https required for GPS).

### What the rider does

| Step | Action | How it works (technical) |
|---|---|---|
| 1 | Log in | Same `POST /login`. Rider lands on the rider area only. |
| 2 | See today's parcels | `GET /my/parcels`: only own parcels in `assigned` or `out_for_delivery`, in `stop_order`. Empty state: "No parcels assigned yet". |
| 3 | Read the privacy notice | "Your location is shared only while a run is active." Shown before Start Run. |
| 4 | **Start Run** | `POST /runs/start`. One database transaction: create the run, set `run_id` on every assigned parcel, move each to `out_for_delivery`, generate a 4-digit OTP per parcel, reset `otp_attempts` to 0. Fails if no parcels, or if a run is already active (HTTP 409). |
| 5 | Share location | Browser asks permission. Every 3 to 5 seconds the app calls `POST /location`. Server accepts only if the rider has an active run and at most 1 point per 2 seconds. |
| 6 | Deliver | At the door the receiver says the OTP. Rider types it, taps **Deliver**. `POST /parcels/{id}/deliver`. Correct: `delivered`, OTP cleared. Wrong: error `WRONG_OTP` and `otp_attempts` +1. After 3 wrong tries: `OTP_LOCKED`, admin must step in. |
| 7 | Or Fail | Rider taps **Fail**, picks a reason (`not_available`, `wrong_address`, `refused`, `phone_unreachable`, `other` with a note). `POST /parcels/{id}/fail`. Status `failed`, reason saved, OTP cleared. |
| 8 | **End Run** | Enabled only when every parcel of the run is `delivered` or `failed`. `POST /runs/end` sets `ended_at`, `is_active = false`. Phone stops sending. Server rejects any later location (409 `NO_ACTIVE_RUN`). |

### What the rider cannot do
- Cannot open admin pages or admin endpoints (403).
- Cannot see or deliver another rider's parcel.
- Cannot have two active runs (blocked by a database unique index).
- Cannot send location outside a run.

---

## 5. Role 3: Receiver

**Who:** the person getting the parcel. **No account, no password.** Access is only the private link `/track/{tracking_token}`. The token is a long random secret. The tracking ID is **not** accepted as a token.

### What the receiver sees, by parcel status

| Parcel status | Receiver page shows |
|---|---|
| `created`, `assigned` | Status only. No rider position. No OTP. |
| `out_for_delivery` | Map with rider and destination, ETA, stops ahead, "Arriving" notice at 200 m or less, and the **OTP** ("Give this code to the rider at the door"). |
| `delivered` | "Delivered" with the time. Rider no longer shown. |
| `failed` | Friendly "Delivery could not be completed". |
| `returned`, `cancelled` | Final status only. |
| Wrong token | "This link is not valid" (HTTP 404). |

### How it works
1. `GET /track/{token}` returns data built by one function, `tracking_view.py`. This is the **only** place that decides what a receiver may see.
2. The page then opens `WS /ws/track/{token}`. On each rider position of that parcel's run, the server pushes the same data again.
3. **ETA:** OSRM road routing with a 2-second timeout. Backup: straight distance divided by 20 km/h, marked "approximate".
4. **Stops ahead:** parcels on the same run with a lower `stop_order` still `out_for_delivery`.
5. **Stale:** no new point for 60 seconds shows "signal lost" with the last known time.

### What the receiver cannot do
Cannot see any other parcel, any other rider, the admin map, or any data after the parcel is delivered or failed.

---

## 6. Permission matrix (one table for all endpoints)

Legend: Y = allowed, N = blocked (401 if not logged in, 403 if wrong role, 404 for bad link).

| Endpoint | Anonymous | Receiver (link) | Rider | Admin |
|---|---|---|---|---|
| `GET /health` | Y | Y | Y | Y |
| `POST /login` (rate limited 5/min) | Y | Y | Y | Y |
| `GET /me` | N | N | Y | Y |
| `POST /riders`, `GET /riders` | N | N | N | Y |
| `POST /parcels`, `GET /parcels`, `GET /parcels/{id}` | N | N | N | Y |
| `GET /parcels/{id}/events` | N | N | N | Y |
| `GET /parcels/summary` | N | N | N | Y |
| `POST /parcels/{id}/assign` | N | N | N | Y |
| `POST /parcels/{id}/return`, `/cancel` | N | N | N | Y |
| `GET /live/riders`, admin WebSocket | N | N | N | Y |
| `GET /my/parcels` | N | N | Y (own) | N |
| `POST /runs/start`, `GET /runs/current`, `POST /runs/end` | N | N | Y | N |
| `POST /location` | N | N | Y (active run) | N |
| `POST /parcels/{id}/deliver`, `/fail` | N | N | Y (own parcel) | N |
| `GET /track/{token}`, `WS /ws/track/{token}` (rate limited) | Y with valid token | Y (own parcel) | Y with valid token | Y with valid token |

---

## 7. One parcel's journey (all roles together)

1. **Admin** creates the parcel for Ravi. Status `created`. ID `CT-000041`, price Rs 125 (2.5 kg).
2. **Admin** assigns it to rider Imran. Status `assigned`. Admin copies Ravi's link.
3. **Receiver** opens the link: "Assigned". No map, no OTP.
4. **Rider** taps Start Run. Status `out_for_delivery`. OTP created. Location sharing starts.
5. **Admin** sees Imran moving on the live map.
6. **Receiver** sees Imran approaching, ETA, stops ahead, and the OTP. At 200 m: "Arriving".
7. **Receiver** tells Imran the OTP. **Rider** types it. Status `delivered`.
8. **Rider** taps End Run once all parcels are done. Location sharing stops.
9. If Ravi was away: **Rider** taps Fail with reason. **Admin** retries (back to `assigned`) or returns it.

---

## 8. Status machine (the only allowed moves)

```
created --> assigned --> out_for_delivery --> delivered
   |           |  ^              |
   |           |  | (reassign)   +--> failed --> assigned (retry)
   v           v  |                        |
cancelled   cancelled                      +--> returned
```

| From | To | Done by |
|---|---|---|
| created | assigned | Admin |
| created | cancelled | Admin |
| assigned | assigned (different rider) | Admin (reassign, event records the new rider) |
| assigned | out_for_delivery | Rider (Start Run) |
| assigned | cancelled | Admin |
| out_for_delivery | delivered | Rider (correct OTP) |
| out_for_delivery | failed | Rider (with reason) |
| failed | assigned | Admin (retry) |
| failed | returned | Admin |

Every other pair is rejected with 409 `ILLEGAL_STATUS_MOVE`. `delivered`, `returned` and `cancelled` are final.

**Data reset rules (so no stale data stays):**
- Start Run: `otp_code` set, `otp_attempts = 0`.
- Retry (`failed` to `assigned`): clear `run_id`, `otp_code`, `failure_reason`, `failure_note`; set `otp_attempts = 0`; recompute `stop_order`.
- Deliver or Fail: `otp_code` cleared.

---

## 9. Business rules in short

| Topic | Rule |
|---|---|
| Price | `Rs 50 + Rs 30 x kg`, saved in `price_paise` at creation. Weight above 0 and up to 50 kg. |
| Tracking ID | `CT-` + 6 digits from a database sequence. Never reused. Public, not secret. |
| Tracking token | `secrets.token_urlsafe(32)`. Secret, unique. |
| OTP | 4 digits, 3 wrong tries then locked. |
| Arriving | 200 m or less (a named setting, test with 190 m and 210 m). |
| Stale | No point for 60 seconds. |
| Location rate limit | 1 point per 2 seconds per rider. |
| Location cleanup | Points older than 30 days deleted in batches (stretch). |
| Phone format | Stored as 10 digits starting 6 to 9. API removes `+91` and spaces before saving. |

---

## 10. Fixes to apply in the other documents

These are the mismatches I found. Apply them so all files agree.

| File | Fix |
|---|---|
| Features file | Replace "trip" with "run" everywhere. |
| Features file | Redraw the status diagram: `failed` goes to `assigned` or `returned`, not under `out_for_delivery`. |
| Features file, Feature 14 | Delete "only the riders of their own agency" (multi-agency is out of scope). |
| Features file | Arriving distance stays 200 m. |
| Tasks M8.1 | Test 190 m (arriving) and 210 m (not arriving) instead of 150 and 250. |
| Tasks M10.2 | Delete "save the COD-free price as is" (COD is out of scope). |
| Tasks M11.3 | Retry must also reset `otp_attempts`, `failure_reason`, `failure_note`, and recompute `stop_order`. |
| Tasks M6.3 | Decision made: latest position is stored in `runs.last_lat`, `last_lng`, `last_seen_at`. |
| Tasks M11.8 | "Today" counts use `parcel_events.created_at`, not `parcels.updated_at`. |
| Tasks, section 2.2 | "Task board in Section 12" should say Section 7. |
| Tasks M0.5 | "5 tables" is correct: users, parcels, parcel_events, runs, locations. |
