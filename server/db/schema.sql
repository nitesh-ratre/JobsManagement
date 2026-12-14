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
