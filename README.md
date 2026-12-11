# FieldForce — Pharma Field Force Management System

A full-stack MERN application: MR / Manager / Admin roles, tour planning, GPS-free call
logging, attendance, expenses, leave requests, master data, and CSV reports.

> AI automations and the live map view are **not included** in this build — they were
> intentionally left out for now, as agreed. Everything else (auth, all 3 role dashboards,
> tour plans, call logging, attendance, expenses, leaves, master data, users, CSV export)
> is fully implemented and wired end-to-end.

## Project Structure
```
fieldforce/
  server/   → Node.js + Express + MongoDB (Mongoose) API
  client/   → React (Vite) frontend, dark teal UI matching your reference design
```

## 1. Prerequisites
- Node.js (LTS) installed
- A free MongoDB Atlas cluster → https://www.mongodb.com/cloud/atlas (or local MongoDB if you have it installed)

## 2. Backend Setup
```bash
cd server
npm install
cp .env.example .env
```
Open `.env` and fill in:
```
MONGO_URI=your_mongodb_atlas_connection_string
JWT_SECRET=any_random_long_string
PORT=5000
```

Seed the database with demo accounts and sample data:
```bash
npm run seed
```
This creates:
| Role    | Email                  | Password     |
|---------|-------------------------|---------------|
| Admin   | admin@fieldforce.com    | password123 |
| Manager | manager@fieldforce.com  | password123 |
| MR      | mr1@fieldforce.com      | password123 |
| MR      | mr2@fieldforce.com      | password123 |

Start the API server:
```bash
npm run dev
```
It runs on `http://localhost:5000`. Visit it in a browser — you should see
`{"message":"FieldForce API running"}`.

## 3. Frontend Setup
Open a **second terminal**:
```bash
cd client
npm install
npm run dev
```
It runs on `http://localhost:5173` and automatically proxies `/api` calls to the backend
on port 5000 (see `vite.config.js`). Open `http://localhost:5173` in your browser and log
in with any of the demo accounts above — the login page also has one-click buttons to
fill in each demo account's email/password.

## 4. What's implemented (by role)

**MR:** Home dashboard (KPIs, today's approved-plan visits, log-visit modal), Tour Plan
(create draft, add doctor/chemist + date, submit for approval), Attendance (punch in/out,
leave requests), Expenses (submit claims, view status).

**Manager:** Team dashboard (KPIs, today's team attendance), Approvals (tabs for Tour
Plans / Expenses / Leaves — approve or reject with one click), Team (list of MRs and
their visit counts), **Map** (all doctors/chemists plotted on a Lahore map, filterable by
territory).

**Admin:** Company dashboard (KPIs), Users (create MR/Manager/Admin accounts, assign
MR→Manager hierarchy, deactivate users), Master Data (add/delete Doctors, Chemists,
Products — with latitude/longitude fields for the map), **Map** (company-wide view of all
locations), Reports (CSV export of visit logs and expenses).

## 5. About the map
The map is scoped to **Lahore** and seeded with real doctors, hospitals, and pharmacies
across four territories: **Gulberg, Model Town, DHA, and Johar Town** (real names and
coordinates pulled from public map data, for demo realism — these are not verified
business relationships). It uses **Leaflet + OpenStreetMap** (free, no API key). When
Admin adds a new Doctor/Chemist in Master Data, there are now Latitude/Longitude fields —
the easiest way to get coordinates for a real place is to right-click it on Google Maps
and copy the numbers shown at the top of the menu.


## 5. Notes for your viva / defense
- Passwords are hashed with bcrypt before being stored.
- All authorization is enforced **server-side** in `middleware/auth.js` and inside each
  route (a Manager can only see/approve their own team's data; an MR can only see their
  own records) — not just hidden in the UI.
- JWT tokens are used for authentication; the token is sent as `Authorization: Bearer <token>`
  on every request (see `client/src/api/client.js`).
- Data rolls up the hierarchy purely through MongoDB queries filtered by `manager` /
  `user` fields — there's no separate reporting system.

## 6. What was intentionally left out (can be added later)
- AI automations (call summarization, fake-visit flagging, etc.)
- Samples & gifts tracking as a dedicated page (the data model supports it via
  `CallLog.samplesGiven`, but there's no separate UI screen for it yet)


## What's new in v8

Punch-in only at an Admin-set contact point with a 9:00 deadline (late / wrong place / missed days flagged red and shown to managers, history kept per day); product prices (Admin add and edit, applied everywhere); product-wise monthly targets per representative; text-based sales analytics with drill-down for Manager, Admin and MR; product-wise sample allocation with a hard limit on visits; camera capture for receipts; right-click coordinates on maps; MR area map. Details in `ai context/project-context.md` section 10.

After deploying, open Admin > Settings once and set the contact point location. Existing products get temporary starter prices automatically; change them in Master Data.

## What's new in v7

Added without changing existing data or requiring `npm install`:
GPS punch-in with Admin-set office, late marking and monthly attendance summary; leave balance and holidays; receipt photos, over-limit flags and km based claims; persistent notifications (optional email); audit log; targets vs achievement; sample stock; doctor A/B/C classification with visits-due; unplanned visits; manager comments and joint visits; Excel/PDF/CSV reports with filters; analytics charts; change/forgot password; reassign MR; offline queue and installable PWA; basic security hardening and a daily GPS retention job. See `ai context/project-context.md` section 9 and `DEPLOY.md`.

Run the backend unit tests with `cd server && npm test`.

## Important honest note
This code was written and syntax-checked (`node --check` on every backend file) and the
React app was **successfully built with `npm run build`** with zero errors — but it has
**not been tested against a live MongoDB database**, because this sandboxed environment
has no network access to MongoDB Atlas. Please run through the demo login → dashboard →
log a visit → approve as manager flow yourself after setup, and tell me about anything
that breaks — I'll fix it immediately.

## Team chat (Chatwoot) — merged in

One-to-one chat between MR / Manager / Admin from the **Messages** page, powered by Chatwoot.

1. Add these to `server/.env` (see `.env.example`): `CHATWOOT_BASE_URL`, `CHATWOOT_ACCOUNT_ID`, `CHATWOOT_API_ACCESS_TOKEN`, `CHATWOOT_INBOX_ID`.
2. In Chatwoot, point the inbox webhook to `https://<your-backend>/api/chat/webhook`.
3. Endpoints: `GET /api/chat/users`, `POST /api/chat/conversations`, `GET|POST /api/chat/conversations/:id/messages`.

## AI Assistant (n8n + Gemini)
`/assistant` is a stock- and territory-aware copilot for all roles. It answers from live MongoDB data (sample stock, visit gaps, expenses, monthly KPIs) and shows interactive widgets: tour plan (one-click request to the manager), inventory, CSV export and newsletter.
Set `N8N_WEBHOOK_URL`, `N8N_WEBHOOK_SECRET` and `AI_TOOLS_BASE_URL` in `server/.env` (see `server/.env.example`). The exact n8n nodes, tool configs and System Prompt are in [`docs/n8n-ai-assistant.md`](docs/n8n-ai-assistant.md).
