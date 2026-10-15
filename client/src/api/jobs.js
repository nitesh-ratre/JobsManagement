import axios from 'axios';

// Base API instance with proxy to backend /api
const api = axios.create({
  baseURL: '/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

export const STATUS_LIST = [
  'To Apply',
  'Applied',
  'In Progress',
  'Offer',
  'Rejected',
  'Withdrawn',
];

export const STATUS_COLORS = {
  'To Apply': 'default',
  'Applied': 'blue',
  'In Progress': 'orange',
  'Offer': 'green',
  'Rejected': 'red',
  'Withdrawn': 'default',
};

export const STATUS_HEX_COLORS = {
  'To Apply': '#8c8c8c',
  'Applied': '#1677ff',
  'In Progress': '#fa8c16',
  'Offer': '#52c41a',
  'Rejected': '#ff4d4f',
  'Withdrawn': '#bfbfbf',
};

export const PRIORITY_LIST = ['Low', 'Medium', 'High'];

export const PRIORITY_COLORS = {
  Low: 'default',
  Medium: 'blue',
  High: 'red',
};

export const COMPANY_TYPES = [
  'MNC',
  'Other / Product / Startup',
  'Product',
  'Service',
  'Startup',
  'Fintech',
  'E-commerce',
  'Consulting',
  'Other',
];

export const STAGES_LIST = [
  'Not Started',
  'Phone Screen',
  'Technical',
  'Onsite',
  'HR',
  'Final',
  'Application Submitted',
  'Online Assessment',
  'System Design Round',
  'Offer Extended',
  'Offer Accepted',
  'Rejected',
];

export const COMMON_CITIES = [
  'Bengaluru',
  'Hyderabad',
  'Pune',
  'Chennai',
  'Mumbai',
  'Delhi NCR',
  'Gurgaon',
  'Noida',
  'Kolkata',
  'Ahmedabad',
  'Remote',
];

/**
 * Map backend DB field names -> frontend field names
 * Backend columns: application_status, role_title, job_posting_url, source_referral,
 *   date_applied, last_followup, next_followup, recruiter_contact, interview_date, ...
 * Frontend uses: status, role, job_url, source, application_date, follow_up_date,
 *   contact_person, ...
 */
const mapBackendToFrontend = (job) => {
  if (!job) return job;
  return {
    ...job,
    // Map DB column names to frontend-friendly names
    status: job.application_status ?? job.status ?? 'To Apply',
    role: job.role_title ?? job.role ?? '',
    job_url: job.job_posting_url ?? job.job_url ?? '',
    source: job.source_referral ?? job.source ?? '',
    application_date: job.date_applied ?? job.application_date ?? null,
    follow_up_date: job.next_followup ?? job.follow_up_date ?? null,
    last_follow_up: job.last_followup ?? job.last_follow_up ?? null,
    contact_person: job.recruiter_contact ?? job.contact_person ?? '',
  };
};

/**
 * Map frontend field names -> backend DB column names for POST/PUT
 */
const mapFrontendToBackend = (data) => {
  if (!data) return data;
  const mapped = { ...data };

  // Map frontend -> backend column names
  if ('status' in mapped) {
    mapped.application_status = mapped.status;
    delete mapped.status;
  }
  if ('role' in mapped) {
    mapped.role_title = mapped.role;
    delete mapped.role;
  }
  if ('job_url' in mapped) {
    mapped.job_posting_url = mapped.job_url;
    delete mapped.job_url;
  }
  if ('source' in mapped) {
    mapped.source_referral = mapped.source;
    delete mapped.source;
  }
  if ('application_date' in mapped) {
    mapped.date_applied = mapped.application_date;
    delete mapped.application_date;
  }
  if ('follow_up_date' in mapped) {
    mapped.next_followup = mapped.follow_up_date;
    delete mapped.follow_up_date;
  }
  if ('last_follow_up' in mapped) {
    mapped.last_followup = mapped.last_follow_up;
    delete mapped.last_follow_up;
  }
  if ('contact_person' in mapped) {
    mapped.recruiter_contact = mapped.contact_person;
    delete mapped.contact_person;
  }

  // Remove frontend-only fields that don't exist in DB
  delete mapped.contact_email;
  delete mapped.salary;

  return mapped;
};

// Normalize response data: handles array directly or wrapped formats
const normalizeJobsData = (data) => {
  let arr;
  if (Array.isArray(data)) arr = data;
  else if (data && Array.isArray(data.data)) arr = data.data;
  else if (data && Array.isArray(data.jobs)) arr = data.jobs;
  else if (data && Array.isArray(data.rows)) arr = data.rows;
  else arr = [];
  return arr.map(mapBackendToFrontend);
};

/**
 * Fetch jobs with optional filtering/sorting query params
 */
export const getJobs = async (params = {}) => {
  try {
    const response = await api.get('/jobs', { params });
    return normalizeJobsData(response.data);
  } catch (error) {
    console.error('Error fetching jobs:', error);
    throw error;
  }
};

/**
 * Fetch a single job by ID
 */
export const getJobById = async (id) => {
  try {
    const response = await api.get(`/jobs/${id}`);
    const data = response.data;
    const job = data?.data ?? data?.job ?? data;
    return mapBackendToFrontend(job);
  } catch (error) {
    console.error(`Error fetching job ${id}:`, error);
    throw error;
  }
};

/**
 * Create a new job
 */
export const createJob = async (jobData) => {
  try {
    const payload = mapFrontendToBackend(jobData);
    const response = await api.post('/jobs', payload);
    return mapBackendToFrontend(response.data);
  } catch (error) {
    console.error('Error creating job:', error);
    throw error;
  }
};

/**
 * Update an existing job
 */
export const updateJob = async (id, jobData) => {
  try {
    const payload = mapFrontendToBackend(jobData);
    const response = await api.put(`/jobs/${id}`, payload);
    return mapBackendToFrontend(response.data);
  } catch (error) {
    console.error(`Error updating job ${id}:`, error);
    throw error;
  }
};

/**
 * Update just the status (for kanban drag-and-drop)
 */
export const updateJobStatus = async (id, status) => {
  try {
    const response = await api.patch(`/jobs/${id}/status`, { application_status: status });
    return mapBackendToFrontend(response.data);
  } catch (error) {
    console.error(`Error updating job status ${id}:`, error);
    throw error;
  }
};

/**
 * Delete a job by ID
 */
export const deleteJob = async (id) => {
  try {
    const response = await api.delete(`/jobs/${id}`);
    return response.data;
  } catch (error) {
    console.error(`Error deleting job ${id}:`, error);
    throw error;
  }
};

/**
 * Get dashboard statistics
 */
export const getStats = async () => {
  try {
    const response = await api.get('/jobs/stats');
    const raw = response.data;

    // Build statusDistribution from countByStatus
    const countByStatus = raw.countByStatus || {};
    const statusDistribution = Object.entries(countByStatus).map(([name, value]) => ({
      name,
      value,
      color: STATUS_HEX_COLORS[name] || '#1677ff',
    }));

    // Build jobsByCity from countByCity
    const countByCity = raw.countByCity || {};
    const jobsByCity = Object.entries(countByCity)
      .map(([city, count]) => ({ city, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    // Map recentlyApplied
    const recentActivity = (raw.recentlyApplied || []).map(mapBackendToFrontend);

    return {
      totalJobs: raw.totalJobs || 0,
      applied: countByStatus['Applied'] || 0,
      inProgress: countByStatus['In Progress'] || 0,
      offers: countByStatus['Offer'] || 0,
      rejected: countByStatus['Rejected'] || 0,
      toApply: countByStatus['To Apply'] || 0,
      withdrawn: countByStatus['Withdrawn'] || 0,
      statusDistribution,
      jobsByCity,
      recentActivity,
    };
  } catch (error) {
    console.error('Error fetching stats:', error);
    // Fallback: compute from all jobs
    try {
      const allJobs = await getJobs();
      return calculateStatsFromJobs(allJobs);
    } catch {
      return {
        totalJobs: 0,
        applied: 0,
        inProgress: 0,
        offers: 0,
        rejected: 0,
        toApply: 0,
        withdrawn: 0,
        statusDistribution: [],
        jobsByCity: [],
        recentActivity: [],
      };
    }
  }
};

export const calculateStatsFromJobs = (jobs = []) => {
  let applied = 0, inProgress = 0, offers = 0, rejected = 0, toApply = 0, withdrawn = 0;
  const cityMap = {};
  const statusMap = {};

  jobs.forEach((job) => {
    const status = job.status || 'To Apply';
    statusMap[status] = (statusMap[status] || 0) + 1;

    // Split multi-city
    const cities = (job.city || 'Unknown').split(',').map(c => c.trim()).filter(Boolean);
    cities.forEach((c) => {
      cityMap[c] = (cityMap[c] || 0) + 1;
    });

    const s = status.toLowerCase();
    if (s === 'applied') applied++;
    else if (s === 'in progress') inProgress++;
    else if (s === 'offer') offers++;
    else if (s === 'rejected') rejected++;
    else if (s === 'to apply') toApply++;
    else if (s === 'withdrawn') withdrawn++;
  });

  const statusDistribution = Object.entries(statusMap).map(([name, value]) => ({
    name,
    value,
    color: STATUS_HEX_COLORS[name] || '#1677ff',
  }));

  const jobsByCity = Object.entries(cityMap)
    .map(([city, count]) => ({ city, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  const recentActivity = [...jobs]
    .sort((a, b) => new Date(b.updated_at || 0) - new Date(a.updated_at || 0))
    .slice(0, 8);

  return {
    totalJobs: jobs.length,
    applied,
    inProgress,
    offers,
    rejected,
    toApply,
    withdrawn,
    statusDistribution,
    jobsByCity,
    recentActivity,
  };
};

export default api;
