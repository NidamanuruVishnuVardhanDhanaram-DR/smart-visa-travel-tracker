# Product Requirements Document (PRD)
## VisaGuard — Smart Visa & Travel Document Tracker

**Version:** 1.0 (Phase 1)  
**Owner:** Product & Engineering  
**Target Stack:** React.js (Vite) • Node.js / Express.js • PostgreSQL (Neon) / SQLite fallback • Vercel

---

## 1. Problem Statement
International travelers routinely face avoidable travel disruptions and legal penalties due to:
1. Forgetting passport, visa, insurance, or vaccination expiration dates.
2. Scattered storage across emails, PDFs, and phone folders with no unified compliance status.
3. Missed renewal windows (including the international 6-month passport validity rule).
4. Lack of automated compliance reminders before departure or during active stays.
5. Difficulty tracking multi-country visas, entry types, stay duration caps, and Schengen 90/180-day limits.

---

## 2. Objectives
### Primary Objectives
- Provide **AES-256-GCM encrypted digital storage** for passports, visas, travel insurance, and vaccination records.
- Deliver **automated pre-expiry & renewal reminders** (90, 60, 30, 14, 7 days configurable).
- Track **visa validity, entry type (single/multiple), and max stay duration** to prevent overstay penalties.
- Provide a **centralized travel document compliance dashboard** with real-time status indicators.

### Secondary Objectives
- Support **multi-country travel history tracking** and visa usage linking.
- Generate **destination-specific compliance evaluations and downloadable checklists**.
- Support **email/SMS reminder preferences** (SMTP / SendGrid + in-app notification center).
- Maintain immutable **document renewal audit logs**.

---

## 3. Scope (Phase 1)
### In Scope
- Role-based User Registration & Login (`traveler` and `admin`)
- Encrypted Document Vault & File Upload (Passport, Visa, Travel Insurance, Vaccination)
- Real-time Expiry Tracking & 6-Month Passport Validity Compliance Checks
- Automated Reminder & Overstay Alert Engine (Vercel Schedules + On-Demand)
- Travel History, Visa Usage & Document Renewal Logs
- Destination Compliance Evaluator & Downloadable Checklist
- Admin Monitoring Panel (Users, Compliance CSV Report, Analytics KPIs, Support Queries)

### Out of Scope (Phase 1)
- Direct visa application submission to embassies
- Government immigration database API integration
- Automated visa approval processing
- Airline booking / PNR ingestion

---

## 4. Interconnected Application Pages (9 Pages)
1. **Login (`/login`)** — JWT-authenticated sign-in.
2. **Register (`/register`)** — Traveler registration and initial Admin bootstrap.
3. **Dashboard (`/dashboard`)** — KPI summary cards, active alerts banner, expiry watchlist, recent notifications.
4. **Document Vault (`/documents`)** — Filterable vault with encrypted ID reveal, attachment download, and renewal modal.
5. **Upload Document (`/documents/new`)** — Category-aware document entry & file upload (PDF/PNG/JPG/WEBP).
6. **Checklists & Rules (`/checklists`)** — Destination compliance checker (6-month rule, Schengen 90/180, insurance, vaccines) + `.txt` checklist download.
7. **Reminders & Alerts (`/reminders`)** — Custom lead-day preferences, email/SMS toggles, test email dispatch, notification history.
8. **Travel History (`/travel-history`)** — Log past/active/planned trips, link visas, detect overstay risk, view renewal logs.
9. **Profile & Support (`/profile`)** — Edit personal contact/home country, change password, submit queries to Admin.
10. **Admin Panel (`/admin`)** — Role-restricted KPI analytics, user management, CSV compliance export, batch reminder trigger, query resolution.

---

## 5. Key Performance Indicators (KPIs)
- **Registered Users & Active Users**
- **Total Documents Tracked** (broken down by type & health)
- **Reminder Delivery Success Rate (%)**
- **Compliance Alert Accuracy / Non-Expired Document Ratio**
- **User Engagement Rate (%)** (percentage of users actively tracking documents or trips)
