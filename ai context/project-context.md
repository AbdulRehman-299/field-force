# FieldForce v2 — AI Project Context & Change Log

This document gives any AI assistant immediate, accurate context about the **FieldForce** MERN project, its architecture, design system, and all recent updates made during testing and refinement.

---

## 1. Project Overview

**FieldForce** is a Pharma Field Force Management System built with the **MERN stack**:

- **Backend (`server/`)**: Node.js + Express (`server/server.js`, default port `5000`) + MongoDB via Mongoose (`server/config/db.js`).
- **Frontend (`client/`)**: React 18 + Vite (`client/vite.config.js`, proxies `/api` to `http://localhost:5000`), React Router v6 (`react-router-dom`), TanStack React Query (`@tanstack/react-query`), Axios (`client/src/api/client.js`), Lucide React icons (`lucide-react`), and Leaflet (`leaflet` / `react-leaflet`) for Lahore territory maps.
- **Roles & Portals**:
  - **MR (`/mr`)**: Home dashboard, Tour Plan builder, Attendance (punch in/out + leave requests), Expenses.
  - **Manager (`/manager`)**: Team Dashboard, Approvals (Tour Plans, Expenses, Leaves), Team overview, Team Map.
  - **Admin (`/admin`)**: Admin Dashboard, Users management, Master Data (Doctors, Chemists, Products), Company Map (Lahore), Reports & Logs (with detail pages and CSV export).

### Authentication & Authorization
- JWT-based auth (`server/routes/auth.js`, `server/middleware/auth.js`).
- Token stored in `localStorage` under `ff_token`, sent via `Authorization: Bearer <token>` in `client/src/api/client.js`.
- Server-side role checks (`allowRoles(...)` and route-level ownership/manager checks) enforce that MRs only access their own records, Managers only access their assigned team's records, and Admins have company-wide access.

---

## 2. Design System & Theme (Do Not Alter)

- Defined in `client/src/styles/theme.css`.
- **Palette**: Sea Green (`--green-700: #087f5b`, `--green-500: #42b99a`), White (`#ffffff`), and Light Mint (`--mint-50: #f2faf7`, `--mint-100: #e7f5f0`, `--mint-200: #d3ede4`).
- **Typography**: `"Inter"` body font, `"Fraunces"` display font on login hero.
- **Core UI Patterns**:
  - `.page` + `PageHeader` (`client/src/components/ui.jsx`)
  - `.card`, `.card-head.ruled`, `.card-pad`, `.meta-row`, `.stat`
  - `.tabs` + `.tab[aria-selected="true"]` + `.count` (used in `MasterData.jsx`, `Approvals.jsx`, and `Reports.jsx`)
  - `.toolbar` with `.input-group.search` + `.select` + `.spacer`
  - `.table.stack-sm` (responsive table that stacks into cards on mobile `< 768px`)
  - `StatusChip` (`client/src/components/StatusChip.jsx`), `Avatar`, `TableEmpty`, `RowSkeleton`, `Modal`, `ConfirmDialog`, `Toast`.

---

## 3. Codebase Map

### Backend (`server/`)
- `server/server.js` — Express app entry point and route mounting (`/api/auth`, `/api/users`, `/api/contacts`, `/api/products`, `/api/tourplans`, `/api/calllogs`, `/api/attendance`, `/api/expenses`, `/api/leaves`, `/api/dashboard`).
- `server/config/db.js` — MongoDB connection.
- `server/middleware/auth.js` — `protect` and `allowRoles`.
- `server/models/`:
  - `User.js` (`name`, `email`, `password`, `role`, `manager`, `territory`, `employeeCode`, `isActive`)
  - `Doctor.js` (`name`, `type: Doctor|Chemist`, `specialty`, `clinicName`, `address`, `territory`, `latitude`, `longitude`, `createdBy`)
  - `Product.js` (`name`, `category`)
  - `TourPlan.js` (`user`, `month`, `entries[{ contact, date, visited }]`, `status`, `managerComment`)
  - `CallLog.js` (`user`, `contact`, `tourPlan`, `productsDiscussed[]`, `samplesGiven[{ product, quantity }]`, `notes`, `visitDate`)
  - `Expense.js` (`user`, `date`, `category`, `amount`, `description`, `status`, `managerComment`)
  - `Attendance.js` (`user`, `date`, `punchIn`, `punchOut`)
  - `LeaveRequest.js` (`user`, `fromDate`, `toDate`, `reason`, `status`, `managerComment`)
- `server/routes/`: `auth.js`, `users.js`, `contacts.js`, `products.js`, `tourplans.js`, `calllogs.js`, `attendance.js`, `expenses.js`, `leaves.js`, `dashboard.js`.

### Frontend (`client/src/`)
- `client/src/App.jsx` — All routes and portal navigation configs (`mrNav`, `managerNav`, `adminNav`).
- `client/src/components/Layout.jsx` — Sidebar, topbar, breadcrumbs, page search, notifications popover, profile menu, mobile bottom nav.
- `client/src/utils/format.js` — Shared formatting helpers (`initials`, `firstName`, `fmtDate`, `fmtCsvDate`, `fmtTime`, `fmtMoney`, `timeAgo`, `errMsg`, `startOfWeek`, `monthRangeLabel`, `fmtMonth`).
- `client/src/pages/mr/`:
  - `MrHome.jsx`
  - `TourPlan.jsx`
  - `MrPlanDetail.jsx`
  - `MrLogVisit.jsx`
  - `MrVisitDetail.jsx`
  - `Attendance.jsx`
  - `Expenses.jsx`
- `client/src/pages/manager/`:
  - `ManagerDashboard.jsx`
  - `Approvals.jsx`
  - `PlanDetail.jsx`
  - `ManagerExpenseDetail.jsx`
  - `Team.jsx`
  - `TeamMap.jsx`
- `client/src/pages/admin/`:
  - `AdminDashboard.jsx`
  - `Users.jsx`
  - `UserDetail.jsx`
  - `MasterData.jsx`
  - `ContactDetail.jsx`
  - `ProductDetail.jsx`
  - `CompanyMap.jsx`
  - `Reports.jsx`
  - `LogDetail.jsx`
  - `ExpenseDetail.jsx`

---

## 4. Changelog — Session Updates (Admin Reports & Logs + CSV Fixes)

### Issue 1: Reports & Logs UI lacked interactive tabs, clickable lists, and detail pages
**Previous Behavior:**
- `client/src/pages/admin/Reports.jsx` only rendered two summary cards (`Visit logs` and `Expense claims`) with record counts and CSV export buttons. Admins could not browse individual logs or expense reports or inspect their details.

**Updated Behavior:**
1. **Two Top-Level Options (`Logs` & `Reports`) in `client/src/pages/admin/Reports.jsx`**:
   - Added a `.tabs` switch at the top of the card with **Logs** (`ClipboardList` icon + count) and **Reports** (`Receipt` icon + count).
   - Active tab is synced with URL search params (`?tab=logs` / `?tab=reports`, defaulting to `logs`) so navigating back from a detail page preserves the selected tab.
   - Added `.toolbar` filtering:
     - **Logs tab**: Search by representative name, employee code, contact name, specialty, products, or notes, plus a representative filter dropdown.
     - **Reports tab**: Search by representative name, employee code, category, or description, plus a status filter dropdown (`All`, `Pending`, `Approved`, `Rejected`) and filtered totals summary.
   - Rendered full clickable tables (`.table.stack-sm`) for both Logs and Reports.

2. **In-App Detail Pages (Same-Tab SPA Navigation)**:
   - Clicking any row or `View` button navigates inside the same browser tab via React Router (`navigate(...)` / `<Link>`):
     - Visit Log detail route: `/admin/reports/logs/:id` -> `client/src/pages/admin/LogDetail.jsx`
     - Expense Report detail route: `/admin/reports/expenses/:id` -> `client/src/pages/admin/ExpenseDetail.jsx`
   - Registered both routes in `client/src/App.jsx` under `ProtectedRoute allow={["Admin"]}` inside `Layout`.
   - **`LogDetail.jsx`** displays: Visit date & time, Contact & location details (`name`, `type`, `specialty`, `clinicName`, `territory`, `address`), Products discussed (`name`, `category`), Samples given (`product`, `quantity`), Full discussion notes, Representative details (`name`, `email`, `employeeCode`, `territory`), and Record metadata (`visitDate`, `createdAt`, `_id`), with a **Back to Logs** link (`/admin/reports?tab=logs`).
   - **`ExpenseDetail.jsx`** displays: Claimed amount, Expense date, Category, Approval status (`StatusChip`), Full description, Manager comment, Representative details (`name`, `email`, `employeeCode`, `territory`), and Record metadata (`date`, `createdAt`, `updatedAt`, `_id`), with a **Back to Reports** link (`/admin/reports?tab=reports`).

### Issue 2: CSV Export Date Formatting & Representative / Expense Details
**Previous Behavior:**
- Dates used `new Date(...).toLocaleDateString()`, producing locale-dependent `MM/DD/YYYY` or `DD/MM/YYYY` strings that caused date ambiguity/formatting errors when opened in Excel.
- `expenses_report.csv` only included `Date`, `Rep`, `Category`, `Amount`, `Status` — missing representative details (`Employee Code`, `Territory`), `Description`, `Manager Comment`, and fallback handling when a user reference is missing.
- CSV blobs lacked a UTF-8 BOM (`\uFEFF`) and CRLF (`\r\n`) line endings, and cell newlines were unstripped.

**Updated Behavior:**
- Added `fmtCsvDate(d)` in `client/src/utils/format.js` (returns unambiguous local `YYYY-MM-DD` with invalid-date guards) and added an invalid-date guard to `fmtDate(d)`.
- Updated `toCSV` and `downloadCSV` in `client/src/pages/admin/Reports.jsx`:
  - Normalized embedded newlines in cell values to spaces and properly escaped double quotes.
  - Joined rows with `\r\n` and prepended UTF-8 BOM `"\uFEFF"` for clean Excel compatibility.
- Updated **`visits_report.csv`** columns:
  `Date`, `Time`, `Representative Name`, `Employee Code`, `Contact Name`, `Contact Type`, `Specialty`, `Territory`, `Products Discussed`, `Samples Given`, `Notes`.
- Updated **`expenses_report.csv`** columns:
  `Date`, `Representative Name`, `Employee Code`, `Territory`, `Category`, `Description`, `Amount (Rs.)`, `Status`, `Manager Comment`.
- Export buttons now export the currently filtered dataset in the active tab.

### Issue 3: Backend Population & Single-Record Endpoints
**Updated Files:**
- `server/routes/calllogs.js`:
  - Expanded `GET /api/calllogs` `.populate(...)` fields: `user` (`name employeeCode email territory`), `contact` (`name type specialty clinicName address territory`), `productsDiscussed` (`name category`), `samplesGiven.product` (`name category`).
  - Added `GET /api/calllogs/:id` with role-based access enforcement (`Admin`, `MR`, `Manager`).
- `server/routes/expenses.js`:
  - Expanded `GET /api/expenses` `.populate(...)` fields: `user` (`name employeeCode email territory`).
  - Added `GET /api/expenses/:id` with role-based access enforcement (`Admin`, `MR`, `Manager`).

---

## 5. Changelog — Session Updates (Users Detail, Master Data Details & Seed Cleanup)

### Issue 4: Admin Users Detail Page (`/admin/users/:id`)
- **Backend (`server/routes/users.js`)**:
  - Added `GET /api/users/:id` with role-based access enforcement (`Admin`, `Manager` for team/self, `MR` for self).
  - Returns `{ user, team, visits, expenses, attendance, leaves, tourPlans }`.
- **Frontend (`client/src/pages/admin/Users.jsx`, `client/src/pages/admin/UserDetail.jsx`, `client/src/App.jsx`)**:
  - Made every row in `Users.jsx` clickable (`View` button + row click) navigating in-app to `/admin/users/:id`.
  - Created `UserDetail.jsx` displaying KPI summary (`Total Visits`, `Expense Claims`, `Attendance Days`, `Leave Requests`), Profile & Assigned Area (`territory`, `role`, `employeeCode`, `manager`, `email`, `createdAt`), assigned team list (for Managers), and a tabbed activity card with **Visits**, **Expenses**, **Attendance**, and **Leaves** (with clickable visit/expense rows linking to `/admin/reports/logs/:id` and `/admin/reports/expenses/:id`).

### Issue 5: Admin Master Data Detail Pages (`/admin/master-data/contacts/:id` & `/admin/master-data/products/:id`)
- **Backend (`server/routes/contacts.js`, `server/routes/products.js`)**:
  - Added `GET /api/contacts/:id` returning `{ contact, visits }` (all call logs for that doctor/chemist).
  - Added `GET /api/products/:id` returning `{ product, visits }` (all call logs where the product was discussed or given as a sample).
- **Frontend (`client/src/pages/admin/MasterData.jsx`, `ContactDetail.jsx`, `ProductDetail.jsx`, `LahoreMap.jsx`, `App.jsx`)**:
  - Synced `MasterData.jsx` active tab (`Doctor` / `Chemist` / `Product`) with `?tab=` search params and made every row clickable (`View` button + row click).
  - Created `ContactDetail.jsx` showing Doctor/Chemist details, coordinates + embedded `LahoreMap` preview (added optional `center` & `zoom` props to `LahoreMap.jsx`), and full Visit History table.
  - Created `ProductDetail.jsx` showing Product summary (`Visits discussed`, `Samples distributed`, `category`) and all call reports mentioning that product.

### Issue 6: Database Seed Cleanup & Realistic Multi-MR Data (`server/seed.js`)
- Previously `server/seed.js` only cleared `User`, `Doctor`, and `Product`, leaving orphaned `CallLog`, `Expense`, `TourPlan`, `Attendance`, and `LeaveRequest` documents (which showed `"Unknown Representative"` / `"Unknown Contact"` when re-seeded), and only seeded 2 MRs with no activity records.
- Updated `server/seed.js` to clear all 8 collections (`User`, `Doctor`, `Product`, `TourPlan`, `CallLog`, `Expense`, `Attendance`, `LeaveRequest`), keep the Admin, Manager, and original 2 MRs (`Sarah Chen`, `Usman Tariq`), add 3 additional MRs (`Ayesha Siddiqui`, `Hamza Malik`, `Zainab Noor` — 5 MRs total), and populate realistic Tour Plans, Call Logs, Expenses, Attendance records, and Leave Requests across Lahore territories.
- Note: Running `1-seed-database.bat` (or `npm run seed` inside `server/`) from a whitelisted IP applies this clean database state.

---

## 6. Changelog — Session Updates (MR Notifications, Tour Plan Restrictions, Attendance History & Manager Detail Pages)

### Issue 7: MR Notifications Sync & Dismiss (`client/src/components/Layout.jsx`, `Attendance.jsx`, `MrHome.jsx`, `Expenses.jsx`, `TourPlan.jsx`)
- Fixed query invalidation after MR mutations: `Attendance.jsx` (`punchIn` / `punchOut`), `MrHome.jsx` (`punchIn`), `Expenses.jsx` (`createExpense`), and `TourPlan.jsx` (`createPlan`, `submitPlan`) now invalidate `["dashboard-mr"]` (and `["attendance-today"]` / `["attendance-mine"]`), so `"You haven't punched in today"` disappears immediately after punching in anywhere.
- Added per-notification `×` dismiss buttons and a `"Clear all"` button inside the bell popover in `Layout.jsx`. Dismissed state is kept in browser `sessionStorage` keyed by `user.id` (nothing is stored in MongoDB).

### Issue 8: Tour Plan Past-Date & Territory Restrictions (`client/src/pages/mr/TourPlan.jsx`, `server/routes/tourplans.js`, `server/routes/calllogs.js`)
- **Past Dates Blocked**:
  - Added `min={currentMonth}` on Month input and `min={todayStr}` on Visit date input in `TourPlan.jsx`, plus validation in `addEntry()` and `saveDraft()`.
  - Added server-side validation in `POST /api/tourplans` and `PUT /api/tourplans/:id` (for drafts/submissions, while keeping `visited` updates on `Approved` plans intact) rejecting past months or past entry dates with HTTP `400`.
- **Territory Restriction**:
  - Map uses **Leaflet + OpenStreetMap** (`client/src/components/LahoreMap.jsx`, no external API key). Territory assignment works by matching `User.territory` (supports multiple areas separated by `&`, `,`, `/`, `;`, e.g., `"Gulberg & Model Town"`) against `Doctor.territory` (e.g., `"Gulberg"`, `"Model Town"`).
  - `TourPlan.jsx` filters the Doctor/Chemist dropdown to locations inside the MR's assigned territory.
  - `server/routes/tourplans.js` (`POST`, `PUT`) and `server/routes/calllogs.js` (`POST`) enforce territory membership server-side.

### Issue 9: Attendance Day Rollover & MR Attendance History (`server/routes/attendance.js`, `server/routes/dashboard.js`, `client/src/pages/mr/Attendance.jsx`)
- Fixed `todayStr()` in `server/routes/attendance.js` and `server/routes/dashboard.js` (and `seed.js`) to use local calendar `YYYY-MM-DD` instead of UTC `.toISOString().slice(0, 10)` so attendance resets cleanly at local midnight.
- Added `GET /api/attendance/mine` (MR only) and a **My attendance history** table on `client/src/pages/mr/Attendance.jsx` showing past & current days (`Date`, `Punch in`, `Punch out`, `Time worked`, `Status`).

### Issue 10: Manager Tour Plan & Expense Detail Pages (`client/src/pages/manager/`, `server/routes/tourplans.js`, `client/src/App.jsx`)
- Added `GET /api/tourplans/:id` in `server/routes/tourplans.js` with role-based access enforcement.
- Created `client/src/pages/manager/PlanDetail.jsx` (`/manager/approvals/plans/:id`) showing all planned visits, representative details, completion count, and Approve/Reject actions with optional manager comment.
- Created `client/src/pages/manager/ManagerExpenseDetail.jsx` (`/manager/approvals/expenses/:id`) showing full expense claim details, representative details, and Approve/Reject actions with optional manager comment.
- Made Tour Plan and Expense rows clickable in `Approvals.jsx` (with `?tab=` sync) and `ManagerDashboard.jsx`.

---

## 7. Changelog — Session Updates (MR All-Month Visit History, Tour Plan & Visit Detail Pages)

### Issue 11: MR All-Month Visit History & Tour Plan / Visit Detail Pages
- **Backend (`server/models/CallLog.js`, `server/routes/calllogs.js`)**:
  - Added optional `tourPlan` ref to `CallLog` schema and populated `tourPlan` (`month status managerComment`) in `GET /api/calllogs` and `GET /api/calllogs/:id`, plus saved `tourPlan` in `POST /api/calllogs`.
- **Tour Plan Detail Page (`client/src/pages/mr/MrPlanDetail.jsx`, `client/src/pages/mr/TourPlan.jsx`)**:
  - Made every tour plan row across all months in `TourPlan.jsx` clickable (opens `/mr/plan/:id`).
  - Created `MrPlanDetail.jsx` displaying all planned visits in that tour plan, completion progress, and the **Manager Comment** (`plan.managerComment`) if passed by the manager.
- **Visit Detail & Log Visit Pages (`client/src/pages/mr/MrVisitDetail.jsx`, `client/src/pages/mr/MrLogVisit.jsx`, `client/src/pages/mr/MrHome.jsx`, `client/src/App.jsx`)**:
  - Removed the inline submit modal from `MrHome.jsx`. Clicking a planned visit (`Log visit` or `View`) now navigates in-app to `/mr/visits/new` (`MrLogVisit.jsx` — showing contact details, planned date, manager comment, and the visit submission form) or `/mr/visits/:id` (`MrVisitDetail.jsx` — showing full logged visit details, products, samples, notes, and associated manager comment).
  - Added **All Visit History** card to `MrHome.jsx` displaying all logged visits across all months till date with search and month filter dropdown, with clickable rows opening `/mr/visits/:id`.




---

## 8. Changelog — Session Updates (Tour Plan click flow & manager comment placement)

### Issue 12: Manager comment must show only inside the detail page; clicks must open detail pages
- `client/src/pages/mr/TourPlan.jsx`: removed the manager comment shown under the status chip in the plans list; the month cell is now a real `<Link>` to `/mr/plan/:id` (row click still works).
- `client/src/pages/mr/MrHome.jsx`: removed the "Manager comment" alert above the planned visits list. The comment is now shown only inside `MrPlanDetail.jsx`, `MrLogVisit.jsx` and `MrVisitDetail.jsx`.
- `client/src/App.jsx`: the catch-all route no longer silently redirects to Home; it shows a "Page not found" screen with the wrong path, so an unmatched URL is visible instead of looking like Home opened.
- Flow verified in a browser against a mock API: plan row -> `/mr/plan/:id` (details + comment inside), Log visit -> `/mr/visits/new?...` with Submit visit report -> `/mr/visits/:id`.

### Issue 13: Quantity sold, silent GPS verification, manager visit review, location picker
- `CallLog` model: `productsSold[{product, quantity}]`, `latitude`, `longitude`, `distanceMeters`, `verification` (Verified/Flagged/Rejected), `flagReason`, `rejectReason`, `rejectedAt`. Old logs without `verification` are treated as Verified.
- `server/utils/geo.js`: Haversine + `VISIT_RADIUS_METERS` (200, env `VISIT_RADIUS_METERS` overrides).
- `POST /calllogs`: compares submitted GPS with the contact's registered location. Over 200 m, or no GPS -> `Flagged`.
- `PUT /calllogs/:id/reject` (Manager, own team): marks the visit Rejected with a reason and sets the matching plan entry `visited=false`, so it returns to the MR's panel. Rejected visits are excluded from dashboard visit counts.
- MR `MrLogVisit.jsx`: quantity box per selected product; location is captured silently on submit (never shown to the MR). `MrVisitDetail.jsx` shows quantities and a rejection notice with the reason.
- Manager: new `/manager/visits` page (`ManagerVisits.jsx`) with light-red Flagged rows, View on map (`VisitMapModal.jsx`: red = contact, blue = rep) and Reject. Bell notification "N flagged visits to review".
- Admin Master Data: `LocationPicker.jsx` (click map, drag pin, place search via OpenStreetMap Nominatim, "Use my current location") replaces the right-click tip.

### Issue 14: Admin password reset
- `UserDetail.jsx`: Password card. Passwords are bcrypt-hashed so they cannot be shown; Admin sets or generates a new one (shown once). Uses existing `PUT /users/:id`.

### Issue 15: Admin sees current password
- `server/utils/secret.js` AES-256-GCM (key from JWT_SECRET). `User.passwordCipher` (select:false) set on create, password reset, seed, and backfilled on first login. `GET /users/:id` returns `currentPassword` to Admin only. Login still uses the bcrypt hash. `UserDetail.jsx` shows it with Show/Hide in the profile card.

---

## 9. Changelog — v7 (non-AI feature batch; no reseed, no new npm packages)

All additions are backward compatible: every new model field has a default, existing data is untouched, `npm install` is not needed. AI features (call summary, next-visit suggestion, digest, RAG assistant, route planner, AI insights) are intentionally postponed.

### Backend
- New models: `Settings` (singleton, auto-created), `Notification`, `AuditLog`, `Target` (user+month), `SampleStock` (user+product). New fields: `Expense.receiptImage/distanceKm/overLimit/limitNote`, `Doctor.classification` (A/B/C), `CallLog.unplanned/jointVisit/comments[]`, `Attendance.punchInLatitude/Longitude/DistanceMeters/late`.
- New utils: `settings.js`, `audit.js` (never throws), `notify.js` (in-app + optional email when `SMTP_HOST` is set and `nodemailer` is installed), `password.js` (min 8, letter + number), `dates.js`, `visitCheck.js` (pure verify logic reused by calllogs), `retention.js` (daily; clears GPS older than `RETENTION_DAYS`, default 365, 0 disables), `security.js` (headers + in-house rate limiter).
- New routes: `/api/settings` (GET all roles, PUT Admin), `/api/notifications`, `/api/audit` (Admin), `/api/targets`, `/api/stock`, `/api/dashboard/analytics`, `/api/contacts/due`, `/api/attendance/summary`, `/api/leaves/balance`, `/api/auth/change-password`, `/api/auth/forgot`, `/api/calllogs/:id/comment` and `/joint`.
- Punch-in now requires GPS within `Settings.punchInRadiusMeters` of the office (when `enforcePunchIn`), records distance and marks late after `lateAfter`.
- Notifications + audit entries on: plan submit/decision, expense create/decision, leave create/decision, visit flag/reject/comment, user create/update/delete, settings update, password reset requests.
- Expenses: over-limit flag from Settings, km x `ratePerKm` auto-amount, receipt as base64 image (JSON limit 12 MB; list endpoint omits images).
- Leaves: yearly quota check; balance endpoint.
- `PUT /users/:id` strips `_id` / `passwordCipher`, enforces password policy, audits manager/territory reassignment.
- `server.js`: security headers, rate limit on login (40/15 min) and forgot (5/15 min), serves `client/dist` when `NODE_ENV=production`, `/api/health`, retention job. `npm test` runs `server/tests/core.test.js`.

### Frontend
- New pages: Admin Settings, Audit Log, shared Profile (change password), Targets and stock (Manager + Admin), Analytics (Manager + Admin, reuses SVG `BarChart`).
- Login: Forgot password. Layout: stored notifications merged into the bell (mark read), My profile menu item, offline queue sync.
- MR: Home (monthly target progress, visits due, Log unplanned visit), Attendance (GPS punch-in, monthly summary, leave balance, holidays, Late badge), Expenses (receipt photo, km calculator, limit hint, Over limit badge), Log Visit (samples with stock hint, last visit, class, draft autosave, unplanned contact picker, offline queue), Tour Plan (duplicate check, last-visit hint, visits-due, draft kept across refresh).
- Manager Visits: search, pagination, comment, joint visit toggle. Reports: date range, territory filter, CSV / Excel (hand-written xlsx) / PDF (print dialog), pagination. Users: pagination. UserDetail: Reassign card. MasterData: doctor classification.
- PWA: `manifest.webmanifest`, `sw.js` (app shell only, API never cached), 192/512 icons.
- Offline queue (`utils/offlineQueue.js`): punch-in, visit submit and plain expense claims are replayed when back online.

### Operational notes
- Punch-in geofence is ON by default and the default office is Lahore (31.515285, 74.3456917). Set the real office in Admin > Settings ("Use my current location") or untick the requirement before testing from home.
- Tested with a mock API in a browser, node unit tests and import checks; not tested against a live MongoDB in the sandbox.
