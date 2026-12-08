# OpenRoom

**Book it, use it, or pass it on.** OpenRoom is a study-room booking app for UIUC's Grainger Engineering Library. Students confirm, check in, or release their reservations, so that no booked room sits empty while other students are waiting for one.

CS 409 Final Project · Team **WillSuccess**

| | |
|---|---|
| Live app | https://openroom-3iq9.onrender.com (free tier: the first visit after ~15 idle minutes takes 30–60 s) |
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
- **Staff dashboard** with date-filtered totals, no-show rates and room usage by room, hourly booking and no-show counts, and printable room QR codes with code rotation.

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
├─ render.yaml              Render Blueprint (deployment config)
└─ package.json             root scripts (dev / build / start / seed)
```

---

## Local development

### Quick start (teammates)

1. Ask Yifan for a GitHub collaborator invite and the database connection string (sent privately).
2. Install Node.js 20.19+, then:
   ```bash
   git clone https://github.com/CATGPT0/CS409_final.git
   cd CS409_final
   npm run install:all
   ```
3. Create `.env` in the repo root:
   ```ini
   MONGODB_URI=mongodb+srv://openroom:<password>@cluster0.4nmqbig.mongodb.net/openroom-dev
   JWT_SECRET=any-long-random-string
   APP_URL=http://localhost:5173
   ```
   Getting `querySrv ECONNREFUSED`? Add `DNS_SERVERS=8.8.8.8,1.1.1.1`.
4. Run `npm run dev` and open http://localhost:5173.
5. Before merging into `main`, make sure `npm run build` passes: every push to `main` deploys to the live site.

**Don't** use the `/openroom` database locally (it's production), commit `.env`, or run `seed` against production. For Render settings or production data, ask Yifan.

The sections below explain each step in more detail.

### Prerequisites

- Node.js **20.19+** (22 LTS recommended) and npm. Check with `node -v`.
- Access to the team's MongoDB Atlas cluster (ask a teammate for the connection string), or your own free [Atlas](https://www.mongodb.com/atlas) M0 cluster. Atlas is recommended over a local `mongod`, because waitlist claims use transactions, which need a replica set.

### Setup

```bash
git clone https://github.com/CATGPT0/CS409_final.git
cd CS409_final
npm run install:all          # installs root, server and client dependencies
cp .env.example .env         # then fill in MONGODB_URI, JWT_SECRET, APP_URL (see below)
npm run seed                 # 11 Grainger rooms + demo accounts
npm run dev                  # API on :4000, React on :5173 (proxies /api)
```

Minimal `.env` for local development:

```ini
MONGODB_URI=mongodb+srv://<user>:<password>@cluster0.4nmqbig.mongodb.net/openroom-dev
JWT_SECRET=<output of: node -e "console.log(require('crypto').randomBytes(48).toString('hex'))">
APP_URL=http://localhost:5173
```

**Use the `openroom-dev` database locally, not `openroom`.** Both live on the same Atlas cluster, but `openroom` is the production database behind the live site. With `openroom-dev` you can create test data or run `npm run seed -- --reset` without touching production.

If `npm run seed` or `npm run dev` fails with `querySrv ECONNREFUSED`, your computer's DNS server is `127.0.0.1` (common with VPN or proxy apps such as Clash in TUN mode). Node then cannot look up the `mongodb+srv://` address. Add this line to `.env`:

```ini
DNS_SERVERS=8.8.8.8,1.1.1.1
```

Open http://localhost:5173. In development, http://localhost:5173/dev/components shows every shared UI component and checks that the API proxy works: the top of the page should show `{"ok":true,"db":"up"}`.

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
| `npm run seed -- --history` | Add 30 days of sample bookings to an initialized development database |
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
| `DNS_SERVERS` | | `8.8.8.8,1.1.1.1` | Only if connecting fails with `querySrv ECONNREFUSED` (your DNS is `127.0.0.1`, e.g. a VPN/proxy app) |
| `EMAIL_PROVIDER` | | `console` | `console` \| `smtp` \| `brevo` |
| `MAIL_FROM` | for smtp/brevo | `openroom.team@gmail.com` | Must be a verified sender |
| `MAIL_FROM_NAME` | | `OpenRoom` | |
| `SMTP_HOST` / `SMTP_PORT` | for smtp | `smtp.gmail.com` / `465` | |
| `SMTP_USER` / `SMTP_PASS` | for smtp | Gmail address / app password | Gmail needs 2-Step Verification and an [app password](https://myaccount.google.com/apppasswords) |
| `BREVO_API_KEY` | for brevo | `xkeysib-…` | |
| `EMAIL_INVITES_TO_UNREGISTERED` | | `false` | If `true`, invites to NetIDs without an account are emailed to `netid@illinois.edu` |
| `DEMO_MODE` | | `false` | `true` enables the staff demo clock for presentations (see [Demo clock](#demo-clock)) |

Never commit `.env`. `.env.example` lists the names without values.

---

## Deployment (Render + MongoDB Atlas)

The whole app is a single Render web service. Express serves `/api/*` and the built React app from the same origin, so no CORS setup is needed and the auth cookie stays first-party.

### Current deployment

| | |
|---|---|
| URL | https://openroom-3iq9.onrender.com |
| Render | Web service `openroom` (Free), created from the Blueprint in [`render.yaml`](render.yaml); auto-deploys on every push to `main` |
| Database | MongoDB Atlas M0, cluster `cluster0.4nmqbig.mongodb.net`: database `openroom` (production), `openroom-dev` (local development) |
| Email | The Render Blueprint selects Brevo. Confirm `MAIL_FROM` and `BREVO_API_KEY` in Render and verify delivery with a real account. See [step 6](#6-email-brevo). |

Credentials (database password, `JWT_SECRET`, Brevo key) are kept in the team's private notes and in Render's **Environment** page. Never put them in git, in a chat, or in an issue.

The steps below rebuild this setup from scratch: for a new environment, or if something has to be recreated.

### 0. Before you start

- [ ] The code you want to deploy is pushed to `main`. Render builds from GitHub, and the Blueprint is read from `render.yaml` in the repo.
- [ ] `npm run build` succeeds locally. Every push to `main` triggers a deploy, so a broken build breaks the live site.
- [ ] Accounts: [MongoDB Atlas](https://www.mongodb.com/atlas), and [Render](https://render.com) signed in with the GitHub account that owns the repository (`CATGPT0`).
- [ ] Locally: `npm run install:all` has been run (needed for seeding in step 4).

### 1. MongoDB Atlas

1. **Create the cluster:** **DATABASE → Clusters → Create**, choose **M0 (Free)**, provider **AWS**, region **N. Virginia (us-east-1)**. Choose a region close to the Render region you pick in step 2.
2. **Create a database user:** **SECURITY → Database & Network Access → Database Users → Add New Database User**.
   - Authentication: password. Use **letters and digits only**: characters such as `@ : / ? #` must be URL-encoded inside a connection string and are an easy source of errors.
   - Privileges: **Read and write to any database**.
   - Don't use your Atlas login for this, and don't use an `atlasAdmin` user. The Atlas login is for the web console and cannot appear in a connection string. An admin user works, but its password ends up in Render and on teammates' machines, and the IP list below is open to everyone, so a leaked admin password could delete or reconfigure everything. A dedicated read/write user limits the damage and can be replaced on its own.
3. **Open the IP access list:** **SECURITY → Database & Network Access → IP Access List → Add IP Address → Allow Access from Anywhere** (`0.0.0.0/0`). Render's free tier has no static outbound IP, so Atlas has to accept any address; the database user's password protects the data. This also lets teammates connect from their own machines.
4. **Copy the connection string:** **DATABASE → Clusters →** your cluster's **Connect** button **→ Drivers → Node.js**. (Don't use the "Private Endpoint" page: private endpoints are for paid dedicated clusters only.) Atlas shows:
   ```
   mongodb+srv://<db_username>:<db_password>@cluster0.4nmqbig.mongodb.net/
   ```
   Replace `<db_username>` and `<db_password>` (remove the angle brackets) and add the database name after the last `/`:
   ```
   mongodb+srv://openroom:PASSWORD@cluster0.4nmqbig.mongodb.net/openroom
   ```
   This is the production `MONGODB_URI`. The same string ending in `/openroom-dev` is the one for local development. Without a database name, data goes into a database called `test`.

### 2. Render web service

**Give Render access to the repository (first time only).** In Render, choose **+ New → Blueprint**. If `CATGPT0/CS409_final` isn't listed, click **Connect GitHub** (or **Configure account**). GitHub opens **Install Render**: choose the `CATGPT0` account, **Only select repositories → CS409_final**, then **Install**. If Render was installed before without this repository, add it at GitHub **Settings → Applications → Installed GitHub Apps → Render → Configure → Repository access**. A teammate whose GitHub account can't see the repository can't connect it; either add them as a collaborator first, or let the repository owner create the service.

Then create the service in one of two ways.

**Option A: Blueprint (recommended).** `render.yaml` already holds the build/start commands, health check and most variables.

1. **+ New → Blueprint** → `CATGPT0/CS409_final`, branch `main`.
2. Render asks for the variables marked `sync: false`:

   | Variable | Value |
   |---|---|
   | `MONGODB_URI` | the production string from step 1 (ends in `/openroom`) |
   | `APP_URL` | temporary value such as `https://openroom.onrender.com`; fixed in step 3 |
   | `STAFF_EMAILS` | optional: your own `@illinois.edu` addresses, comma-separated |
   | `MAIL_FROM`, `BREVO_API_KEY` | leave empty until email is set up (step 6) |

   Set automatically by the Blueprint: `NODE_ENV=production`, `JWT_SECRET` (generated), `LIBRARY_TZ`, `EMAIL_PROVIDER=brevo`, `MAIL_FROM_NAME`, `DEMO_MODE=true`. Until `MAIL_FROM` and `BREVO_API_KEY` are filled in, emails are printed to the logs instead (step 6).
3. **Apply.** Render creates the web service `openroom` and builds it (3–5 minutes the first time).

**Option B: manual web service.** **+ New → Web Service** → the repository, then:

| Setting | Value |
|---|---|
| Branch | `main` |
| Root Directory | *(empty)* |
| Language | Node |
| Build Command | `npm run build` |
| Start Command | `npm start` |
| Instance Type | Free |
| Health Check Path (Advanced) | `/api/health` |

Add the environment variables yourself: `NODE_ENV=production`, `MONGODB_URI`, `JWT_SECRET` (generate one as shown under [Local development](#setup)), `APP_URL`, `EMAIL_PROVIDER=console` (switch to `brevo` in step 6), `DEMO_MODE=true`.

**What the build does:** `npm run build` installs the server's production dependencies, installs the client's dependencies *including* dev dependencies (Vite is one, and Render sets `NODE_ENV=production`), and builds the React app into `client/dist`. `npm start` then runs Express, which serves both `/api` and `client/dist`.

### 3. Set the real `APP_URL`

The Blueprint page only shows sync history. Open the **web service** (on the Blueprint page, click the `openroom` link under "Create web service", or go to **Resources → openroom**). The public URL is shown under the service name, e.g. `https://openroom-3iq9.onrender.com`. If `openroom` is already taken on Render, the URL gets a suffix like this one.

In the service's **Environment** tab, set `APP_URL` to that URL **without a trailing slash**, then **Save, rebuild, and deploy**. `APP_URL` is `sync: false` in `render.yaml`, so later Blueprint syncs won't overwrite it. Verification emails and room QR codes are built from `APP_URL`, so a wrong value means broken links.

### 4. Seed the production database (from your machine)

Run this once after the first deploy, from the repository root. Put the production connection string directly in the command: a variable set on the command line wins over `.env` (which points to `openroom-dev`).

PowerShell:

```powershell
$env:MONGODB_URI="mongodb+srv://openroom:PASSWORD@cluster0.4nmqbig.mongodb.net/openroom"; npm run seed; Remove-Item Env:MONGODB_URI
```

Git Bash / macOS / Linux:

```bash
MONGODB_URI="mongodb+srv://openroom:PASSWORD@cluster0.4nmqbig.mongodb.net/openroom" npm run seed
```

Expected output:

```
[db] connected to ac-…-shard-00-01.4nmqbig.mongodb.net/openroom
[seed] rooms: 11 total (11 new) · demo users: 4 total (4 new)
```

Check that the `connected to` line ends in **`/openroom`**, not `/openroom-dev` or `localhost`. In PowerShell, `$env:MONGODB_URI=…` stays set for the rest of that terminal session, which is why the command above removes it afterwards (`echo $env:MONGODB_URI` shows whether one is left over).

Seeding is safe to repeat: it only adds missing rooms and demo users. **Don't run `npm run seed -- --reset` against production** unless you mean to delete every booking and user.

### 5. Verify

Replace `<url>` with the service URL:

| Check | Expected |
|---|---|
| `<url>/api/health` | `{"ok":true,"db":"up"}` |
| `<url>/` | Page with the OpenRoom header |
| Open `<url>/bookings`, then refresh (F5) | Still the My bookings page, not a 404 |
| `<url>/api/xyz` | JSON error with code `NOT_FOUND` |
| Atlas → **Data Explorer** (or Browse Collections) → `openroom.rooms` | 11 documents |
| Render dashboard | Service status **Live** |

### 6. Email (Brevo)

Needed from T1.2 on. Free hosting tiers often block outbound SMTP ports, so production sends email through Brevo's HTTPS API.

1. Sign up at [brevo.com](https://www.brevo.com) (the free plan allows 300 emails a day).
2. **Senders, Domains & Dedicated IPs → Senders** → add the address you'll send from and verify it with the code Brevo emails you. This is `MAIL_FROM`.
3. **SMTP & API → API Keys** → generate a key. This is `BREVO_API_KEY`.
4. **Settings → Security → Authorized IPs**: keep blocking **deactivated** for API keys. Render's free tier has no fixed outbound IP, so blocking makes every send fail with `401 … unrecognised IP address`.
5. In Render's **Environment** tab set `EMAIL_PROVIDER=brevo`, `MAIL_FROM` and `BREVO_API_KEY`, then **Save, rebuild, and deploy**. Missing variables can be added with **+ Add variable**.

Mail sent from a free-mail address without a custom domain may land in junk folders. The verify screen tells users to check junk.

### Troubleshooting

Check the service's **Logs** in Render first.

| Symptom / log line | Cause | Fix |
|---|---|---|
| `querySrv ECONNREFUSED` (on your machine) | Your DNS server is `127.0.0.1` (VPN/proxy app), and Node can't look up `mongodb+srv://` addresses | Add `DNS_SERVERS=8.8.8.8,1.1.1.1` to `.env`, or turn off the VPN's TUN/DNS mode |
| `querySrv ENOTFOUND` / `ECONNREFUSED` with a host you don't recognise | Wrong host in the connection string, or an old `MONGODB_URI` left in the terminal | Copy the string again from Atlas; check `echo $env:MONGODB_URI` |
| `MongoServerSelectionError` / `timed out` | Atlas IP access list doesn't include `0.0.0.0/0` (or it isn't Active yet) | Step 1.3 |
| `bad auth : authentication failed` | Wrong user or password, or unencoded special characters in the password | Reset the password in Atlas to letters and digits |
| `Missing environment variable(s): MONGODB_URI` | Variable missing or misspelled on Render | Service → Environment |
| `No open ports detected` / deploy times out | The server crashed while starting, usually for one of the reasons above | Scroll up in the logs to `[server] failed to start:` |
| `vite: not found` during build | Build command changed, so client dev dependencies weren't installed | Build command must be `npm run build` |
| `/` works but refreshing `/bookings` gives 404 | The client wasn't built | Look for `✓ built in` in the build log |
| First request takes 30–60 s | Free instance was asleep | Expected; see below |

**Cold starts:** free Render instances sleep after about 15 minutes of inactivity, and the first request takes 30–60 seconds. Open the site a minute before demoing, recording or grading. Background jobs (reminders, no-show release, offer expiry) also run on the first request after waking, so nothing is lost while the instance sleeps.

### Demo clock

With `DEMO_MODE=true` (set by the Blueprint), staff can move OpenRoom's clock forward to show auto-release and waitlist offers without waiting in real time:

1. Log in as `demo.staff@illinois.edu`. A **Demo clock** strip appears at the top of every page with **+5 min / +10 min / +30 min / Reset**.
2. Each click moves time forward for everyone and immediately runs the background job, so the toast reports what happened (e.g. "1 booking released as no-show"). Open pages reload; other browsers pick up the change within 30 s or when their window regains focus.
3. While the clock is ahead, every user sees a strip with the shifted time, so nobody mistakes it for real time.
4. **Press Reset when you're done.** Reset returns to real time but doesn't undo releases or offers that already happened.

Typical video flow (record in the **first half of an hour**: a released hour is only offered while at least 20 minutes of it are left): student 1 books the current hour and doesn't check in; student 2 opens that hour on the room page and joins the waitlist; staff clicks **+10 min** → the booking is released and student 2 gets the offer with a 5-minute countdown → student 2 claims. **+5 min** instead shows the offer expiring and passing to the next person in line. You can also book a later hour and click forward until it's 10 minutes past its start.

`GET /api/time` and `POST /api/staff/demo-clock` return 404 when `DEMO_MODE` is off.

### Staff dashboard

Sign in as staff and open `/staff`. Under **Statistics**, choose a start and end date and select **Apply dates**. Both dates are included and use the library's time zone. The default range is the last 30 calendar days, including today.

- **No-show rate** divides no-shows by check-ins plus no-shows. **Room usage** divides time used after check-in by bookable time. Bookable time uses active rooms' current opening hours, and the use of a room ends when it is released early or its booked time ends.
- **Bookings by hour** includes each hour covered by a reservation. A two-hour reservation contributes once to the overall booking total and once to each of its two hours. No-shows are included in each hourly booking total.
- **Rooms** shows room details, the current check-in code, and controls to preview, print, or rotate the code.

To populate the dashboard for a local demo, first initialize the rooms with `npm run seed` if needed. Point `MONGODB_URI` at `openroom-dev` and run `npm run seed -- --history`. The command adds sample bookings from the previous 30 complete days, including completed bookings, cancellations, no-shows and waitlist claims. Running it again on the same date inserts no duplicates. The dashboard counts sample and existing bookings in the selected range.

### Room QR codes

Under **Staff → Rooms**, choose **View QR → Print QR** and post the sign at the corresponding room. Students scan it or enter the printed six-character code from **My Bookings → Check in**. **Rotate code** invalidates old printouts, so print and replace the sign after rotating.

---

## Course deliverables checklist

- [ ] GitHub repo with `uiucwp` added (read/reporter access)
- [x] Hosted link in the table at the top of this file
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
