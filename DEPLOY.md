# Deploying FieldForce

One server hosts both the API and the built client.

1. Build the client: `cd client && npm install && npm run build` (creates `client/dist`).
2. Configure `server/.env` (see `server/.env.example`). Use a long random `JWT_SECRET` and set `NODE_ENV=production`.
3. Start: `cd server && npm install && npm start`. The server serves `client/dist` and the API on the same port, and `/api/health` returns `{ ok: true }`.
4. Host on any Node host (Render, Railway, a VPS). Set the same environment variables there. In MongoDB Atlas, allow the host's IP (or 0.0.0.0/0 for a student project).
5. HTTPS is required for GPS and for installing the PWA on phones (most hosts provide it automatically).
6. Seeding is only for a fresh database: `cd server && npm run seed` (this clears existing data).

Notes
- Changing `JWT_SECRET` makes the Admin-viewable stored passwords unreadable until each user logs in again (it re-saves them on login) or the Admin sets a new password.
- Set the office location in Admin > Settings before representatives punch in.
