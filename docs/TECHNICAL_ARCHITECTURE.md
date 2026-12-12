# Technical Architecture — VisaGuard

## 1. Repository Layout
```text
visa/
├── frontend/                  # React 19 + Vite SPA
│   ├── src/
│   │   ├── api/client.js      # Authenticated fetch & file download helpers
│   │   ├── components/        # Layout, ProtectedRoute, ValidityBadge
│   │   ├── context/           # AuthContext (JWT session + unread count)
│   │   ├── pages/             # 9 interconnected application pages
│   │   └── styles/global.css  # Responsive design system
│   ├── vite.config.js         # Proxies /api -> http://localhost:5000 in dev
│   └── package.json
├── backend/                   # Node.js + Express 5 API
│   ├── server.js              # Express app factory & local/Vercel entrypoint
│   ├── src/
│   │   ├── config/env.js      # Environment variable configuration
│   │   ├── db/database.js     # Dual PostgreSQL (pg) + SQLite (node:sqlite) adapter
│   │   ├── middleware/auth.js # JWT verification & RBAC guards
│   │   ├── routes/            # auth, documents, checklists, reminders, trips, queries, admin, schedules
│   │   ├── services/          # complianceEngine, reminderEngine, emailService
│   │   └── utils/             # AES-256-GCM crypto & international compliance rules
│   ├── tests/app.test.js      # End-to-end & unit tests (node:test)
│   └── package.json
├── docs/
│   ├── PRD.md
│   └── TECHNICAL_ARCHITECTURE.md
├── vercel.json                # Vercel Services (frontend + backend) & daily schedule
└── README.md
```

---

## 2. Security & Data Protection
- **Authentication:** `bcryptjs` password hashing (10 salt rounds) + HS256 JWT tokens (`7d` expiry).
- **Role-Based Access Control (RBAC):** `requireAuth` validates JWT and user active status; `requireRole('admin')` enforces admin-only access on `/api/admin/*`.
- **Encryption at Rest:** Sensitive document identifiers (`passportNumber`, `visaNumber`, `policyNumber`, `batchNumber`) are encrypted using **AES-256-GCM** (`12-byte` random IV + authentication tag) before persistence. List endpoints only return masked values (e.g., `••••6543`); explicit decryption requires an authenticated owner request to `/api/documents/:id?reveal=true`.
- **HTTP Hardening:** `helmet` security headers, scoped CORS in production, Zod request schema validation, and attachment MIME/size enforcement (`PDF/PNG/JPG/WEBP <= 4 MB`).

---

## 3. Compliance & Reminder Engines
### Compliance Engine (`backend/src/services/complianceEngine.js`)
- Evaluates document validity windows (`expired`, `critical` <= 30d, `expiring_soon` <= 90d, `six_month_warning` <= 183d for passports, `valid`).
- Evaluates destination readiness against country-specific rules (passport minimum validity buffer beyond exit date, visa validity & max stay days, Schengen rolling 90/180-day stay counter, travel insurance, endemic vaccination rules).
- Evaluates active/planned trips for **overstay risk** against linked visa `expiry_date` and `max_stay_days`.

### Reminder Engine (`backend/src/services/reminderEngine.js`)
- Runs via:
  1. **Vercel Schedule** (`POST /api/schedules/dispatch-reminders` at `0 8 * * *` UTC, protected by `CRON_SECRET`).
  2. **On-Demand User Evaluation** (`POST /api/reminders/evaluate`) and **Sign-In Check**.
  3. **Admin Global Dispatch** (`POST /api/admin/reminders/dispatch`).
- Idempotent deduplication via `UNIQUE INDEX idx_notifications_dedupe ON notifications(user_id, milestone_key)`.
- Supports **SendGrid API** (`SENDGRID_API_KEY`) and **SMTP** (`nodemailer`) with explicit `logged_no_smtp` fallback status in the in-app Notification Center when email credentials are not configured.

---

## 4. Database Schema
Supports **PostgreSQL** (`DATABASE_URL`) in production and **built-in SQLite (`node:sqlite`)** for local development/testing:
- `users`
- `documents`
- `renewal_logs`
- `travel_history`
- `reminder_preferences`
- `notifications`
- `user_queries`
