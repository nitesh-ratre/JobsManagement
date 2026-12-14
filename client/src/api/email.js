import dayjs from 'dayjs';
import api, { formatDisplayDate } from './jobs';

export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const MAX_ATTACHMENT_FILES = 10;
export const MAX_TOTAL_ATTACHMENT_BYTES = 15 * 1024 * 1024;

export const formatAttachmentSize = (bytes = 0) => {
  const b = Number(bytes) || 0;
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${Math.round(b / 1024)} KB`;
  return `${(b / (1024 * 1024)).toFixed(1)} MB`;
};

export const readFileAsAttachment = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve({
        id: `${file.name}-${file.size}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        filename: file.name,
        size: file.size,
        contentType: file.type || 'application/octet-stream',
        content: base64,
      });
    };
    reader.onerror = () => reject(new Error(`Failed to read file "${file.name}".`));
    reader.readAsDataURL(file);
  });

export const EMAIL_INTENTS = [
  'Referral Request',
  'Follow-up',
  'Cold Outreach',
  'Thank You',
];

export const QUICK_REFINE_PROMPTS = [
  {
    label: 'Shorter',
    draftPrompt: 'Make this email noticeably shorter and punchier while keeping the core message.',
    newPrompt: 'Write a short, punchy outreach email highlighting only the highest-impact points.',
  },
  {
    label: 'More formal',
    draftPrompt: 'Adjust the tone to be slightly more formal and executive.',
    newPrompt: 'Write a polished, formal outreach email with an executive tone.',
  },
  {
    label: 'Weave selected reqs',
    draftPrompt: 'Tie the pitch directly to the selected key requirements for this role.',
    newPrompt: 'Write a tailored outreach email weaving in the selected key requirements naturally.',
  },
  {
    label: 'Stronger CTA',
    draftPrompt: 'End with a clearer, polite, low-friction call to action.',
    newPrompt: 'Write a crisp outreach email ending with a polite, low-friction call to action.',
  },
];

export const extractEmailAddress = (text = '') => {
  if (!text || typeof text !== 'string') return '';
  const match = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  return match ? match[0] : '';
};

/**
 * Resolve preferred recipient email from dedicated contact_email first, then legacy recruiter_contact.
 */
export const getPreferredRecipientEmail = (job) => {
  if (!job) return '';
  return (
    extractEmailAddress(job.contact_email || '') ||
    extractEmailAddress(job.contact_person || job.recruiter_contact || '')
  );
};

/**
 * Pick an initial optional Email Type based on the job's current application status.
 */
export const defaultIntentForJob = (job) => {
  const s = (job?.status || job?.application_status || '').toLowerCase();
  if (s.includes('referral')) return 'Referral Request';
  if (s === 'applied' || s === 'in progress') return 'Follow-up';
  return 'Cold Outreach';
};

/**
 * Extract normalized non-empty key requirement strings from a job record.
 */
export const extractRoleRequirements = (job) => {
  if (!Array.isArray(job?.key_requirements)) return [];
  return job.key_requirements
    .map((item) => String(item || '').trim())
    .filter(Boolean);
};

/**
 * Build the structured AI draft jobContext payload using only selected key requirements.
 */
export const buildJobEmailContext = (job, selectedRequirements = []) => {
  if (!job) return {};
  return {
    company: job.company,
    role: job.role || job.role_title,
    job_id: job.job_id,
    city: job.city,
    status: job.status || job.application_status,
    job_url: job.job_url || job.job_posting_url,
    career_page_url: job.career_page_url,
    contact_name: (job.contact_name || '').trim(),
    contact_email: (job.contact_email || '').trim(),
    recruiter_contact: job.contact_person || job.recruiter_contact,
    key_requirements: selectedRequirements,
    notes: job.notes,
  };
};

/**
 * Format a sent email timestamp compactly (Today, Yesterday, Nd ago, or calendar date).
 */
export const formatRelativeEmailDate = (val) => {
  if (!val) return '';
  const parsed = dayjs(val);
  if (!parsed.isValid()) return String(val);
  const diffDays = dayjs().startOf('day').diff(parsed.startOf('day'), 'day');
  if (diffDays === 0) return 'Sent today';
  if (diffDays === 1) return 'Sent yesterday';
  if (diffDays > 1 && diffDays <= 14) return `Sent ${diffDays}d ago`;
  return `Sent ${formatDisplayDate(val)}`;
};

export const getEmailSettings = async () => {
  const res = await api.get('/email/settings');
  return res.data;
};

export const saveEmailSettings = async (payload) => {
  const res = await api.put('/email/settings', payload);
  return res.data;
};

export const testGeminiConnection = async (payload = {}) => {
  const res = await api.post('/email/test-ai', payload);
  return res.data;
};

export const testSmtpConnection = async (payload = {}) => {
  const res = await api.post('/email/test-smtp', payload);
  return res.data;
};

export const generateAiEmailDraft = async (payload) => {
  const res = await api.post('/email/ai-draft', payload);
  return res.data;
};

export const sendEmailViaGmail = async (payload) => {
  const res = await api.post('/email/send', payload);
  return res.data;
};

export const getEmailHistory = async (jobId = null) => {
  const params = jobId ? { jobId } : {};
  const res = await api.get('/email/history', { params });
  return res.data;
};
