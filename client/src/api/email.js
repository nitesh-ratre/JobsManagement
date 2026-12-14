import api from './jobs';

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
