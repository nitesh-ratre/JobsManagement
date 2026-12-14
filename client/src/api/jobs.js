import axios from 'axios';
import dayjs from 'dayjs';

const api = axios.create({
  baseURL: '/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

export const STATUS_LIST = [
  'To Apply',
  'Looking for a Referral',
  'Applied',
  'In Progress',
  'Offer',
  'Rejected',
  'Withdrawn',
];

export const STATUS_BADGE_VARIANT = {
  'To Apply': 'neutral',
  'Looking for a Referral': 'referral',
  Applied: 'info',
  'In Progress': 'warning',
  Offer: 'success',
  Rejected: 'destructive',
  Withdrawn: 'neutral',
};

export const STATUS_HEX_COLORS = {
  'To Apply': '#71717a',
  'Looking for a Referral': '#7c3aed',
  Applied: '#2563eb',
  'In Progress': '#d97706',
  Offer: '#059669',
  Rejected: '#dc2626',
  Withdrawn: '#a1a1aa',
};

export const PRIORITY_LIST = ['Low', 'Medium', 'High'];

export const PRIORITY_BADGE_VARIANT = {
  Low: 'neutral',
  Medium: 'info',
  High: 'high',
};

const COMPANY_PALETTE = [
  {
    headerBg: 'bg-blue-50/55',
    avatarBg: 'bg-blue-100',
    avatarText: 'text-blue-800',
    border: 'border-blue-200/70',
    accentDot: 'bg-blue-500',
  },
  {
    headerBg: 'bg-emerald-50/55',
    avatarBg: 'bg-emerald-100',
    avatarText: 'text-emerald-800',
    border: 'border-emerald-200/70',
    accentDot: 'bg-emerald-500',
  },
  {
    headerBg: 'bg-violet-50/55',
    avatarBg: 'bg-violet-100',
    avatarText: 'text-violet-800',
    border: 'border-violet-200/70',
    accentDot: 'bg-violet-500',
  },
  {
    headerBg: 'bg-amber-50/55',
    avatarBg: 'bg-amber-100',
    avatarText: 'text-amber-900',
    border: 'border-amber-200/70',
    accentDot: 'bg-amber-500',
  },
  {
    headerBg: 'bg-teal-50/55',
    avatarBg: 'bg-teal-100',
    avatarText: 'text-teal-800',
    border: 'border-teal-200/70',
    accentDot: 'bg-teal-500',
  },
  {
    headerBg: 'bg-rose-50/55',
    avatarBg: 'bg-rose-100',
    avatarText: 'text-rose-800',
    border: 'border-rose-200/70',
    accentDot: 'bg-rose-500',
  },
];

const ROLE_PALETTE = [
  {
    pill: 'border-sky-200 bg-sky-50 text-sky-900',
    rowBg: 'bg-sky-50/25 hover:bg-sky-50/55',
    dot: 'bg-sky-500',
  },
  {
    pill: 'border-violet-200 bg-violet-50 text-violet-900',
    rowBg: 'bg-violet-50/25 hover:bg-violet-50/55',
    dot: 'bg-violet-500',
  },
  {
    pill: 'border-indigo-200 bg-indigo-50 text-indigo-900',
    rowBg: 'bg-indigo-50/25 hover:bg-indigo-50/55',
    dot: 'bg-indigo-500',
  },
  {
    pill: 'border-teal-200 bg-teal-50 text-teal-900',
    rowBg: 'bg-teal-50/25 hover:bg-teal-50/55',
    dot: 'bg-teal-500',
  },
  {
    pill: 'border-amber-200 bg-amber-50 text-amber-900',
    rowBg: 'bg-amber-50/25 hover:bg-amber-50/55',
    dot: 'bg-amber-500',
  },
  {
    pill: 'border-rose-200 bg-rose-50 text-rose-900',
    rowBg: 'bg-rose-50/25 hover:bg-rose-50/55',
    dot: 'bg-rose-500',
  },
];

const hashText = (str = '') => {
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  return hash;
};

/**
 * Deterministic accessible color theme per company.
 */
export const getCompanyTheme = (companyName = '', fallbackIndex = 0) => {
  const clean = String(companyName || '').trim().toLowerCase();
  const idx = clean ? hashText(clean) % COMPANY_PALETTE.length : fallbackIndex % COMPANY_PALETTE.length;
  return COMPANY_PALETTE[idx];
};

/**
 * Assign visually distinct company themes across a list of company groups.
 */
export const assignCompanyThemes = (groups = []) => {
  const used = new Set();
  return groups.map((group, idx) => {
    const clean = String(group?.company || '').trim().toLowerCase();
    let paletteIdx = clean ? hashText(clean) % COMPANY_PALETTE.length : idx % COMPANY_PALETTE.length;
    if (used.size >= COMPANY_PALETTE.length) used.clear();
    let attempts = 0;
    while (used.has(paletteIdx) && attempts < COMPANY_PALETTE.length) {
      paletteIdx = (paletteIdx + 1) % COMPANY_PALETTE.length;
      attempts += 1;
    }
    used.add(paletteIdx);
    return COMPANY_PALETTE[paletteIdx];
  });
};

/**
 * Compute 2-letter monogram initials for a company name.
 */
export const getCompanyInitials = (companyName = '') => {
  const words = String(companyName || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'CO';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
};

/**
 * Distinct accessible color theme for roles inside a company.
 * Maps common engineering/product tracks deterministically and separates siblings by index.
 */
export const getRoleTheme = (roleTitle = '', indexInCompany = 0) => {
  const r = String(roleTitle || '').trim().toLowerCase();
  if (!r) {
    return {
      pill: 'border-zinc-200 bg-zinc-100/80 text-zinc-700',
      rowBg: 'bg-background hover:bg-zinc-50/80',
      dot: 'bg-zinc-400',
    };
  }
  if (/(front\s*end|ui|react|angular|vue|web)/.test(r)) return ROLE_PALETTE[0];
  if (/(back\s*end|api|node|java|spring|python|go|distributed)/.test(r)) return ROLE_PALETTE[1];
  if (/(full\s*stack|sde|software|swe)/.test(r)) return ROLE_PALETTE[2];
  if (/(data|ml|ai|analytics|scientist)/.test(r)) return ROLE_PALETTE[3];
  if (/(devops|sre|cloud|infra|platform|security)/.test(r)) return ROLE_PALETTE[4];
  if (/(mobile|android|ios|flutter|react native)/.test(r)) return ROLE_PALETTE[5];

  const idx = (hashText(r) + indexInCompany) % ROLE_PALETTE.length;
  return ROLE_PALETTE[idx];
};

/**
 * Assign visually distinct role themes across sibling roles in the same company.
 */
export const assignRoleThemes = (roles = []) => {
  const usedIndices = new Set();
  return roles.map((roleObj, idx) => {
    const roleText = roleObj?.role || roleObj?.role_title || '';
    const baseTheme = getRoleTheme(roleText, idx);
    if (!String(roleText).trim()) return baseTheme;

    let paletteIdx = ROLE_PALETTE.indexOf(baseTheme);
    if (paletteIdx === -1) return baseTheme;

    let attempts = 0;
    while (usedIndices.has(paletteIdx) && attempts < ROLE_PALETTE.length) {
      paletteIdx = (paletteIdx + 1) % ROLE_PALETTE.length;
      attempts += 1;
    }
    usedIndices.add(paletteIdx);
    return ROLE_PALETTE[paletteIdx];
  });
};

export const COMPANY_TYPES = [
  'MNC',
  'Product',
  'Startup',
  'Service',
  'Fintech',
  'E-commerce',
  'Consulting',
  'Other',
];

export const STAGES_LIST = [
  'Not Started',
  'Looking for a Referral',
  'Application Submitted',
  'Recruiter Screen',
  'Online Assessment',
  'Technical Round 1',
  'Technical Round 2',
  'System Design',
  'Hiring Manager',
  'HR / Culture Fit',
  'Final Round',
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
 * Format a backend DATE/ISO value as a local YYYY-MM-DD string for <input type="date"> and comparisons.
 */
export const formatDateInput = (val) => {
  if (!val) return '';
  const str = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  const parsed = dayjs(val);
  return parsed.isValid() ? parsed.format('YYYY-MM-DD') : '';
};

/**
 * Return today's local calendar date in YYYY-MM-DD format.
 */
export const getTodayDateInput = () => dayjs().format('YYYY-MM-DD');

/**
 * Format a date string cleanly in local time without UTC-midnight off-by-one shifts.
 */
export const formatDisplayDate = (val) => {
  if (!val) return null;
  const str = String(val).trim();
  const parsed = dayjs(val);
  if (!parsed.isValid()) return str;
  return parsed.toDate().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

/**
 * Compute countdown metadata for an application deadline (YYYY-MM-DD).
 */
export const getDeadlineMeta = (val) => {
  if (!val) return null;
  const parsed = dayjs(val).startOf('day');
  if (!parsed.isValid()) return null;
  const today = dayjs().startOf('day');
  const daysDiff = parsed.diff(today, 'day');

  if (daysDiff < 0) {
    return {
      daysDiff,
      label: `Closed ${Math.abs(daysDiff)}d ago`,
      variant: 'destructive',
    };
  }
  if (daysDiff === 0) {
    return { daysDiff, label: 'Closes today', variant: 'destructive' };
  }
  if (daysDiff <= 3) {
    return { daysDiff, label: `${daysDiff}d left`, variant: 'warning' };
  }
  if (daysDiff <= 7) {
    return { daysDiff, label: `${daysDiff}d left`, variant: 'info' };
  }
  return {
    daysDiff,
    label: formatDisplayDate(val),
    variant: 'neutral',
  };
};

/**
 * Normalize key_requirements into a clean array of non-empty bullet point strings.
 */
export const normalizeKeyRequirements = (val) => {
  if (!val) return [];
  if (Array.isArray(val)) {
    return val.map((item) => String(item ?? '').trim()).filter(Boolean);
  }
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return [];
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed.map((item) => String(item ?? '').trim()).filter(Boolean);
      }
    } catch {
      return parseRequirementText(trimmed);
    }
  }
  return [];
};

/**
 * Parse pasted/multi-line bullet text into distinct requirement strings.
 */
export const parseRequirementText = (raw = '') =>
  String(raw || '')
    .split(/\r?\n/)
    .map((line) =>
      line
        .replace(/^\s*(?:[\u2022\u2023\u25E6\u2043\u2219•\-*]|\d+[.)])\s*/, '')
        .trim()
    )
    .filter(Boolean);

/**
 * Allow only http: and https: external links to prevent javascript:/data: URI execution.
 */
export const safeExternalUrl = (raw) => {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
      ? parsed.href
      : null;
  } catch {
    return null;
  }
};

/**
 * Group application rows by normalized company name while preserving order.
 */
export const groupJobsByCompany = (jobs = []) => {
  const groups = [];
  const byKey = new Map();

  jobs.forEach((job) => {
    const companyName = (job.company || 'Unnamed Company').trim();
    const key = companyName.toLowerCase();
    let group = byKey.get(key);
    if (!group) {
      group = {
        key,
        company: companyName,
        company_type: job.company_type || '',
        city: job.city || '',
        career_page_url: job.career_page_url || '',
        roles: [],
      };
      byKey.set(key, group);
      groups.push(group);
    }
    if (!group.company_type && job.company_type) group.company_type = job.company_type;
    if (!group.city && job.city) group.city = job.city;
    if (!group.career_page_url && job.career_page_url) {
      group.career_page_url = job.career_page_url;
    }
    group.roles.push(job);
  });

  return groups;
};

/**
 * Normalize backend DB record -> frontend friendly aliases
 */
const mapBackendToFrontend = (job) => {
  if (!job || typeof job !== 'object' || Array.isArray(job)) {
    throw new Error('Unexpected API response format for job record');
  }
  return {
    ...job,
    status: job.application_status ?? job.status ?? 'To Apply',
    role: job.role_title ?? job.role ?? '',
    job_id: job.job_id ?? '',
    career_page_url: job.career_page_url ?? '',
    job_url: job.job_posting_url ?? job.job_url ?? '',
    source: job.source_referral ?? job.source ?? '',
    application_deadline: job.application_deadline ?? null,
    application_date: job.date_applied ?? job.application_date ?? null,
    follow_up_date: job.next_followup ?? job.follow_up_date ?? null,
    last_follow_up: job.last_followup ?? job.last_follow_up ?? null,
    contact_person: job.recruiter_contact ?? job.contact_person ?? '',
    contact_name: job.contact_name ?? '',
    contact_email: job.contact_email ?? '',
    key_requirements: normalizeKeyRequirements(job.key_requirements),
  };
};

/**
 * Map frontend fields -> backend DB columns
 */
const mapFrontendToBackend = (data) => {
  if (!data) return data;
  const mapped = { ...data };

  const fieldMap = {
    status: 'application_status',
    role: 'role_title',
    job_url: 'job_posting_url',
    source: 'source_referral',
    application_date: 'date_applied',
    follow_up_date: 'next_followup',
    last_follow_up: 'last_followup',
    contact_person: 'recruiter_contact',
  };

  Object.entries(fieldMap).forEach(([frontKey, backKey]) => {
    if (frontKey in mapped) {
      const val = mapped[frontKey];
      mapped[backKey] =
        typeof val === 'string' && val.trim() === ''
          ? null
          : typeof val === 'string'
          ? val.trim()
          : val;
      delete mapped[frontKey];
    }
  });

  // Normalize empty/whitespace-only strings to null for optional date/time/text fields
  [
    'city',
    'company_type',
    'role_title',
    'job_id',
    'career_page_url',
    'job_posting_url',
    'source_referral',
    'application_deadline',
    'date_applied',
    'last_followup',
    'next_followup',
    'recruiter_contact',
    'contact_name',
    'contact_email',
    'interview_date',
    'interview_time',
    'interview_round',
    'outcome',
    'reapply_eligible_date',
    'notes',
  ].forEach((key) => {
    if (typeof mapped[key] === 'string') {
      const trimmed = mapped[key].trim();
      mapped[key] = trimmed === '' ? null : trimmed;
    }
  });

  if ('key_requirements' in mapped) {
    mapped.key_requirements = normalizeKeyRequirements(mapped.key_requirements);
  }

  return mapped;
};

const normalizeJobsData = (data) => {
  let arr;
  if (Array.isArray(data)) arr = data;
  else if (data && typeof data === 'object' && Array.isArray(data.data)) arr = data.data;
  else if (data && typeof data === 'object' && Array.isArray(data.jobs)) arr = data.jobs;
  else if (data && typeof data === 'object' && Array.isArray(data.rows)) arr = data.rows;
  else throw new Error('Unexpected API response format');
  return arr.map(mapBackendToFrontend);
};

export const getJobs = async (params = {}) => {
  const response = await api.get('/jobs', { params });
  return normalizeJobsData(response.data);
};

export const getJobById = async (id) => {
  const response = await api.get(`/jobs/${id}`);
  const data = response.data;
  const job = data?.data ?? data?.job ?? data;
  return mapBackendToFrontend(job);
};

export const createJob = async (jobData) => {
  const payload = mapFrontendToBackend(jobData);
  const response = await api.post('/jobs', payload);
  return mapBackendToFrontend(response.data);
};

export const updateJob = async (id, jobData) => {
  const payload = mapFrontendToBackend(jobData);
  const response = await api.put(`/jobs/${id}`, payload);
  return mapBackendToFrontend(response.data);
};

export const updateJobStatus = async (id, status, extra = {}) => {
  const payload = { application_status: status };
  if (Object.prototype.hasOwnProperty.call(extra, 'date_applied')) {
    payload.date_applied = extra.date_applied || null;
  }
  const response = await api.patch(`/jobs/${id}/status`, payload);
  return mapBackendToFrontend(response.data);
};

export const deleteJob = async (id) => {
  const response = await api.delete(`/jobs/${id}`);
  return response.data;
};

export const getStats = async () => {
  try {
    const response = await api.get('/jobs/stats');
    const raw = response.data;
    const countByStatus = raw.countByStatus || {};

    const statusDistribution = [
      ...STATUS_LIST.map((name) => ({
        name,
        value: countByStatus[name] || 0,
        color: STATUS_HEX_COLORS[name] || '#2563eb',
      })),
      ...Object.entries(countByStatus)
        .filter(([name, value]) => !STATUS_LIST.includes(name) && value > 0)
        .map(([name, value]) => ({
          name,
          value,
          color: STATUS_HEX_COLORS[name] || '#71717a',
        })),
    ];

    const countByCity = raw.countByCity || {};
    const jobsByCity = Object.entries(countByCity)
      .map(([city, count]) => ({ city, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    const recentActivity = (raw.recentlyApplied || []).map(mapBackendToFrontend);

    return {
      totalJobs: raw.totalJobs || 0,
      totalCompanies: raw.totalCompanies || 0,
      applied: countByStatus['Applied'] || 0,
      inProgress: countByStatus['In Progress'] || 0,
      offers: countByStatus['Offer'] || 0,
      rejected: countByStatus['Rejected'] || 0,
      toApply: countByStatus['To Apply'] || 0,
      lookingForReferral: countByStatus['Looking for a Referral'] || 0,
      withdrawn: countByStatus['Withdrawn'] || 0,
      statusDistribution,
      jobsByCity,
      recentActivity,
    };
  } catch {
    const allJobs = await getJobs();
    return calculateStatsFromJobs(allJobs);
  }
};

export const calculateStatsFromJobs = (jobs = []) => {
  let applied = 0;
  let inProgress = 0;
  let offers = 0;
  let rejected = 0;
  let toApply = 0;
  let lookingForReferral = 0;
  let withdrawn = 0;
  const cityMap = {};
  const statusMap = {};
  const companySet = new Set();

  jobs.forEach((job) => {
    if (job.company) companySet.add(job.company.trim().toLowerCase());
    const status = job.status || 'To Apply';
    statusMap[status] = (statusMap[status] || 0) + 1;

    const cities = (job.city || 'Unspecified')
      .split(',')
      .map((c) => c.trim())
      .filter(Boolean);
    cities.forEach((c) => {
      cityMap[c] = (cityMap[c] || 0) + 1;
    });

    const s = status.toLowerCase();
    if (s === 'applied') applied++;
    else if (s === 'in progress') inProgress++;
    else if (s === 'offer') offers++;
    else if (s === 'rejected') rejected++;
    else if (s === 'to apply') toApply++;
    else if (s === 'looking for a referral') lookingForReferral++;
    else if (s === 'withdrawn') withdrawn++;
  });

  const statusDistribution = [
    ...STATUS_LIST.map((name) => ({
      name,
      value: statusMap[name] || 0,
      color: STATUS_HEX_COLORS[name] || '#2563eb',
    })),
    ...Object.entries(statusMap)
      .filter(([name, value]) => !STATUS_LIST.includes(name) && value > 0)
      .map(([name, value]) => ({
        name,
        value,
        color: STATUS_HEX_COLORS[name] || '#71717a',
      })),
  ];

  const jobsByCity = Object.entries(cityMap)
    .map(([city, count]) => ({ city, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  const recentActivity = [...jobs]
    .sort((a, b) => new Date(b.updated_at || 0) - new Date(a.updated_at || 0))
    .slice(0, 8);

  return {
    totalJobs: jobs.length,
    totalCompanies: companySet.size,
    applied,
    inProgress,
    offers,
    rejected,
    toApply,
    lookingForReferral,
    withdrawn,
    statusDistribution,
    jobsByCity,
    recentActivity,
  };
};

/**
 * Compute actionable follow-ups, upcoming interviews, and stale applications
 */
export const computeActionRadar = (jobs = []) => {
  const today = dayjs().startOf('day');
  const upcomingInterviews = [];
  const followUpsDue = [];
  const deadlinesApproaching = [];
  const staleApplications = [];

  jobs.forEach((job) => {
    const isClosed = ['Rejected', 'Withdrawn', 'Offer'].includes(job.status);

    if (
      job.application_deadline &&
      ['To Apply', 'Looking for a Referral'].includes(job.status)
    ) {
      const dDate = dayjs(job.application_deadline).startOf('day');
      const daysDiff = dDate.diff(today, 'day');
      if (daysDiff <= 7 && daysDiff >= -3) {
        deadlinesApproaching.push({ ...job, daysDiff });
      }
    }

    if (job.interview_date && !isClosed) {
      const iDate = dayjs(job.interview_date).startOf('day');
      if (iDate.isSame(today) || iDate.isAfter(today)) {
        upcomingInterviews.push({
          ...job,
          daysUntil: iDate.diff(today, 'day'),
        });
      }
    }

    if (job.follow_up_date && !isClosed) {
      const fDate = dayjs(job.follow_up_date).startOf('day');
      if (fDate.isBefore(today.add(3, 'day'))) {
        followUpsDue.push({
          ...job,
          daysDiff: fDate.diff(today, 'day'),
        });
      }
    }

    if (job.status === 'Applied' && job.application_date) {
      const appliedAt = dayjs(job.application_date).startOf('day');
      const ageDays = today.diff(appliedAt, 'day');
      if (ageDays >= 14 && !job.follow_up_date) {
        staleApplications.push({ ...job, ageDays });
      }
    }
  });

  upcomingInterviews.sort((a, b) => a.daysUntil - b.daysUntil);
  followUpsDue.sort((a, b) => a.daysDiff - b.daysDiff);
  deadlinesApproaching.sort((a, b) => a.daysDiff - b.daysDiff);
  staleApplications.sort((a, b) => b.ageDays - a.ageDays);

  return {
    upcomingInterviews,
    followUpsDue,
    deadlinesApproaching,
    staleApplications,
  };
};

export default api;
