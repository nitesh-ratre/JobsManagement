# Job Application Tracker

A modern, full-stack job application management system to track your job search across companies.

## Tech Stack

- **Frontend**: React + Vite + Tailwind CSS + Radix UI
- **Backend**: Express.js
- **Database**: Supabase (PostgreSQL)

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

Create `server/.env`:
```
DATABASE_URL=postgresql://postgres:Supabase%40123@db.kwwpafrzqjppqvkxkljr.supabase.co:5432/postgres
PORT=5000
```

### 3. Initialize Database & Seed Data

```bash
cd server
node db/seed.js
```

### 4. Run the App

```bash
# Terminal 1 - Backend
cd server
npm run dev

# Terminal 2 - Frontend
cd client
npm run dev
```

Frontend runs on `http://localhost:5173`, Backend on `http://localhost:5000`.

## Features

- 📊 Dashboard with application statistics and charts
- 📋 Advanced table view with sorting, filtering, and search
- 🗂️ Kanban board view organized by application status
- ✏️ Full CRUD — add, edit, delete applications
- 🔍 Multi-criteria filtering (city, company type, status, priority)
- 🌱 Pre-seeded with 177 companies across major Indian cities
