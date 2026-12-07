# OpenRoom

**Book it, use it, or pass it on.** OpenRoom is a study-room booking app for UIUC's Grainger Engineering Library. Students confirm, check in, or release their reservations, so that no booked room sits empty while other students are waiting for one.

CS 409 Final Project · Team **WillSuccess**

| | |
|---|---|
| Live app | _TODO: https://openroom.onrender.com_ |
| Demo video | _TODO: link_ |
| Design spec | [DESIGN_SPEC.md](DESIGN_SPEC.md) |
| Tasks / progress | [Task.md](Task.md) · [PROGRESS.md](PROGRESS.md) |

---

## The problem

During midterms and finals, Grainger's 11 group study rooms are almost always shown as booked, yet many of them are empty because students don't show up. The library cancels a booking after 10 minutes of no-show, but nobody else finds out the room is free. Cancelling means digging up a confirmation email, and the other members of a group can't see or manage the booking.

## What OpenRoom does

The core loop: **book → confirm → check in → or release**.

- **Find a room**: filter by date, floor, capacity and equipment, with live per-hour status ("available now", "next free at 3 PM").
- **Book within library rules**: up to 14 days ahead, 2 hours per day, 2 reservations per week. The server enforces these rules, and the UI shows your remaining quota.
- **Group bookings**: invite members by NetID. Everyone sees the booking and anyone can check in.
- **Reminder 30 minutes before**: by email and in the app, with one-click *I'm coming* or *Release*.
- **QR check-in**: scan the code on the room door, or type the 6-character room code.
- **Automatic release**: if nobody checks in within 10 minutes, the room is released.
- **Smart waitlist**: when a room frees up, the first student in line gets a 5-minute offer to claim it. If they don't claim it, the offer goes to the next student.
- **No-show holds**: 3 no-shows in 30 days blocks peak-hour booking for 7 days.
- **Staff dashboard**: utilization, no-show rates by room and by hour, and printable room QR codes.

We can't integrate with LibCal, so OpenRoom manages its own room inventory, seeded with Grainger's room counts, capacities and rules.

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite, React Router 7, plain CSS (responsive, mobile-first check-in) |
| Backend | Node.js 20, Express, zod, node-cron |
| Database | MongoDB Atlas, Mongoose |
| Auth | Illinois-email sign-up with email verification, bcrypt, JWT in an httpOnly cookie |
| Email | Nodemailer (SMTP) or Brevo transactional API |
| Hosting | Render (one web service serving both API and SPA) + MongoDB Atlas M0 |

Architecture, data model, API contracts and UX decisions are documented in [DESIGN_SPEC.md](DESIGN_SPEC.md).

## Repository layout

```
openroom/
├─ client/                  React app (Vite)
│  └─ src/{api,components,context,pages,styles}
├─ server/
│  └─ src/
│     ├─ config/            env.js, rules.js (booking rule constants)
│     ├─ models/            User, Room, Booking, WaitlistEntry, Notification, Settings
│     ├─ routes/            auth, rooms, bookings, waitlist, notifications, staff
│     ├─ middleware/        requireAuth, requireRole, maybeSweep, errorHandler
│     ├─ services/          bookingRules, waitlistService, notify, mailer
│     ├─ jobs/sweep.js      reminders, no-show release, offer expiry
│     ├─ utils/clock.js     time source (supports demo clock)
│     ├─ app.js, index.js
│     └─ seed.js
├─ DESIGN_SPEC.md  Task.md  PROGRESS.md
├─ .env.example
└─ package.json             root scripts (dev / build / start / seed)
```

---

## Local development

### Prerequisites

- Node.js **20+** and npm
- A MongoDB database: either a free [MongoDB Atlas](https://www.mongodb.com/atlas) cluster (recommended, because waitlist claims use transactions, which need a replica set) or a local `mongod` started as a single-node replica set

### Setup

```bash
git clone <repo-url> openroom && cd openroom
npm run install:all          # installs root, server and client dependencies
cp .env.example .env         # then fill in MONGODB_URI and JWT_SECRET
npm run seed                 # 11 Grainger rooms + demo accounts
npm run dev                  # API on :4000, React on :5173 (proxies /api)
```

Open http://localhost:5173. In development, http://localhost:5173/dev/components shows every shared UI component and checks that the API proxy works.

With `EMAIL_PROVIDER=console` (the default), no email is sent. Verification links and notifications are printed in the server terminal, so you can click them from there.

### Demo accounts (created by `npm run seed`)

| Role | Email | Password |
|---|---|---|
| Student | `demo.student1@illinois.edu` | `openroom-demo` |
| Student | `demo.student2@illinois.edu` | `openroom-demo` |
| Student | `demo.student3@illinois.edu` | `openroom-demo` |
| Staff | `demo.staff@illinois.edu` | `openroom-demo` |

These accounts are pre-verified and marked `isDemo`, so OpenRoom never sends real email to these made-up addresses. To test real email, register with your own `@illinois.edu` address.

### Scripts

| Command | What it does |
|---|---|
| `npm run install:all` | Install dependencies in root, `server/` and `client/` |
| `npm run dev` | Run API (`node --watch`) and client (Vite) together |
| `npm run seed` | Insert rooms and demo users (`npm run seed -- --reset` wipes the database first) |
| `npm run build` | Install everything and build the client into `client/dist` |
| `npm start` | Start the production server (serves the API and `client/dist`) |

### Environment variables

| Variable | Required | Example / default | Notes |
|---|---|---|---|
| `NODE_ENV` | | `development` | `production` on Render |
| `PORT` | | `4000` | Render sets this automatically |
| `MONGODB_URI` | ✅ | `mongodb+srv://user:pass@cluster0.xxxx.mongodb.net/openroom` | Include the database name |
| `JWT_SECRET` | ✅ | long random string | `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `APP_URL` | ✅ | `http://localhost:5173` | Public URL used in email links and QR codes |
| `STAFF_EMAILS` | | `a@illinois.edu,b@illinois.edu` | These accounts get the staff role |
| `LIBRARY_TZ` | | `America/Chicago` | All booking rules use this zone |
| `EMAIL_PROVIDER` | | `console` | `console` \| `smtp` \| `brevo` |
| `MAIL_FROM` | for smtp/brevo | `openroom.team@gmail.com` | Must be a verified sender |
| `MAIL_FROM_NAME` | | `OpenRoom` | |
| `SMTP_HOST` / `SMTP_PORT` | for smtp | `smtp.gmail.com` / `465` | |
| `SMTP_USER` / `SMTP_PASS` | for smtp | Gmail address / app password | Gmail needs 2-Step Verification and an [app password](https://myaccount.google.com/apppasswords) |
| `BREVO_API_KEY` | for brevo | `xkeysib-…` | |
| `EMAIL_INVITES_TO_UNREGISTERED` | | `false` | If `true`, invites to NetIDs without an account are emailed to `netid@illinois.edu` |
| `DEMO_MODE` | | `false` | `true` enables the staff demo clock (+10 min / +30 min) for presentations |

Never commit `.env`. `.env.example` lists the names without values.

---

## Deployment (Render + MongoDB Atlas + Brevo)

The whole app is a single Render web service. Express serves `/api/*` and the built React app from the same origin, so no CORS setup is needed and the auth cookie stays first-party.

### 1. MongoDB Atlas

1. Create a free **M0** cluster.
2. **Database Access** → add a database user with a password.
3. **Network Access** → add `0.0.0.0/0`. Render's free tier has no static outbound IP, so Atlas has to accept connections from any address; the database user's password is what protects the data.
4. **Connect → Drivers** → copy the connection string, insert the password, and add the database name `/openroom` before the `?`. This is your `MONGODB_URI`.

### 2. Email (Brevo)

Free hosting tiers often block outbound SMTP ports, so production sends email through Brevo's HTTPS API.

1. Sign up at [brevo.com](https://www.brevo.com) (the free plan allows 300 emails a day).
2. **Senders, Domains & Dedicated IPs → Senders** → add the address you'll send from and verify it with the code Brevo emails you. This is `MAIL_FROM`.
3. **SMTP & API → API Keys** → generate a key. This is `BREVO_API_KEY`.

Mail sent from a free-mail address without a custom domain may land in junk folders. The verify screen tells users to check junk.

### 3. Render

1. Push the repository to GitHub.
2. In Render, choose **New → Web Service** → connect the repository.
3. Settings:
   - **Runtime:** Node
   - **Build Command:** `npm run build`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/api/health`
   - **Instance type:** Free
4. **Environment:** add `NODE_ENV=production`, `MONGODB_URI`, `JWT_SECRET`, `APP_URL=https://<your-service>.onrender.com`, `EMAIL_PROVIDER=brevo`, `MAIL_FROM`, `MAIL_FROM_NAME`, `BREVO_API_KEY`, `STAFF_EMAILS`, and `DEMO_MODE=true` if you want the demo clock.
5. Deploy. When it is live, seed the production database once from your machine:
   ```bash
   MONGODB_URI="<production uri>" npm run seed
   ```
6. Check that `https://<your-service>.onrender.com/api/health` returns `{"ok":true,"db":"up"}`, that refreshing on `/bookings` doesn't 404, and that registering sends a real email.

**Cold starts:** free Render instances sleep after about 15 minutes of inactivity, and the first request takes 30–60 seconds. Open the site a minute before demoing or grading. Background jobs (reminders, no-show release, offer expiry) also run on the first request after waking, so nothing is lost while the instance sleeps.

### 4. Room QR codes

Log in as staff → **Staff Dashboard → Rooms** → print each room's QR code. The QR opens `APP_URL/checkin/<roomId>?code=<roomCode>`. **Rotate code** invalidates old printouts.

---

## Course deliverables checklist

- [ ] GitHub repo with `uiucwp` added (read/reporter access)
- [ ] Hosted link in the table at the top of this file
- [ ] Video (≤ 3 min) link in the table at the top of this file
- [ ] Design decisions and heuristic evaluation: [DESIGN_SPEC.md §12–13](DESIGN_SPEC.md#12-frontend)
- [ ] Google Form submitted before 2026-12-08 23:59 CT

## Team

| Name | NetID | Role |
|---|---|---|
| Mingyao Wang | wang573 | _TBD_ |
| Weichen Zhang | wz27 | _TBD_ |
| Yifan Cui | yifanc28 | _TBD_ |
| Chengyi Wang | cw72 | _TBD_ |
