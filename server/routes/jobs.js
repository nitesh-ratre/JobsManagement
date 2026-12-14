import { Router } from 'express';
import pool from '../db/pool.js';

const router = Router();
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

let contactColumnsReady = false;
async function ensureContactColumns() {
  if (contactColumnsReady) return;
  await pool.query(`
    ALTER TABLE jobs
      ADD COLUMN IF NOT EXISTS contact_name VARCHAR(255),
      ADD COLUMN IF NOT EXISTS contact_email VARCHAR(255)
  `);
  contactColumnsReady = true;
}

ensureContactColumns().catch((err) => {
  console.error('Failed to auto-migrate job contact columns:', err.message);
});

/**
 * Normalize key_requirements into a clean array of non-empty strings.
 */
const normalizeKeyRequirements = (raw) => {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw.map((item) => String(item ?? '').trim()).filter(Boolean);
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed.map((item) => String(item ?? '').trim()).filter(Boolean);
      }
    } catch {
      return trimmed
        .split(/\r?\n/)
        .map((line) => line.replace(/^[\s•\-*]+/, '').trim())
        .filter(Boolean);
    }
  }
  return [];
};

/**
 * GET /api/jobs/stats
 * Get dashboard statistics (counts by status, city, company type, priority, and recently applied jobs)
 * NOTE: Defined before /:id route so 'stats' is not matched as an ID.
 */
router.get('/stats', async (req, res, next) => {
  try {
    // 1. Total jobs & unique companies count
    const totalRes = await pool.query(`
      SELECT
        COUNT(*)::int AS total,
        COUNT(DISTINCT LOWER(TRIM(company)))::int AS total_companies
      FROM jobs
    `);
    const totalJobs = totalRes.rows[0]?.total || 0;
    const totalCompanies = totalRes.rows[0]?.total_companies || 0;

    // 2. Count by status
    const statusRes = await pool.query(`
      SELECT application_status, COUNT(*)::int as count
      FROM jobs
      GROUP BY application_status
    `);
    const countByStatus = {
      'To Apply': 0,
      'Looking for a Referral': 0,
      'Applied': 0,
      'In Progress': 0,
      'Rejected': 0,
      'Offer': 0,
      'Withdrawn': 0
    };
    statusRes.rows.forEach(r => {
      if (r.application_status) {
        countByStatus[r.application_status] = r.count;
      }
    });

    // 3. Count by company type
    const typeRes = await pool.query(`
      SELECT company_type, COUNT(*)::int as count
      FROM jobs
      WHERE company_type IS NOT NULL
      GROUP BY company_type
    `);
    const countByCompanyType = {};
    typeRes.rows.forEach(r => {
      countByCompanyType[r.company_type] = r.count;
    });

    // 4. Count by priority
    const priorityRes = await pool.query(`
      SELECT priority, COUNT(*)::int as count
      FROM jobs
      WHERE priority IS NOT NULL
      GROUP BY priority
    `);
    const countByPriority = {
      'Low': 0,
      'Medium': 0,
      'High': 0
    };
    priorityRes.rows.forEach(r => {
      if (r.priority) {
        countByPriority[r.priority] = r.count;
      }
    });

    // 5. Count by city (split multi-city entries like "Bengaluru, Hyderabad, Pune")
    const cityRes = await pool.query(`
      SELECT city
      FROM jobs
      WHERE city IS NOT NULL AND city != ''
    `);
    const countByCity = {};
    cityRes.rows.forEach(r => {
      const cities = r.city.split(',').map(c => c.trim()).filter(Boolean);
      cities.forEach(city => {
        countByCity[city] = (countByCity[city] || 0) + 1;
      });
    });

    // 6. Recently applied jobs (last 5 applied jobs)
    const recentRes = await pool.query(`
      SELECT *
      FROM jobs
      WHERE date_applied IS NOT NULL 
         OR application_status IN ('Applied', 'In Progress', 'Offer')
      ORDER BY 
        CASE WHEN date_applied IS NOT NULL THEN 0 ELSE 1 END,
        date_applied DESC NULLS LAST,
        updated_at DESC
      LIMIT 5
    `);
    const recentlyApplied = recentRes.rows;

    res.json({
      totalJobs,
      totalCompanies,
      countByStatus,
      countByCity,
      countByCompanyType,
      countByPriority,
      recentlyApplied
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/jobs
 * List all jobs with optional query filters (?status=, ?city=, ?company_type=, ?priority=, ?search=)
 */
router.get('/', async (req, res, next) => {
  try {
    await ensureContactColumns();
    const { status, city, company_type, priority, search, sortBy, order } = req.query;

    let queryStr = 'SELECT * FROM jobs WHERE 1=1';
    const params = [];

    if (status) {
      params.push(status);
      queryStr += ` AND application_status = $${params.length}`;
    }

    if (city) {
      params.push(`%${city}%`);
      queryStr += ` AND city ILIKE $${params.length}`;
    }

    if (company_type) {
      params.push(company_type);
      queryStr += ` AND company_type = $${params.length}`;
    }

    if (priority) {
      params.push(priority);
      queryStr += ` AND priority = $${params.length}`;
    }

    if (search) {
      params.push(`%${search}%`);
      const p = `$${params.length}`;
      queryStr += ` AND (
        company ILIKE ${p} OR
        role_title ILIKE ${p} OR
        job_id ILIKE ${p} OR
        city ILIKE ${p} OR
        notes ILIKE ${p} OR
        key_requirements::text ILIKE ${p} OR
        source_referral ILIKE ${p} OR
        recruiter_contact ILIKE ${p} OR
        contact_name ILIKE ${p} OR
        contact_email ILIKE ${p}
      )`;
    }

    // Supported sort columns
    const allowedSortFields = [
      'id', 'company', 'city', 'company_type', 'role_title', 'job_id',
      'application_status', 'priority', 'application_deadline', 'date_applied', 'created_at', 'updated_at'
    ];
    let sortColumn = 'created_at';
    let sortDirection = 'DESC';

    if (sortBy && allowedSortFields.includes(sortBy.toLowerCase())) {
      sortColumn = sortBy.toLowerCase();
      sortDirection = 'ASC';
    }
    if (order && (order.toUpperCase() === 'DESC' || order.toUpperCase() === 'ASC')) {
      sortDirection = order.toUpperCase();
    }

    queryStr += ` ORDER BY ${sortColumn} ${sortDirection}, id DESC`;

    const result = await pool.query(queryStr, params);
    res.json(result.rows);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/jobs/:id
 * Get single job by ID
 */
router.get('/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    const result = await pool.query('SELECT * FROM jobs WHERE id = $1', [id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Job not found' });
    }

    res.json(result.rows[0]);
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/jobs
 * Create a new job
 */
router.post('/', async (req, res, next) => {
  try {
    await ensureContactColumns();
    const {
      company,
      city = null,
      company_type = null,
      role_title = null,
      job_id = null,
      career_page_url = null,
      job_posting_url = null,
      source_referral = null,
      application_status = 'To Apply',
      priority = 'Medium',
      application_deadline = null,
      date_applied = null,
      last_followup = null,
      next_followup = null,
      recruiter_contact = null,
      contact_name = null,
      contact_email = null,
      current_stage = 'Not Started',
      interview_date = null,
      interview_time = null,
      interview_round = null,
      outcome = null,
      reapply_eligible_date = null,
      key_requirements = [],
      notes = null,
      sync_career_page = true
    } = req.body;

    if (!company || typeof company !== 'string' || company.trim() === '') {
      return res.status(400).json({ error: 'Company name is required' });
    }
    const cleanContactEmail =
      typeof contact_email === 'string' && contact_email.trim() !== ''
        ? contact_email.trim()
        : null;
    if (cleanContactEmail && !EMAIL_REGEX.test(cleanContactEmail)) {
      return res.status(400).json({ error: 'Enter a valid recipient email address' });
    }
    const cleanContactName =
      typeof contact_name === 'string' && contact_name.trim() !== ''
        ? contact_name.trim()
        : null;

    const insertQuery = `
      INSERT INTO jobs (
        company,
        city,
        company_type,
        role_title,
        job_id,
        career_page_url,
        job_posting_url,
        source_referral,
        application_status,
        priority,
        application_deadline,
        date_applied,
        last_followup,
        next_followup,
        recruiter_contact,
        contact_name,
        contact_email,
        current_stage,
        interview_date,
        interview_time,
        interview_round,
        outcome,
        reapply_eligible_date,
        key_requirements,
        notes
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24::jsonb, $25)
      RETURNING *
    `;

    const resolvedStatus = application_status || 'To Apply';
    const resolvedDateApplied =
      resolvedStatus === 'Applied' && !date_applied
        ? new Date().toISOString().slice(0, 10)
        : date_applied;
    const resolvedRequirements = JSON.stringify(
      normalizeKeyRequirements(key_requirements)
    );

    const values = [
      company.trim(),
      city,
      company_type,
      role_title,
      job_id,
      career_page_url,
      job_posting_url,
      source_referral,
      resolvedStatus,
      priority || 'Medium',
      application_deadline,
      resolvedDateApplied,
      last_followup,
      next_followup,
      recruiter_contact,
      cleanContactName,
      cleanContactEmail,
      current_stage || 'Not Started',
      interview_date,
      interview_time,
      interview_round,
      outcome,
      reapply_eligible_date,
      resolvedRequirements,
      notes
    ];

    const result = await pool.query(insertQuery, values);
    const created = result.rows[0];

    if (sync_career_page && career_page_url) {
      await pool.query(
        `UPDATE jobs SET career_page_url = $1, updated_at = NOW()
         WHERE LOWER(TRIM(company)) = LOWER(TRIM($2)) AND id != $3`,
        [career_page_url, company.trim(), created.id]
      );
    }

    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

/**
 * PUT /api/jobs/:id
 * Update an existing job
 */
router.put('/:id', async (req, res, next) => {
  try {
    await ensureContactColumns();
    const { id } = req.params;

    // Check existence
    const checkRes = await pool.query('SELECT * FROM jobs WHERE id = $1', [id]);
    if (checkRes.rows.length === 0) {
      return res.status(404).json({ error: 'Job not found' });
    }

    const existing = checkRes.rows[0];
    const {
      company = existing.company,
      city = existing.city,
      company_type = existing.company_type,
      role_title = existing.role_title,
      job_id = existing.job_id,
      career_page_url = existing.career_page_url,
      job_posting_url = existing.job_posting_url,
      source_referral = existing.source_referral,
      application_status = existing.application_status,
      priority = existing.priority,
      application_deadline = existing.application_deadline,
      date_applied = existing.date_applied,
      last_followup = existing.last_followup,
      next_followup = existing.next_followup,
      recruiter_contact = existing.recruiter_contact,
      contact_name = existing.contact_name,
      contact_email = existing.contact_email,
      current_stage = existing.current_stage,
      interview_date = existing.interview_date,
      interview_time = existing.interview_time,
      interview_round = existing.interview_round,
      outcome = existing.outcome,
      reapply_eligible_date = existing.reapply_eligible_date,
      key_requirements = existing.key_requirements,
      notes = existing.notes,
      sync_career_page = true
    } = req.body;

    if (!company || typeof company !== 'string' || company.trim() === '') {
      return res.status(400).json({ error: 'Company name is required' });
    }
    const cleanContactEmail =
      typeof contact_email === 'string' && contact_email.trim() !== ''
        ? contact_email.trim()
        : null;
    if (cleanContactEmail && !EMAIL_REGEX.test(cleanContactEmail)) {
      return res.status(400).json({ error: 'Enter a valid recipient email address' });
    }
    const cleanContactName =
      typeof contact_name === 'string' && contact_name.trim() !== ''
        ? contact_name.trim()
        : null;

    const updateQuery = `
      UPDATE jobs SET
        company = $1,
        city = $2,
        company_type = $3,
        role_title = $4,
        job_id = $5,
        career_page_url = $6,
        job_posting_url = $7,
        source_referral = $8,
        application_status = $9,
        priority = $10,
        application_deadline = $11,
        date_applied = $12,
        last_followup = $13,
        next_followup = $14,
        recruiter_contact = $15,
        contact_name = $16,
        contact_email = $17,
        current_stage = $18,
        interview_date = $19,
        interview_time = $20,
        interview_round = $21,
        outcome = $22,
        reapply_eligible_date = $23,
        key_requirements = $24::jsonb,
        notes = $25,
        updated_at = NOW()
      WHERE id = $26
      RETURNING *
    `;

    const resolvedDateApplied =
      application_status === 'Applied' &&
      existing.application_status !== 'Applied' &&
      !date_applied
        ? new Date().toISOString().slice(0, 10)
        : date_applied;
    const resolvedRequirements = JSON.stringify(
      normalizeKeyRequirements(key_requirements)
    );

    const values = [
      company.trim(),
      city,
      company_type,
      role_title,
      job_id,
      career_page_url,
      job_posting_url,
      source_referral,
      application_status,
      priority,
      application_deadline,
      resolvedDateApplied,
      last_followup,
      next_followup,
      recruiter_contact,
      cleanContactName,
      cleanContactEmail,
      current_stage,
      interview_date,
      interview_time,
      interview_round,
      outcome,
      reapply_eligible_date,
      resolvedRequirements,
      notes,
      id
    ];

    const result = await pool.query(updateQuery, values);
    const updated = result.rows[0];

    if (sync_career_page && career_page_url && career_page_url !== existing.career_page_url) {
      await pool.query(
        `UPDATE jobs SET career_page_url = $1, updated_at = NOW()
         WHERE LOWER(TRIM(company)) = LOWER(TRIM($2)) AND id != $3`,
        [career_page_url, company.trim(), updated.id]
      );
    }

    res.json(updated);
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/jobs/:id/status
 * Update just the application status (for kanban drag-and-drop)
 */
router.patch('/:id/status', async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status, application_status, date_applied } = req.body;
    const newStatus = status || application_status;

    if (!newStatus || typeof newStatus !== 'string') {
      return res.status(400).json({ error: 'Status is required' });
    }

    const trimmedStatus = newStatus.trim();
    const hasExplicitDateApplied = Object.prototype.hasOwnProperty.call(
      req.body,
      'date_applied'
    );

    const result = hasExplicitDateApplied
      ? await pool.query(
          `UPDATE jobs
           SET application_status = $1, date_applied = $2, updated_at = NOW()
           WHERE id = $3
           RETURNING *`,
          [trimmedStatus, date_applied || null, id]
        )
      : await pool.query(
          `UPDATE jobs
           SET application_status = $1,
               date_applied = CASE
                 WHEN $2::boolean AND (date_applied IS NULL OR application_status IN ('To Apply', 'Looking for a Referral'))
                   THEN CURRENT_DATE
                 ELSE date_applied
               END,
               updated_at = NOW()
           WHERE id = $3
           RETURNING *`,
          [trimmedStatus, trimmedStatus === 'Applied', id]
        );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Job not found' });
    }

    res.json(result.rows[0]);
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/jobs/:id
 * Delete job by ID
 */
router.delete('/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    const result = await pool.query('DELETE FROM jobs WHERE id = $1 RETURNING id', [id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Job not found' });
    }

    res.json({ message: 'Job deleted successfully', id: Number(id) });
  } catch (err) {
    next(err);
  }
});

export default router;
