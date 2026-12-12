# VisaGuard — Smart Visa & Travel Document Tracker

A full-stack travel compliance and document tracking platform built with **React.js (Vite)** in `frontend/` and **Node.js + Express.js** in `backend/`, configured for unified deployment on **Vercel Services** with **PostgreSQL** (and built-in SQLite fallback for local development).

## Key Features
- **Encrypted Document Vault:** AES-256-GCM encryption for passports, visas, travel insurance, and vaccination records with file attachment upload/download.
- **Automated Expiry & Overstay Reminders:** Configurable pre-expiry milestones (`90, 60, 30, 14, 7` days), 6-month passport rule warnings, active trip overstay alerts, and SMTP/SendGrid email delivery.
- **Destination Compliance & Checklists:** Evaluates stored documents against destination rules (including Schengen 90/180-day rolling calculation) and exports downloadable `.txt` checklists.
- **Travel History & Renewal Audit Logs:** Tracks past/active/planned trips, visa usage, and every document renewal.
- **Admin Monitoring Panel:** Role-based KPIs, user management, CSV compliance reports, batch reminder dispatch, and user query resolution.

## Project Structure
- `frontend/` — React SPA (9 interconnected pages)
- `backend/` — Express API, encryption utilities, compliance & reminder engines, automated tests
- `docs/` — [PRD.md](docs/PRD.md) and [TECHNICAL_ARCHITECTURE.md](docs/TECHNICAL_ARCHITECTURE.md)
- `vercel.json` — Vercel Services configuration + daily reminder schedule

## Local Development
1. Install dependencies:
   ```bash
   npm --prefix backend install
   npm --prefix frontend install
   ```
2. Configure environment variables (copy `backend/.env.example` to `backend/.env`). Without `DATABASE_URL`, the backend automatically uses local SQLite at `backend/data/visa-tracker.sqlite`.
3. Run backend and frontend in separate terminals:
   ```bash
   npm run dev:backend
   npm run dev:frontend
   ```
4. Run automated tests and production frontend build:
   ```bash
   npm run test:backend
   npm run build:frontend
   ```

## Deployment (Vercel + GitHub)
1. Push repository to GitHub (`main` branch).
2. Connect the repository to Vercel (reads root `vercel.json` for `frontend` + `backend` services).
3. Configure production environment variables in Vercel Project Settings:
   - `DATABASE_URL` (PostgreSQL connection string, e.g., Neon Postgres)
   - `JWT_SECRET` (random 32+ character secret)
   - `ENCRYPTION_KEY` (32+ character AES-256 key)
   - Optional: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` or `SENDGRID_API_KEY`, `CRON_SECRET`, `ADMIN_INVITE_KEY`
