import api from './jobs';

export const EMAIL_INTENTS = [
  'Referral Request',
  'Cold Outreach',
  'Application Follow-up',
  'Thank You',
  'Custom',
];

export const QUICK_REFINE_PROMPTS = [
  { label: 'Shorter', prompt: 'Make this email noticeably shorter and punchier while keeping the key point.' },
  { label: 'More formal', prompt: 'Adjust the tone to be slightly more formal and executive.' },
  { label: 'Conversational', prompt: 'Make the tone warmer, natural, and conversational.' },
  { label: 'Elaborate', prompt: 'Add a bit more helpful detail and context without rambling.' },
  { label: 'Match requirements', prompt: 'Tie the pitch more directly to the listed key requirements for this role.' },
  { label: 'Stronger CTA', prompt: 'End with a clearer, polite, low-friction call to action.' },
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
