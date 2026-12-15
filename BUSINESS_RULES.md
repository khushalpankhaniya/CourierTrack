
# CourierTrack Lite — Business Rules

**Document:** Business Rules  
**Project:** CourierTrack Lite  
**Purpose:** Define the business behavior, account authentication, delivery workflow, privacy, permissions, and data integrity rules.

> **Terminology:** Use **run** everywhere, not trip. The database table is `runs`. Rider actions are `Start Run` and `End Run`.
>
> **Roles:** Admin and Rider are database roles. Receiver has no account and accesses a parcel through a private tracking link.
>
> **Authentication:** Email + 6-digit login code. There are no passwords and no public sign-up.

---

## 1. Account, Login, and Authorization Rules

| ID | Business Rule |
|---|---|
| **R1 — Roles and Login** | Admin and Rider are the only account roles. Both use the same login page and authenticate using email and a 6-digit one-time login code. There is no public sign-up and no password-based login. Receiver is not an account role; a receiver accesses their parcel through its private tracking link. |
| **R22 — Account Creation and Invitation** | There is no public sign-up. The first Admin is created using the server-side `create_admin` command. An Admin invites other users and chooses their role. The invited person cannot choose or change their own role. Invite links are one-time-use and expire after 3 days. |
| **R23 — Login Code Behavior** | A login code contains 6 digits, is valid for 10 minutes, allows up to 5 incorrect attempts, and can be resent after a 60-second cooldown. Store only a protected HMAC digest of the code, never the plain code. The response to a code request must be the same for known and unknown emails to avoid account enumeration. |
| **R24 — Invite Link Behavior** | An invite link can be accepted once and expires after 3 days. Resending an invitation invalidates the previous link. Used, expired, cancelled, or replaced links must not be accepted. Store the invite token in protected/scrambled form. |
| **R25 — Active Account Enforcement** | Account status is one of `invited`, `active`, or `deactivated`. The backend checks that the account is `active` on every authenticated request. Deactivating a user blocks them on their next request and revokes their sessions. Accounts are not deleted because historical records refer to them. |
| **R26 — Account Deactivation Safeguards** | The last active Admin cannot be deactivated or demoted. A Rider who has an active run cannot be deactivated until that run is resolved. |
| **R27 — Session and Origin Security** | Use secure `HttpOnly` cookies: access session lifetime is 15 minutes and refresh session lifetime is 7 days. Rotate the refresh secret on every refresh. Reuse of a previously revoked refresh secret cancels the related session chain. Every non-GET request must come from the app's configured origin. |
| **R28 — Account Audit Log** | Account actions must be recorded in an append-only audit log, including invite, resend/cancel/accept invite, login, logout, deactivate/reactivate, and role or email changes. Audit entries cannot be edited or deleted. |

---

## 2. Parcel, Tracking, and Pricing Rules

| ID | Business Rule |
|---|---|
| **R2 — Tracking ID** | Each parcel receives a unique tracking ID in the format `CT-` followed by 6 digits. IDs are generated from a database sequence and are never reused. The tracking ID is public/reference information, not a secret. |
| **R3 — Parcel Price and Money Format** | Parcel price is calculated as **Rs 50 + Rs 30 × weight in kg**. Save the price as an integer amount in paise (`price_paise`), not a floating-point value. Weight must be greater than 0 kg and at most 50 kg. Use decimal arithmetic and round half up to an integer paise. |
| **R13 — Private Tracking Token** | Each parcel has a unique, random, secret tracking token generated using a cryptographically secure random source, such as `secrets.token_urlsafe(32)`. The public tracking ID must not be accepted in place of the token. |
| **R12 — Receiver Data Isolation** | A receiver tracking link may expose only the data for its own parcel. Before `out_for_delivery`, show status only—no rider position and no delivery OTP. While `out_for_delivery`, show the permitted live tracking information and that parcel's delivery OTP. For `delivered`, `failed`, `returned`, and `cancelled`, show only the final status/result. Never reveal another parcel's or rider's data. |

---

## 3. Parcel Status and History Rules

| ID | Business Rule |
|---|---|
| **R4 — Status Transition Rules** | Only these transitions are allowed: `created → assigned`; `created → cancelled`; `assigned → assigned` (reassignment); `assigned → out_for_delivery`; `assigned → cancelled`; `out_for_delivery → delivered`; `out_for_delivery → failed`; `failed → assigned` (retry); `failed → returned`. All other transitions are rejected. `delivered`, `returned`, and `cancelled` are final states. Reassignment while status is `assigned` is allowed. |
| **R5 — Parcel Event History** | Every successful parcel status change must create one history/event entry in the same transaction. The event records the previous and new status, actor/user, timestamp, reason/note where applicable, and the rider assigned to that change. Rejected transitions must not change the parcel or create an event. History is immutable. |
| **R6 — Parcel Assignment** | Only an Admin can assign or reassign a parcel. A parcel can be assigned to a Rider whose account status is `active`. Use the term **run**, not trip. Assignment sets the rider and stop order. Reassignment is allowed while the parcel is `assigned`; it is not allowed once the run has started (`out_for_delivery`). |
| **R15 — Delivery Failure Reasons** | A Rider can mark an `out_for_delivery` parcel as failed only with a valid reason: `not_available`, `wrong_address`, `refused`, `phone_unreachable`, or `other`. If reason is `other`, a note is required. Save the reason/note in the parcel event/history. |
| **R20 — Stored Monetary Values** | Monetary amounts are stored as integer paise. Do not store money using floating-point types. API/UI may display rupees, but persisted and calculated price values follow the integer-paise rule. |

### Allowed Status Transitions

| From | To | Actor |
|---|---|---|
| `created` | `assigned` | Admin |
| `created` | `cancelled` | Admin |
| `assigned` | `assigned` (reassign) | Admin |
| `assigned` | `out_for_delivery` | Rider — Start Run |
| `assigned` | `cancelled` | Admin |
| `out_for_delivery` | `delivered` | Rider — valid delivery OTP |
| `out_for_delivery` | `failed` | Rider — valid failure reason |
| `failed` | `assigned` (retry) | Admin |
| `failed` | `returned` | Admin |

Only `apply_transition()` may change `parcels.status`.

Status transitions and associated side-field changes must be made atomically.

---

## 4. Runs, Location, and Live Tracking Rules

| ID | Business Rule |
|---|---|
| **R7 — One Active Run per Rider** | A Rider may have at most one active run at a time. The database must enforce this constraint, not just the frontend. Use the term **run**. |
| **R8 — Start and End Run** | A Rider starts a run only when they have assigned parcels. Starting a run creates the run record and moves its assigned parcels to `out_for_delivery`, assigning a `run_id` and a distinct 4-digit delivery OTP to each parcel. A run can end only after all its parcels are `delivered` or `failed`. Ending a run marks it inactive and stops location sharing. |
| **R9 — Location Privacy** | Rider location may be accepted and saved **only while that Rider has an active run**. Requests before Start Run or after End Run must be rejected. This is a core privacy rule. |
| **R10 — Location Update Rate Limit** | Accept no more than one location point per Rider every 2 seconds. Validate latitude and longitude. Location updates must not block parcel status operations. |
| **R11 — Stale Rider Signal** | A Rider is considered stale when no location update has been received for more than 60 seconds. Staleness is calculated using `runs.last_seen_at`. A new location update clears the stale state. The map should show the last known position with a “signal lost” indicator. |
| **R18 — Arriving Distance** | A receiver-facing “Arriving” notice is shown when the Rider is 200 meters or less from the parcel destination and destination coordinates are available. Address-only parcels without coordinates cannot calculate this notice until coordinates are supplied. Use the named setting `ARRIVING_M = 200`. Tests must cover 190 m (arriving) and 210 m (not arriving). |
| **R19 — Location Retention** | Location points older than 30 days may be deleted in batches as a cleanup task (stretch requirement). |
| **R21 — Rate Limiting and Cleanup** | Apply configured rate limits to sensitive/request-heavy flows, including login-code request and verification, invite acceptance, public tracking, and location updates. Cleanup of old location points is performed in batches. Do not expose or log secrets during these processes. |

### Latest Rider Position

The latest location for an active run is stored on the `runs` row:

- `runs.last_lat`
- `runs.last_lng`
- `runs.last_seen_at`

Historical location points are stored separately.

The receiver and Admin live views must respect the role and data-access rules above.

---

## 5. Delivery OTP Rules

| ID | Business Rule |
|---|---|
| **R14 — Delivery Proof OTP** | Delivery requires a separate **4-digit delivery OTP** generated for the parcel when a run starts. The Receiver provides it to the Rider at the door; the Rider enters it to complete delivery. Allow 3 wrong attempts, then lock delivery (`OTP_LOCKED`) for Admin intervention. A successful delivery clears the OTP. A failed delivery also clears the OTP. The delivery OTP is not the 6-digit email login code. |

---

## 6. Phone and Email Normalization

- Phone numbers are stored as 10 digits.
- The API removes `+91` and spaces before normalization.
- A valid stored Indian phone number starts with digits 6–9.
- Phone is a contact number only; it is not a login identity.
- Email is required, unique, and stored lowercase.
- Email is the login identity.

---

## 7. Role Permissions Summary

| Capability | Anonymous | Receiver (private link) | Rider | Admin |
|---|---:|---:|---:|---:|
| Health endpoint | Yes | Yes | Yes | Yes |
| Request/verify login code | Yes | Yes | Yes | Yes |
| Accept valid invite | Yes | Yes | Yes | Yes |
| Refresh/logout/current profile | No / cookie required | No | Yes | Yes |
| Invite/manage team and roles | No | No | No | Yes |
| View audit log | No | No | No | Yes |
| Create/list/view parcels and parcel events | No | No | No | Yes |
| Assign, retry, return, cancel parcels | No | No | No | Yes |
| Admin live map and Admin WebSocket | No | No | No | Yes |
| View own assigned parcels | No | No | Yes (own only) | No |
| Start/current/end run | No | No | Yes | No |
| Submit location | No | No | Yes (active run only) | No |
| Deliver/fail parcel | No | No | Yes (own parcel only) | No |
| Public parcel tracking | Valid token only | Own parcel only | Valid token only | Valid token only |

---

## 8. Data Reset and Consistency Rules

- **Start Run:** set `run_id`, generate `otp_code`, and set `otp_attempts = 0`.
- **Retry (`failed → assigned`):** clear `run_id`, `otp_code`, `failure_reason`, and `failure_note`; reset `otp_attempts = 0`; recompute `stop_order`.
- **Deliver or Fail:** clear `otp_code`.
- A status transition, its side-field updates, and its parcel event must be committed in one transaction.
- A failed/rejected transition must not partially update parcel data or create history.
- Rider APIs always scope parcels by `rider_id = current_user.id`.
- Receiver payloads are built only by the receiver tracking-view logic.
- Never log login codes, delivery OTPs, invite tokens, refresh secrets, access cookies, or their hashes.

---

## 9. Implementation Notes

- Authentication and role checks are enforced by the backend; frontend route guards are not sufficient on their own.
- Admin and Rider share one login page.
- After authentication, the saved backend role determines the destination: Admin Dashboard or Rider area.
- Receiver tracking is public-link based and does not use login.
- Keep rule IDs stable when referring to them in tests, tasks, pull requests, or agent prompts.
- Business rules should be reflected in automated tests and API permission checks.
