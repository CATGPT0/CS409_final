# OpenRoom — Design Specification

> Team WillSuccess · CS 409 Final Project
> Status: v1.0 (2026-12-07). This is the source of truth for data model, API contracts and UX rules.
> If the implementation must diverge, update this file in the same commit.

---

## 1. Problem and goals

At UIUC, group study rooms are hard to book at peak times, yet many reserved rooms sit empty because students do not show up. Grainger Engineering Library has 11 reservable group rooms (7 × 4-person, 4 × 8-person) under these rules: up to 14 days in advance, 2 hours per day, 2 reservations per week, and cancellation after 10 minutes of no-show. LibCal enforces none of this visibly: a room looks "booked" online even when it is empty.

**OpenRoom's core loop: book → confirm → check in → (or) release.** Every booked hour is either used or passed on to someone who is waiting.

| User | Need | OpenRoom feature |
|---|---|---|
| Student (primary) | Find a free room quickly | Filterable room list with live per-hour status |
| Student | Cancel without digging for an email | One-click release in *My Bookings* and in the reminder |
| Student group | Everyone sees the booking, anyone can check in | Invite members by NetID |
| Waiting student | Get a room the moment it frees up | Waitlist with a 5-minute claim offer |
| Library staff (secondary) | Know whether rooms are actually used | Staff dashboard: utilization and no-show rates |

Since we cannot integrate with LibCal, OpenRoom manages its own room inventory, seeded with Grainger's room counts, capacities and rules.

### 1.1 Scope

**In scope:** Illinois-email sign-up with a real verification email, room search and filtering, booking with library rules, group invites, 30-minute reminders with confirm/cancel, QR/code check-in, automatic no-show release, waitlist with timed offers, booking history, no-show holds, staff dashboard, in-app and email notifications, responsive UI.

**Out of scope:** LibCal integration, password reset, push notifications, multiple buildings (the data model supports them; only Grainger is seeded), native mobile app.

---

## 2. Architecture

```
 Browser (React SPA)
   │  same origin: https://openroom-3iq9.onrender.com
   ▼
 Express server (Node 20)
   ├─ /api/*            REST API (JSON)
   ├─ /*                serves client/dist (SPA fallback to index.html)
   ├─ sweep job         node-cron every minute + on-request trigger
   └─ mailer            console | smtp (Nodemailer) | brevo (HTTPS API)
   ▼
 MongoDB Atlas (M0, replica set → transactions available)
```

| Layer | Choice | Why |
|---|---|---|
| Frontend | React 18 + Vite + React Router 7 | Team familiarity, fast dev server, simple static build |
| Styling | Plain CSS with variables, ported from `prototype.html` | The prototype has already been through heuristic evaluation, so we keep its look |
| Backend | Node.js + Express | Required JS backend; small surface |
| Database | MongoDB Atlas + Mongoose | Document model fits bookings with embedded member lists; partial unique indexes prevent double booking; aggregation pipeline handles staff stats |
| Auth | bcrypt + JWT in httpOnly cookie | No token in JS-readable storage; same-origin deploy avoids third-party cookie problems |
| Validation | zod | One schema per request body; consistent 400/422 errors |
| Time | luxon, zone `America/Chicago` | Rules are defined in library local time |
| Email | Nodemailer (dev/SMTP) and Brevo HTTP API (prod) | Free hosting tiers often block outbound SMTP ports; an HTTPS API avoids that |
| QR | `qrcode` npm package | Staff page renders printable QR per room |
| Deploy | One Render web service + Atlas | Single origin means no CORS and first-party cookies; one URL to submit |

**Why one service instead of Vercel + Render:** splitting origins makes the auth cookie third-party (`SameSite=None`), which Safari and Chrome increasingly block. Serving the built SPA from Express removes that problem. In development, Vite proxies `/api` to `localhost:4000`, so the code doesn't change between environments.

---

## 3. Data model (MongoDB)

All timestamps are stored as UTC `Date`. `date` strings (`YYYY-MM-DD`) and `hour` integers are in **America/Chicago** local time. A slot with `hour: 14` means 14:00–15:00 local.

### 3.1 `users`

```js
{
  _id: ObjectId,
  email: String,            // unique, lowercase, must end with @illinois.edu
  netid: String,            // unique, derived from email local part
  name: String,
  passwordHash: String,     // bcrypt, cost 10
  role: 'student' | 'staff',// staff assigned via STAFF_EMAILS env or seed
  emailVerified: Boolean,
  verifyTokenHash: String,  // sha256 of the emailed token; null once verified
  verifyTokenExpires: Date, // 24 h
  noShowCount: Number,      // rolling count, see §4
  bookingHoldUntil: Date,   // null or date until which peak-hour booking is blocked
  isDemo: Boolean,          // seeded account: never sent real email (see §9)
  createdAt, updatedAt
}
```
Indexes: `{ email: 1 }` unique, `{ netid: 1 }` unique.

### 3.2 `rooms`

```js
{
  _id: ObjectId,
  name: 'Room 201',
  building: 'Grainger Engineering Library',
  floor: 2,
  capacity: 4 | 8,
  features: ['Whiteboard', 'Display', 'Power outlets'],
  checkinCode: 'K7Q2XM',    // 6 chars, printed under the QR, rotatable by staff
  openHour: 8, closeHour: 22, // bookable hours: 8..21
  active: true
}
```
Seed: 11 rooms (7 × capacity 4, 4 × capacity 8). Room numbers in the seed are placeholders and should be checked against LibCal before the demo.

### 3.3 `bookings`

```js
{
  _id: ObjectId,
  room: ObjectId,
  owner: ObjectId,
  members: [ObjectId],        // registered users invited by NetID
  invitedNetids: [String],    // all invited NetIDs (registered or not)
  date: '2026-12-08',
  hours: [14, 15],            // 1 or 2 consecutive hours
  startAt: Date, endAt: Date,
  checkinDeadline: Date,      // startAt + 10 min (claims: max(startAt, claimedAt) + 10 min)
  status: 'reserved' | 'confirmed' | 'checked_in' | 'completed' | 'cancelled' | 'no_show',
  active: Boolean,            // true iff status ∈ {reserved, confirmed, checked_in}
  source: 'direct' | 'waitlist',
  reminderSentAt: Date,
  confirmedAt: Date,
  checkedInAt: Date, checkedInBy: ObjectId,
  endedAt: Date,              // set on completed / cancelled / no_show
  releasedEarly: Boolean,
  createdAt, updatedAt
}
```

**Double-booking guard (the key index):**

```js
bookingSchema.index(
  { room: 1, date: 1, hours: 1 },
  { unique: true, partialFilterExpression: { active: true } }
);
```

`hours` is an array, so this is a *multikey* unique index: no two **active** bookings can share any `(room, date, hour)` key. A second insert for an overlapping hour fails with `E11000` and the API returns `409 SLOT_TAKEN`. Setting `active: false` on cancel or no-show removes the keys from the index, which frees the slot at once. This holds under concurrent requests and needs no application-level locking.

Other indexes: `{ owner: 1, startAt: -1 }`, `{ members: 1, startAt: -1 }`, `{ status: 1, checkinDeadline: 1 }`, `{ status: 1, startAt: 1 }` (sweep).

### 3.4 `waitlistentries`

```js
{
  _id: ObjectId,
  user: ObjectId,
  room: ObjectId,
  date: '2026-12-08',
  hour: 14,
  startAt: Date, endAt: Date, // the slot's bounds, for sweep queries
  status: 'waiting' | 'offered' | 'claimed' | 'expired' | 'left',
  open: Boolean,             // true iff status ∈ {waiting, offered}
  offeredAt: Date,
  offerExpiresAt: Date,      // offeredAt + 5 min
  createdAt                   // queue order (FIFO)
}
```
Indexes: `{ room: 1, date: 1, hour: 1, status: 1, createdAt: 1 }`, plus a partial unique index on `{ user: 1, room: 1, date: 1, hour: 1 }` where `status ∈ waiting|offered`. That is expressed as a boolean `open: true` field, because `$in` in partial filters needs MongoDB ≥ 6.0 and a boolean is simpler. A second partial unique index on `{ room: 1, date: 1, hour: 1 }` where `status: 'offered'` guarantees at most one open offer per slot, even when two sweeps run at once.

`createdAt` / `updatedAt` on bookings, waitlist entries and notifications come from `clock.now()`, so they agree with the demo clock.

### 3.5 `notifications`

```js
{
  _id, user: ObjectId,
  type: 'verify' | 'booking_created' | 'invited' | 'reminder' | 'offer' | 'offer_expired'
        | 'released_no_show' | 'cancelled' | 'hold',
  title: String, body: String,
  link: String,              // in-app path, e.g. '/bookings' or '/waitlist'
  booking: ObjectId?, waitlistEntry: ObjectId?,
  read: Boolean,
  emailed: Boolean,
  createdAt
}
```
Index: `{ user: 1, createdAt: -1 }`. TTL index on `createdAt` of 30 days.

### 3.6 `settings` (single document)

`{ _id: 'global', demoClockOffsetMs: 0 }`. Used only when `DEMO_MODE=true` (see §9).

---

## 4. Booking rules

All rules live in `server/src/services/bookingRules.js`, with constants in `server/src/config/rules.js`:

```js
export const RULES = {
  ADVANCE_DAYS: 14,
  MAX_HOURS_PER_DAY: 2,
  MAX_BOOKINGS_PER_WEEK: 2,      // week = Mon 00:00 – Sun 24:00, Chicago
  CHECKIN_OPENS_MIN_BEFORE: 5,
  CHECKIN_GRACE_MIN: 10,
  WALK_IN_MIN_REMAINING_MIN: 20, // the hour in progress is bookable while ≥ 20 min remain
  REMINDER_MIN_BEFORE: 30,
  OFFER_WINDOW_MIN: 5,
  OFFER_MIN_REMAINING_MIN: 20,   // don't offer a slot with < 20 min left
  NO_SHOW_HOLD_THRESHOLD: 3,     // no-shows in the last 30 days
  NO_SHOW_HOLD_DAYS: 7,
  PEAK_HOURS: [14, 15, 16, 17, 18, 19, 20, 21],
};
```

On `POST /api/bookings` (and on waitlist claim), the checks run in this order, and the first failure is returned:

| # | Check | Error code |
|---|---|---|
| 1 | User email verified | `403 EMAIL_NOT_VERIFIED` |
| 2 | `hours` has 1–2 consecutive integers within room open hours | `422 RULE_INVALID_HOURS` |
| 3 | Date ≤ today + 14 days, and the first slot starts in the future **or** is the hour in progress with ≥ `WALK_IN_MIN_REMAINING_MIN` (20) left (claims only need the hour not to have ended) | `422 RULE_WINDOW` |
| 4 | Hold: if `bookingHoldUntil > now` and any hour ∈ `PEAK_HOURS` | `403 BOOKING_HOLD` |
| 5 | Daily: user's active + completed hours on that `date` (as owner) + new ≤ 2 | `422 RULE_DAILY_LIMIT` |
| 6 | Weekly: user's non-cancelled bookings (as owner) in that ISO week < 2 | `422 RULE_WEEKLY_LIMIT` |
| 7 | User (as owner **or member**) doesn't already hold an active booking overlapping the same hour, in any room | `409 RULE_OVERLAP` |
| 7b | Not a claim: no hour is held by another student's open waitlist offer | `409 SLOT_HELD` |
| 8 | Insert; duplicate key → slot taken | `409 SLOT_TAKEN` |

No-shows count toward the weekly limit, so skipping a booking costs a reservation. Invited members are not charged against their own limits.

A booking made after its start (walk-in or waitlist claim) gets `checkinDeadline = max(startAt, createdAt) + 10 min`, so it is never a no-show on arrival. Invites: at most `capacity − 1` NetIDs (`422 RULE_TOO_MANY_INVITES`). Only verified accounts become `members` immediately; the other NetIDs stay in `invitedNetids` and are added to upcoming bookings when that person verifies their email.

**No-show hold:** when a booking becomes `no_show`, the owner's `noShowCount` is recomputed as their no-shows in the last 30 days. When it reaches 3, `bookingHoldUntil = now + 7 days`, and the user receives a notification explaining the hold and when it ends.

---

## 5. State machines

### 5.1 Booking

```mermaid
stateDiagram-v2
  [*] --> reserved: POST /bookings or waitlist claim
  reserved --> confirmed: user confirms (after reminder)
  reserved --> checked_in: check-in within window
  confirmed --> checked_in: check-in within window
  reserved --> cancelled: owner releases
  confirmed --> cancelled: owner releases
  reserved --> no_show: sweep, now > checkinDeadline
  confirmed --> no_show: sweep, now > checkinDeadline
  checked_in --> completed: sweep, now > endAt
  checked_in --> completed: owner ends early (releasedEarly)
  cancelled --> [*]
  no_show --> [*]
  completed --> [*]
```

Each transition into `cancelled`, `no_show` or `completed (early)` sets `active: false` and calls `waitlistService.offerReleasedHours(booking)`.

### 5.2 Waitlist entry

```mermaid
stateDiagram-v2
  [*] --> waiting: join (slot must currently be booked)
  waiting --> offered: slot released, user is first in FIFO order
  offered --> claimed: claim within 5 min (booking created)
  offered --> waiting: claim finds the slot taken (keeps its place)
  offered --> expired: 5 min passed → offer next in line
  waiting --> left: user leaves
  offered --> left: user declines → offer next in line
  waiting --> expired: slot hour ended without release
```

Only one entry per `(room, date, hour)` can be `offered` at a time. Offers are only made if at least 20 minutes of the hour remain. While an offer is open, the slot is **held** for that student: direct bookings by others get `409 SLOT_HELD`, and the room page shows the hour as booked (`held: true`) so others can join the line.

---

## 6. Background job: `sweep`

`server/src/jobs/sweep.js` exports `runSweep(now)`. It is idempotent and runs:

1. every minute via `node-cron`, and
2. at most once every 30 s on incoming API requests (`maybeSweep` middleware). Render's free tier sleeps after inactivity, so cron alone would miss events. The first request after waking catches up.

Each step uses `findOneAndUpdate` with the *old* status in the filter, so two overlapping sweeps never process the same document twice.

| Step | Selects | Action |
|---|---|---|
| Reminders | `status: reserved`, `startAt ≤ now + 30 min`, `reminderSentAt: null`, created before `startAt` (walk-ins and claims are skipped) | Set `reminderSentAt`; in-app and email to owner and members with **Confirm** / **Release** links |
| No-show release | `status ∈ reserved/confirmed`, `checkinDeadline < now` | → `no_show`, `active: false`; update owner hold; offer hours to waitlist; notify group |
| Offer expiry | waitlist `status: offered`, `offerExpiresAt < now` | → `expired`; offer the same slot to the next `waiting` entry |
| Catch-up offers | slots with `waiting` entries, no `offered` entry, no active booking, ≥ 20 min left | Offer to the first `waiting` entry (covers a crash between release and offer) |
| Completion | `status: checked_in`, `endAt < now` | → `completed`, `active: false` |
| Stale waitlist | `status: waiting`, slot end `< now` | → `expired` |

`now` comes from `clock.now()` (see §9), never from `new Date()` directly.

---

## 7. Consistency

* **Double booking:** prevented by the partial unique multikey index (§3.3). This is the only guard we rely on; pre-checks are only there for friendlier error messages.
* **Waitlist claim:** runs in a transaction (`session.withTransaction`). It marks the entry `claimed` (only if it is still `offered` and unexpired) and inserts the booking; both happen or neither does. If the insert hits `E11000` (someone booked it in between, which the `SLOT_HELD` rule makes rare), the transaction aborts, the entry goes back to `waiting` with its place in line, and the user sees "This slot was just taken".
* **Release → offer:** the booking update and the first offer are not in one transaction. If the offer step crashes, the next sweep's "catch-up offers" step picks it up. `offerReleasedHours` is idempotent: it only offers when no entry for that slot is already `offered`.

---

## 8. Authentication and security

| Topic | Decision |
|---|---|
| Sign-up | `email` must match `/^[a-z0-9._-]+@illinois\.edu$/i`. `netid` = local part. Password ≥ 8 chars. |
| Verification | 32-byte random token, emailed as `${APP_URL}/verify-email?token=…`; only the sha256 hash is stored; expires in 24 h. Unverified users can log in and browse, but cannot book or join waitlists (banner + "Resend email" button, rate-limited to 1/min). |
| Session | JWT `{ sub, role }`, 7-day expiry, cookie `openroom_token`: `httpOnly`, `sameSite=lax`, `secure` in production. |
| Authorization | `requireAuth`, `requireVerified`, `requireRole('staff')` middleware. Booking actions check `owner` (cancel/confirm) or `owner ∪ members` (view/check-in). |
| Staff accounts | Any email listed in `STAFF_EMAILS` gets `role: 'staff'` on register/seed. |
| Hardening | `helmet`, `express-rate-limit` on `/api/auth/*` (20 req / 15 min / IP), zod validation on every body/query, generic login error ("Email or password is incorrect"), no password hash in any response. |
| Check-in proof | Check-in requires the room's `checkinCode`, which is encoded in the QR on the door. This stops remote check-in without being at the room. |

---

## 9. Email and notifications

Every user-facing event creates a `notifications` document (in-app bell, polled every 30 s) and, for the events marked ✉, an email:

| Event | Recipients | Email |
|---|---|---|
| Verify account | registering user | ✉ |
| Booking created | owner | ✉ (with .ics-style summary text) |
| Invited to booking | registered invitees; unregistered NetIDs get a sign-up invite at `netid@illinois.edu` only if `EMAIL_INVITES_TO_UNREGISTERED=true` | ✉ |
| 30-min reminder | owner + members | ✉ with Confirm / Release links (link to `/bookings?highlight=<id>`, login required) |
| Released for no-show | owner + members | ✉ |
| Waitlist offer (5 min) | offered user | ✉ + in-app |
| Booking hold applied | owner | ✉ |

`server/src/services/mailer.js` exposes `sendMail({ to, subject, html, text })`, and `EMAIL_PROVIDER` selects the transport:

* `console`: prints the email (including links) to the server log. This is the default in development, so nobody needs credentials to work locally.
* `smtp`: Nodemailer with `SMTP_HOST/PORT/USER/PASS`, e.g. Gmail with an app password. Good for local testing with real delivery.
* `brevo`: Brevo transactional API over HTTPS (`BREVO_API_KEY`, `MAIL_FROM`). Use this in production, because some free hosts block outbound SMTP ports.

**Never email seeded or unknown people.** Seeded demo accounts use made-up `@illinois.edu` addresses that could belong to real students. The mailer routes any recipient with `isDemo: true` to `console`, whatever the provider. Invitations to unregistered NetIDs are only emailed when `EMAIL_INVITES_TO_UNREGISTERED=true` (default `false`; registered invitees still get in-app and email notices).

Email failures are logged and never fail the API request or the sweep. The in-app notification always exists as a fallback. Emails to `@illinois.edu` may land in junk mail; the verify screen says "Check your junk folder".

---

## 10. Demo clock

The video needs to show "no check-in after 10 min → released → waitlist offer" without waiting 10 real minutes.

* When `DEMO_MODE=true`, `clock.now()` returns `Date.now() + settings.demoClockOffsetMs`.
* A **Demo clock** strip at the top of every page (`DemoClockBar` in the layout) gives staff "+5 min" (offer window), "+10 min" (check-in grace), "+30 min" (reminder lead) and "Reset". Each click updates the offset (memory + `settings`) and runs the sweep immediately at the new time; the toast summarizes what changed. The clock only moves forward, at most 1 day per click and 7 days in total. Reset returns to real time but does not undo releases or offers.
* While the clock is ahead, **every** user sees the strip with the shifted time (visibility of system status: nobody mistakes demo time for real time).
* `GET /api/time` → `{ demoMode, now, offsetMs }` (public). The client stores `now − device time` and uses it for "check-in opens", "5 min ago" and today's date; pages reload when the offset changes.
* With `DEMO_MODE` unset, `GET /api/time` and `POST /api/staff/demo-clock` return 404 `DEMO_MODE_OFF` and the strip is hidden.

---

## 11. REST API

Base path `/api`. JSON in and out. Auth via cookie.
Errors: `{ "error": { "code": "RULE_DAILY_LIMIT", "message": "You can book at most 2 hours per day.", "details": {} } }`.
Status codes: 400 validation, 401 not logged in, 403 forbidden/unverified/hold, 404, 409 conflict, 422 rule violation, 429 rate-limited.

### 11.1 Auth

| Method | Path | Body | Response |
|---|---|---|---|
| POST | `/auth/register` | `{ name, email, password }` | `201 { user }` + sets cookie, sends verification email; `409 EMAIL_TAKEN` |
| POST | `/auth/login` | `{ email, password }` | `200 { user }` + sets cookie; `401 INVALID_CREDENTIALS` |
| POST | `/auth/logout` | – | `204` |
| GET | `/auth/me` | – | `200 { user }` or 401 |
| POST | `/auth/verify-email` | `{ token }` | `200 { user }` + sets cookie (the link is often opened on a phone); `400` invalid/expired |
| POST | `/auth/resend-verification` | – | `204`; `429 RESEND_TOO_SOON` (`details.retryAfterSec`); `409 ALREADY_VERIFIED` |

`user` DTO: `{ id, name, email, netid, role, emailVerified, bookingHoldUntil }`.

### 11.2 Rooms

`GET /rooms?date=2026-12-08&floor=2&minCapacity=4&features=Whiteboard,Display&availableNow=true`

```json
{
  "date": "2026-12-08",
  "now": "2026-12-08T19:12:00.000Z",
  "today": "2026-12-08", "maxDate": "2026-12-22",   // library-local; the client builds its date picker from these
  "rooms": [{
    "id": "…", "name": "Room 201", "building": "Grainger Engineering Library",
    "floor": 2, "capacity": 4, "features": ["Whiteboard", "Display"],
    "availableNow": true,
    "nextAvailableHour": 13,
    "slots": [
      { "hour": 8,  "state": "past" },
      { "hour": 13, "state": "available" },
      { "hour": 14, "state": "booked", "waitlistCount": 2, "onMyWaitlist": false },
      { "hour": 15, "state": "mine" },
      { "hour": 16, "state": "released" }
    ]
  }]
}
```
`released` = available again because the original booking was cancelled, no-show, or ended early; the UI highlights these slots. A released hour with an open waitlist offer is reported as `booked` with `held: true` (and `offeredToMe` for that student). `past` = the hour has ended, or it is in progress with less than `WALK_IN_MIN_REMAINING_MIN` left. `availableNow` = the hour in progress is `available`/`released`. Implemented as a single aggregation: rooms `$lookup` active bookings for the date.

`GET /rooms/:id?date=…` returns `{ date, now, today, maxDate, room }` for one room.

### 11.3 Bookings

| Method | Path | Body / query | Notes |
|---|---|---|---|
| POST | `/bookings` | `{ roomId, date, hours: [14,15], inviteNetids: ["jdoe2"] }` | 201 `{ booking }`; rule errors per §4 |
| GET | `/bookings/mine?scope=upcoming\|history` | – | owner or member |
| GET | `/bookings/:id` | – | owner or member |
| POST | `/bookings/:id/confirm` | – | owner or member, after reminder |
| GET | `/bookings/quota?date=` | – | `{ hoursUsed, hoursLeft, maxHoursPerDay, week: {from,to}, bookingsUsed, bookingsLeft, maxBookingsPerWeek, maxDate, holdUntil, peakHours, … }` for the rules panel |
| POST | `/bookings/:id/release` | – | owner: `reserved/confirmed` → `cancelled` (until the check-in deadline); `checked_in` → `completed` (early). 403 `NOT_OWNER` / 409 `BOOKING_NOT_ACTIVE` |
| POST | `/rooms/:roomId/checkin` | `{ code }` | Finds the caller's booking for that room whose window is open (`startAt − 5 min ≤ now ≤ checkinDeadline`). The code is checked first: 403 `BAD_CODE`, then 404 `NO_BOOKING_TO_CHECK_IN` / 422 `CHECKIN_WINDOW` (message says when it opens or closed). If a group member already checked in: 200 `{ booking, alreadyCheckedIn: true }` |

`booking` DTO:
```json
{
  "id": "…", "room": { "id": "…", "name": "Room 201", "floor": 2 },
  "owner": { "netid": "yifanc28", "name": "Yifan" },
  "members": [{ "netid": "wz27", "name": "Weichen" }],
  "invitedNetids": ["wz27", "abc3"],
  "date": "2026-12-08", "hours": [14, 15],
  "startAt": "…", "endAt": "…", "checkinOpensAt": "…", "checkinDeadline": "…",
  "status": "reserved", "source": "direct",
  "reminderSentAt": null, "checkedInAt": null, "releasedEarly": false,
  "isOwner": true, "canConfirm": true, "canCheckIn": false, "canRelease": true
}
```
The server computes the `can*` flags so the UI never duplicates rule logic.

### 11.4 Waitlist

| Method | Path | Body | Notes |
|---|---|---|---|
| POST | `/waitlist` | `{ roomId, date, hour }` | Slot must be `booked` and not the user's own. 409 `ALREADY_WAITLISTED` |
| GET | `/waitlist/mine` | – | `{ now, entries: [{ id, room, date, hour, startAt, endAt, status, position, offerExpiresAt }], recent: [...] }`. `entries` = open; `recent` = closed in the last 24 h. `now` is the server (demo-clock) time, for countdowns |
| POST | `/waitlist/:id/claim` | – | 201 `{ booking }`; 410 `OFFER_EXPIRED`; 409 `SLOT_TAKEN`; rule errors |
| POST | `/waitlist/:id/decline` | – | offered → left, offer next |
| DELETE | `/waitlist/:id` | – | waiting → left (an open offer is declined) |

Join errors: `409 ALREADY_BOOKED` (your own booking), `409 SLOT_AVAILABLE` (free: book it instead), `422 RULE_WINDOW` (less than 20 min of the hour left).

### 11.5 Notifications

`GET /notifications?unread=true` → `{ items: [...], unreadCount }`
`POST /notifications/:id/read`, `POST /notifications/read-all`

### 11.6 Staff (`role: staff`)

`GET /staff/stats?from=2026-12-07&to=2026-12-07`

```json
{
  "from": "2026-12-07",
  "to": "2026-12-07",
  "totals": { "bookings": 4, "checkedIn": 2, "noShows": 1, "cancelled": 1, "waitlistClaims": 1 },
  "noShowRate": 0.3333333333333333,
  "utilizationRate": 0.21428571428571427,
  "usedHours": 3,
  "bookableHours": 14,
  "byRoom": [{
    "id": "674870c15cf72d074b043a21",
    "room": "Room 201",
    "bookings": 4,
    "noShowRate": 0.3333333333333333,
    "utilization": 0.21428571428571427,
    "usedHours": 3,
    "bookableHours": 14
  }],
  "byHour": [
    { "hour": 8, "bookings": 1, "noShows": 0 },
    { "hour": 9, "bookings": 1, "noShows": 0 },
    { "hour": 11, "bookings": 1, "noShows": 0 },
    { "hour": 12, "bookings": 1, "noShows": 1 },
    { "hour": 13, "bookings": 1, "noShows": 0 }
  ]
}
```
The date bounds are inclusive in the library's time zone. With both omitted, the API returns the last 30 calendar days, including today. An invalid or reversed range returns `400`. The aggregation uses `$match` and `$facet` over `bookings`.

- `noShowRate` divides no-shows by check-ins plus no-shows. A booking that has since completed remains a check-in.
- `utilizationRate` divides `usedHours` by `bookableHours`. Used time starts at the later of check-in and the booked start, and ends at the earliest of release, booking end, or current server time. Bookable hours use the current schedule of active rooms for the full selected dates. An inactive room can still have historical booking counts. Rates are `null` when the denominator is zero.
- `waitlistClaims` counts bookings with `source: 'waitlist'`. The hourly rows count each hour covered by a reservation. A two-hour reservation counts once in `totals.bookings` and once in each relevant hourly row.

`GET /staff/rooms` returns `{ rooms }`, with `active` and `checkinCode` on each room. `POST /staff/rooms/:id/rotate-code` returns the updated `{ room }`. `GET /staff/rooms/:id/qr` returns a PNG of `${APP_URL}/checkin/:roomId?code=…` using the current code.

For development, `npm run seed -- --history` adds sample bookings for the previous 30 complete days. The samples belong to a dedicated demo account and are inserted once per room and date.

Demo only (§10): `GET /time` → `{ demoMode, now, offsetMs }`; `POST /staff/demo-clock { addMinutes: 1–1440 } | { reset: true }` → `{ demoMode, now, offsetMs, sweep }`, where `sweep` holds the per-step counts of the sweep it ran.

### 11.7 Misc

`GET /health` → `{ ok: true, db: "up" }` (used by Render health check).

---

## 12. Frontend

### 12.1 Routes

| Path | Page | Access |
|---|---|---|
| `/login`, `/register` | Auth forms | public (redirect if logged in) |
| `/verify-email?token=` | Verifies, then redirects to `/` | public |
| `/` | **Find Rooms**: filters + room cards | auth |
| `/rooms/:id?date=` | **Room Detail**: date picker, hour grid, invite, rules panel | auth |
| `/bookings` | **My Bookings**: Upcoming / History tabs | auth |
| `/waitlist` | **Waitlist**: my entries, live offer card with countdown | auth |
| `/checkin/:roomId?code=` | QR landing: one big "Check in to Room 201" button | auth (redirects back after login) |
| `/staff` | **Staff Dashboard** with date-filtered statistics, room and hourly breakdowns, QR printing and code rotation | staff |
| `*` | 404 | – |

### 12.2 Structure

```
client/src/
  api/          client.js (fetch wrapper, throws ApiError{code,message}), rooms.js, bookings.js, …
  context/      AuthContext (user, login, logout, refresh), ToastContext, NotificationContext (30 s poll)
  components/   Header, NavTabs, Avatar, NotificationBell, RoomCard, SlotGrid, StatusTag,
                Modal, ConfirmDialog, Toast, EmptyState, Countdown, ProtectedRoute, Banner
  pages/        Find, RoomDetail, MyBookings, Waitlist, CheckIn, Staff, Login, Register, VerifyEmail, NotFound
  styles/       tokens.css, base.css, components.css (ported from prototype)
```

### 12.3 Design tokens (from the prototype)

| Token | Value | Use |
|---|---|---|
| `--c-primary` / hover | `#136e9d` / `#0d587f` | primary buttons, active nav, selected slot |
| `--c-text` / `--c-muted` | `#17334a` / `#607587` | body / secondary text |
| `--c-bg` / `--c-surface` / `--c-border` | `#f6f8fc` / `#fff` / `#e3eaf1` | page / cards / dividers |
| success | `#e6f7ed` on `#197847` | Available, Checked in |
| warning | `#fff3d9` on `#936113` | Fully booked, Waitlisted, offer countdown |
| info | `#e7f1ff` on `#2164a5` | Reserved, Confirmed |
| danger | `#fff2f2` on `#bd3939` | Release, No-show |
| radius | 9 px controls, 15–16 px cards | |
| breakpoints | ≤ 850 px: 2 columns, detail stacks; ≤ 600 px: 1 column, slot grid 2 columns, nav compact | |

Minimum touch target 44 px. Visible `:focus-visible` outline. Status is never shown by color alone: every tag also has text.

### 12.4 UX rules

* **Visibility of system status:** each booking shows a status tag (Reserved / Confirmed / Checked in / Completed / Released / No-show). Waitlist shows "You are #2 in line". Offers show a live mm:ss countdown. Loading states use skeleton cards, not blank screens.
* **Error prevention:** booked and past slots are disabled in the grid. Selecting a third hour or a non-consecutive hour is impossible. The rules panel shows the user's remaining quota ("1 of 2 hours left today, 1 of 2 bookings left this week"). Release always asks for confirmation.
* **Recognition over recall:** the room card shows the next free hour. My Bookings shows room, floor and time, so the confirmation email is never needed.
* **Error messages:** API `message` strings are written for people ("Room 201 was just booked at 2 PM. Pick another time or join the waitlist.") and shown in a toast or inline next to the control. They are never raw codes.
* **Flexibility:** QR for mobile, 6-character code entry for desktop and for anyone whose camera doesn't work.
* **Mobile first for check-in and waitlist:** these flows happen standing at a door, so they get large buttons and no tables.

---

## 13. Heuristic evaluation and revisions

### 13.1 How we evaluated

* **What was evaluated:** our clickable prototype, `prototype.html`. It covered three key flows: (1) find a room and book a time slot, (2) My Bookings, with check-in and releasing a room, and (3) joining the waitlist and claiming a released room.
* **Who and when:** other teams in the Nov 17 class on Zoom. They took mouse control and walked through the flows themselves.
* **Method:** each problem they found was tied to one of Nielsen's 10 usability heuristics. After the session, our team went through the prototype again against the same heuristics. Each finding below is a revision in the final app, and we say whether it came from peers or from our own review.

### 13.2 Findings from peer evaluation and our revisions

| # | What peers found in the prototype | Heuristic | Revision in the final app | Where to see it |
|---|---|---|---|---|
| P1 | There was only one kind of user, a student. Nobody managed the rooms, even though a real library has staff who do. | Match between system and the real world | A second role, **staff**, with its own Staff dashboard. Staff print each room's QR check-in poster, rotate a room's check-in code, and see usage statistics: no-show rate, utilization and bookings by hour. Students who open `/staff` see "Access denied". | Header link **Staff** (staff accounts only) |
| P2 | It was hard to see at a glance which hours were free. A room card only said "Today · 2:00 PM" or "Peak hours". | Visibility of system status; Recognition rather than recall | Each room card on Find Rooms now has a **horizontal timeline** with one cell per hour. Its colours show free, just released, booked, yours and past, and a legend explains them. The room page adds an hour-by-hour grid for choosing slots. | Find Rooms, Room page |
| P3 | Flows that depend on time could not be tried. The prototype said "No real notifications or timers are running", so evaluators never saw a no-show, an expiring offer or a reminder. | Visibility of system status | A staff-only **demo clock** moves the app's time ahead by 5, 10 or 30 minutes and runs the background checks at once. While the clock is ahead, every user sees a banner saying so, and **Reset** returns it to real time. Evaluators, graders and our video can now walk through the full waitlist cycle in seconds. This is a tool for evaluating the app, not a feature for everyday students. | Banner at the top (staff account) |

### 13.3 Findings from our own review and our revisions

| # | Problem we found in the prototype | Heuristic | Revision in the final app |
|---|---|---|---|
| S1 | Check-in was a button labelled "Simulate QR check-in", so it proved nothing about whether the group was really at the room. | Match between system and the real world; Flexibility and efficiency | Each room has a real QR code at the door. Scanning it opens the check-in page and checks in with one tap. Anyone who can't scan can type the 6-character code on the poster instead. Without a check-in within 10 minutes of the start, the booking becomes a no-show and the hour goes to the waitlist. This is what makes the waitlist work. |
| S2 | Only "Today" could be viewed. There was no way to plan ahead. | User control and freedom | A date picker for the next 14 days |
| S3 | A busy room only offered "Join waitlist" for a vague "peak hours". | Match between system and the real world | A waitlist for each specific hour. Booked cells show "Booked · 2 waiting". |
| S4 | The booking rules were listed but not enforced. A duplicate booking triggered a browser `alert()`. | Error prevention; Consistency and standards | The server enforces the rules, and the room page shows how much quota is left. Hours that can't be picked are disabled. Errors appear as in-app messages written in plain words ("Room 201 was just booked at 2 PM. Pick another time or join the waitlist."). |
| S5 | A waitlist offer had no visible deadline. | Visibility of system status | A live 5-minute mm:ss countdown on the offer, plus an in-app notification and email |
| S6 | The only sign of who was logged in was a fake avatar. | Visibility of system status | A real user menu with name, NetID and log out. If another tab switches accounts, the header updates and the app says so. |

### 13.4 How the heuristics shaped the rest of the design

* **Visibility of system status:** every booking has a status tag (Reserved, Confirmed, Checked in, Completed, Released, No-show). The waitlist shows "You are #2 in line". Pages show skeleton placeholders while loading instead of a blank screen.
* **Error prevention:** you can only pick up to two back-to-back free hours. Releasing a booking or leaving the waitlist asks for confirmation first.
* **Help users recover from errors:** API errors carry a sentence for people, never a raw code. A stale QR code tells the user to type the code on the door.
* **Flexibility, and designing for phones:** check-in and claiming an offer happen while standing at a door, so those pages use large buttons and no tables. The whole app works on phone and desktop widths.

### 13.5 Short versions

**For the submission form:**

> We evaluated our clickable prototype in the Nov 17 peer session, where other teams walked through finding and booking a room, checking in or releasing it, and joining the waitlist. We mapped their findings, and those from our own review afterwards, to Nielsen's heuristics, and each led to a revision. Peers found that the prototype had only student users and no one to manage rooms (match with the real world), so we added a staff role with a dashboard for QR posters, check-in codes and usage statistics. Free hours were hard to see at a glance (visibility of system status), so every room card now has a colour-coded hour-by-hour timeline. Time-based flows such as no-shows and waitlist offers could not be tried at all, so we built a staff demo clock that moves the app's time forward. Our own review replaced the simulated QR check-in with real QR codes and a typed-code fallback, and added a 14-day date picker, a waitlist for each specific hour, enforced booking rules with a visible quota, in-app error messages instead of browser alerts, and a live countdown on waitlist offers. Full table: DESIGN_SPEC.md §13.

**Video voice-over (about 15 seconds):**

> "In our prototype evaluation, other teams told us three things. No one managed the rooms, so we added a staff role. Free hours were hard to see, so every room card got an hour-by-hour timeline. And time-based flows couldn't be tried, so we built a demo clock, which is how you're seeing a no-show and a waitlist offer in this video."

---

## 14. Risks

| Risk | Mitigation |
|---|---|
| Very short timeline (final due 2026-12-08 23:59 CT) | P0/P1/P2 priorities in `Task.md`; deploy the skeleton first |
| Render cold start (~30–60 s) during grading | Open the site before recording; README notes the cold start |
| Email lands in junk / provider limits | `console` fallback in logs, in-app notifications, junk-folder hint |
| Sweep missed while instance sleeps | On-request `maybeSweep` catches up on wake |
| Time zone bugs | Only `luxon` with `America/Chicago`; test around midnight and DST |
