# JobTrack — Job Application & AI Outreach Management

A full-stack job application tracker and AI-assisted Gmail outreach workspace built to organize multiple roles per company, store structured role requirements, draft iterative outreach emails with Gemini AI, and send emails with attachments directly via Gmail SMTP.

---

## Features

### Application Tracking & Organization
- **Overview Dashboard (`/dashboard`)**: Live application metrics, status/city breakdowns, and an action radar highlighting upcoming interviews, approaching deadlines, and follow-ups due.
- **Multi-Role Company Grouping (`/applications`)**: Track multiple applied or saved roles under a single company with deterministic color-coded company cards and distinct role track badges, or switch to a flat **All Roles** view and export filtered views to CSV.
- **Color-Coded Kanban Board (`/kanban`)**: Manage applications across columns with eye-friendly column palettes (`To Apply`, `Looking for a Referral`, `Applied`, `In Progress`, `Offer`, `Rejected`, `Withdrawn`) and quick status transitions that automatically stamp **Date Applied** when moved to `Applied`.
- **Company & Role Context**: Save each company's **Career Page URL** (synced across sibling roles), per-role **Application Link**, **Job ID**, **Application Deadline** countdowns, and optional **Outreach Recipient** (`Person Name` & `Recipient Email`).
- **Collapsible Multi-Point Key Requirements**: Store JD bullet points per role (`JSONB`), paste multi-line requirement lists directly, insert new items after any numbered row without breaking ordering, and keep role requirements collapsed by default in the table view.

### AI Drafting, Gmail SMTP & Outreach Workspace
- **Dedicated Outreach Tab (`/outreach`)**: 3-pane workspace featuring a searchable company/role sidebar, distraction-free composer + inline Gemini refine dock, and a right-hand **Role Reference** & **Sent History** panel.
- **Elevated Split Studio Quick Compose**: Accessible directly from `/applications`, `/kanban`, or the header `Compose` button.
- **Gemini AI Iterative Copilot (`gemini-3.5-flash-lite`)**:
  - **Selectable Key Requirements**: Check or uncheck saved role requirements (`All / Clear`) to control which points Gemini weaves into drafts.
  - **Select / Unselect Email Type**: Optional toggleable presets (`Referral Request`, `Follow-up`, `Cold Outreach`, `Thank You`)—click an active chip again to clear for custom free-form prompts.
  - **Iterative Refinement & Draft History**: Refine drafts conversationally, use quick-refine chips (`Shorter`, `More formal`, `Weave selected reqs`, `Stronger CTA`), and switch between `v1 / v2 / ...` draft versions.
- **Gmail SMTP Sending & Multi-File Attachments**:
  - Send outreach directly through `smtp.gmail.com` using a Gmail App Password, auto-fill `To` from the role's saved recipient email, greet saved contact names personally, and optionally update **Last Follow-up** on send.
  - Attach **any file type** (up to **10 files / 15 MB total** per email); filenames and sizes are recorded in **Sent History**.
- **Interactive Sent History**: Browse sent emails filtered by **Role** or **All**, inspect full recipients/timestamps/bodies/attachments, copy emails, or click **Load into Editor** for follow-ups.

---

## Tech Stack

- **Frontend**: React 18, Vite 6, React Router, Tailwind CSS, Radix UI primitives, Lucide Icons, Recharts, Axios, Day.js
- **Backend**: Node.js, Express (`express.json` 25 MB limit for attachments), Nodemailer
- **AI**: Google Gemini API (`gemini-3.5-flash-lite` default with fallback support)
- **Database**: PostgreSQL (`pg`)

---

## Getting Started

### 1. Install Dependencies

```bash
# Backend
cd server
npm install

# Frontend
cd ../client
npm install
```

### 2. Configure Environment

Create `server/.env` based on [`server/.env.example`](server/.env.example):

```env
DATABASE_URL=postgresql://postgres:your_password@127.0.0.1:5432/jobs_management
PORT=5001

# Optional: can also be configured inside the app via Email & AI Settings
GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.5-flash-lite
GMAIL_USER=
GMAIL_APP_PASSWORD=
GMAIL_FROM_NAME=
```

> **Note:** Gmail SMTP requires a 16-character [Google App Password](https://myaccount.google.com/apppasswords) (with 2-Step Verification enabled), not your regular Google login password.

### 3. Initialize Database & Optional Seed Data

Apply the schema in `server/db/schema.sql` to your PostgreSQL database, or run the seed script from `server/`:

```bash
cd server
psql "$DATABASE_URL" -f db/schema.sql
# Optional: seed initial sample data
node db/seed.js
```

### 4. Run the Application

```bash
# Terminal 1 - Backend (http://localhost:5001)
cd server
npm run dev

# Terminal 2 - Frontend (http://localhost:5174)
cd client
npm run dev
```

Vite automatically proxies `/api` requests from `http://localhost:5174` to `http://localhost:5001` (configurable via `VITE_API_TARGET`).

---

## Project Structure

```text
JobsManagement/
├── client/
│   ├── src/
│   │   ├── api/
│   │   │   ├── email.js               # AI draft, SMTP send, attachment & history API helpers
│   │   │   └── jobs.js                # Job CRUD, stats, color themes & date/requirement helpers
│   │   ├── components/
│   │   │   ├── AttachmentPicker.jsx   # Multi-file attachment upload & pill strip
│   │   │   ├── Dashboard.jsx          # Overview charts & action radar
│   │   │   ├── EmailComposeModal.jsx  # Elevated Split Studio compose modal
│   │   │   ├── EmailSettingsDialog.jsx# Gemini API & Gmail SMTP configuration UI
│   │   │   ├── JobSheet.jsx           # Add/edit role sheet with key requirements & recipient fields
│   │   │   ├── JobsTable.jsx          # Company-grouped & table views with CSV export
│   │   │   ├── KanbanBoard.jsx        # Color-coded status pipeline board
│   │   │   ├── OutreachWorkspace.jsx  # Full-page 3-pane /outreach studio
│   │   │   └── SentHistoryList.jsx    # Expandable sent-email history & reuse controls
│   │   └── App.jsx
│   └── vite.config.js
└── server/
    ├── db/
    │   ├── pool.js                    # PostgreSQL pool & DATE string parser
    │   ├── schema.sql                 # jobs, email_settings, sent_emails schema
    │   └── seed.js
    ├── routes/
    │   ├── email.js                   # /api/email/* (settings, AI drafts, SMTP send, history)
    │   └── jobs.js                    # /api/jobs/* (stats, CRUD, status updates)
    ├── .env.example
    └── index.js
```

---

## API Overview

- **Jobs (`/api/jobs`)**:
  - `GET /api/jobs` — List applications with filtering (`status`, `city`, `company_type`, `priority`, `search`) and sorting
  - `GET /api/jobs/stats` — Aggregated counts and recent activity for the dashboard
  - `POST /api/jobs` — Create application (supports `key_requirements`, `contact_name`, `contact_email`, career page sync)
  - `PUT /api/jobs/:id` — Update application fields
  - `PATCH /api/jobs/:id/status` — Quick stage update (auto-sets `date_applied` when switching to `Applied`)
  - `DELETE /api/jobs/:id` — Delete application
- **Email & AI (`/api/email`)**:
  - `GET /api/email/settings` & `PUT /api/email/settings` — Read/save masked configuration and sender profile
  - `POST /api/email/test-ai` & `POST /api/email/test-smtp` — Verify Gemini API and Gmail SMTP connectivity
  - `POST /api/email/ai-draft` — Generate or iteratively refine outreach drafts using selected requirements and optional email type
  - `POST /api/email/send` — Deliver email + optional file attachments via Gmail SMTP and log in `sent_emails`
  - `GET /api/email/history` — Retrieve sent email logs (optionally filtered by `?jobId=`)
