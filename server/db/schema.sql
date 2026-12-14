DROP TABLE IF EXISTS jobs CASCADE;

CREATE TABLE jobs (
  id SERIAL PRIMARY KEY,
  company VARCHAR(255) NOT NULL,
  city VARCHAR(500),
  company_type VARCHAR(100),
  role_title VARCHAR(255),
  job_id VARCHAR(120),
  career_page_url TEXT,
  job_posting_url TEXT,
  source_referral VARCHAR(255),
  application_status VARCHAR(50) DEFAULT 'To Apply',
  priority VARCHAR(20) DEFAULT 'Medium',
  application_deadline DATE,
  date_applied DATE,
  last_followup DATE,
  next_followup DATE,
  recruiter_contact VARCHAR(255),
  contact_name VARCHAR(255),
  contact_email VARCHAR(255),
  current_stage VARCHAR(50) DEFAULT 'Not Started',
  interview_date DATE,
  interview_time TIME,
  interview_round VARCHAR(100),
  outcome VARCHAR(100),
  reapply_eligible_date DATE,
  key_requirements JSONB DEFAULT '[]'::jsonb,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(application_status);
CREATE INDEX IF NOT EXISTS idx_jobs_company ON jobs(company);
CREATE INDEX IF NOT EXISTS idx_jobs_priority ON jobs(priority);
CREATE INDEX IF NOT EXISTS idx_jobs_company_type ON jobs(company_type);
CREATE INDEX IF NOT EXISTS idx_jobs_date_applied ON jobs(date_applied);
CREATE INDEX IF NOT EXISTS idx_jobs_deadline ON jobs(application_deadline);

DROP TABLE IF EXISTS sent_emails CASCADE;
DROP TABLE IF EXISTS email_settings CASCADE;

CREATE TABLE email_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  gemini_api_key TEXT,
  gemini_model VARCHAR(100) DEFAULT 'gemini-3.5-flash-lite',
  gmail_user VARCHAR(255),
  gmail_app_password TEXT,
  sender_name VARCHAR(255),
  sender_profile TEXT,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE sent_emails (
  id SERIAL PRIMARY KEY,
  job_ref_id INTEGER REFERENCES jobs(id) ON DELETE SET NULL,
  company VARCHAR(255),
  role_title VARCHAR(255),
  recipient_email VARCHAR(255) NOT NULL,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  attachments JSONB DEFAULT '[]'::jsonb,
  message_id VARCHAR(255),
  sent_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sent_emails_job_ref ON sent_emails(job_ref_id);
