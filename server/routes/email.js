import { Router } from 'express';
import nodemailer from 'nodemailer';
import pool from '../db/pool.js';

const router = Router();

const MAX_ATTACHMENT_FILES = 10;
const MAX_TOTAL_ATTACHMENT_BYTES = 15 * 1024 * 1024; // 15 MB total decoded (fits comfortably in Gmail SMTP 25 MB limit)

let sentAttachmentsReady = false;
async function ensureSentAttachmentColumn() {
  if (sentAttachmentsReady) return;
  await pool.query(`
    ALTER TABLE sent_emails
      ADD COLUMN IF NOT EXISTS attachments JSONB DEFAULT '[]'::jsonb
  `);
  sentAttachmentsReady = true;
}

ensureSentAttachmentColumn().catch((err) => {
  console.error('Failed to auto-migrate sent_emails.attachments:', err.message);
});

const sanitizeFilename = (name = 'attachment') =>
  String(name || 'attachment')
    .replace(/[\r\n\t/\\]/g, '_')
    .trim()
    .slice(0, 180) || 'attachment';

const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
const ALLOWED_GEMINI_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.5-flash',
  'gemini-flash-latest',
  'gemini-pro-latest',
];

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const maskSecret = (val) => {
  if (!val || typeof val !== 'string') return '';
  const s = val.trim();
  if (s.length <= 8) return '••••••••';
  return `${s.slice(0, 4)}••••${s.slice(-4)}`;
};

const maskEmail = (email) => {
  if (!email || typeof email !== 'string') return '';
  const parts = email.trim().split('@');
  if (parts.length !== 2) return maskSecret(email);
  const [local, domain] = parts;
  const visible = local.length <= 2 ? local[0] || '' : local.slice(0, 2);
  return `${visible}***@${domain}`;
};

async function getEffectiveSettings() {
  const res = await pool.query('SELECT * FROM email_settings WHERE id = 1');
  const row = res.rows[0] || {};
  const rawModel = (
    row.gemini_model ||
    process.env.GEMINI_MODEL ||
    DEFAULT_GEMINI_MODEL
  ).trim();
  const geminiModel = ALLOWED_GEMINI_MODELS.includes(rawModel)
    ? rawModel
    : DEFAULT_GEMINI_MODEL;

  return {
    geminiApiKey: (row.gemini_api_key || process.env.GEMINI_API_KEY || '').trim(),
    geminiModel,
    gmailUser: (row.gmail_user || process.env.GMAIL_USER || '').trim(),
    gmailAppPassword: (
      row.gmail_app_password ||
      process.env.GMAIL_APP_PASSWORD ||
      ''
    ).trim(),
    senderName: (row.sender_name || process.env.GMAIL_FROM_NAME || '').trim(),
    senderProfile: (row.sender_profile || '').trim(),
  };
}

function createGmailTransporter(gmailUser, gmailAppPassword) {
  return nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: {
      user: gmailUser,
      pass: gmailAppPassword.replace(/\s+/g, ''),
    },
  });
}

async function requestGeminiModel({ apiKey, model, systemPrompt, userPrompt }) {
  const safeModel = encodeURIComponent(model || DEFAULT_GEMINI_MODEL);
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${safeModel}:generateContent?key=${encodeURIComponent(
    apiKey
  )}`;

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: systemPrompt }],
      },
      contents: [
        {
          role: 'user',
          parts: [{ text: userPrompt }],
        },
      ],
      generationConfig: {
        temperature: 0.7,
        responseMimeType: 'application/json',
        responseSchema: {
          type: 'OBJECT',
          properties: {
            subject: { type: 'STRING' },
            body: { type: 'STRING' },
            summary: { type: 'STRING' },
          },
          required: ['subject', 'body'],
        },
      },
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const errMsg =
      data?.error?.message ||
      `Gemini API returned status ${response.status}`;
    const err = new Error(errMsg);
    err.status = response.status >= 400 && response.status < 500 ? 400 : 502;
    err.rawStatus = response.status;
    throw err;
  }

  return data;
}

async function callGeminiJson({ apiKey, model, systemPrompt, userPrompt }) {
  const primaryModel = model || DEFAULT_GEMINI_MODEL;
  const candidates = Array.from(
    new Set([
      primaryModel,
      'gemini-3.5-flash-lite',
      'gemini-3.5-flash',
      'gemini-flash-latest',
    ])
  );

  let data;
  let lastErr;
  for (let i = 0; i < candidates.length; i += 1) {
    try {
      data = await requestGeminiModel({
        apiKey,
        model: candidates[i],
        systemPrompt,
        userPrompt,
      });
      break;
    } catch (err) {
      lastErr = err;
      const isTransient =
        err.rawStatus === 503 || err.rawStatus === 429 || err.status >= 500;
      if (!isTransient || i === candidates.length - 1) throw err;
      await new Promise((r) => setTimeout(r, 700));
    }
  }
  if (!data && lastErr) throw lastErr;

  const rawText =
    data?.candidates?.[0]?.content?.parts
      ?.map((p) => p.text || '')
      .join('')
      .trim() || '';

  if (!rawText) {
    throw new Error('Gemini returned an empty response. Please try another prompt.');
  }

  try {
    const parsed = JSON.parse(rawText);
    return {
      subject: String(parsed.subject || '').trim(),
      body: String(parsed.body || '').trim(),
      summary: String(parsed.summary || '').trim(),
    };
  } catch {
    return {
      subject: '',
      body: rawText,
      summary: '',
    };
  }
}

/**
 * GET /api/email/settings
 * Return non-secret configuration status and sender profile.
 */
router.get('/settings', async (req, res, next) => {
  try {
    const cfg = await getEffectiveSettings();
    res.json({
      geminiConfigured: Boolean(cfg.geminiApiKey),
      geminiKeyPreview: cfg.geminiApiKey ? maskSecret(cfg.geminiApiKey) : '',
      geminiModel: cfg.geminiModel || DEFAULT_GEMINI_MODEL,
      allowedModels: ALLOWED_GEMINI_MODELS,
      gmailConfigured: Boolean(cfg.gmailUser && cfg.gmailAppPassword),
      gmailUser: cfg.gmailUser,
      gmailUserMasked: cfg.gmailUser ? maskEmail(cfg.gmailUser) : '',
      gmailPasswordPreview: cfg.gmailAppPassword
        ? maskSecret(cfg.gmailAppPassword)
        : '',
      senderName: cfg.senderName,
      senderProfile: cfg.senderProfile,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * PUT /api/email/settings
 * Persist Gemini API and Gmail SMTP settings cleanly without returning secrets.
 */
router.put('/settings', async (req, res, next) => {
  try {
    const existingRes = await pool.query(
      'SELECT * FROM email_settings WHERE id = 1'
    );
    const existing = existingRes.rows[0] || {};

    const {
      gemini_api_key,
      gemini_model,
      gmail_user,
      gmail_app_password,
      sender_name,
      sender_profile,
      clear_gemini_key = false,
      clear_gmail_password = false,
    } = req.body || {};

    if (gmail_user && !EMAIL_REGEX.test(String(gmail_user).trim())) {
      return res
        .status(400)
        .json({ error: 'Enter a valid Gmail address.' });
    }

    const nextGeminiKey = clear_gemini_key
      ? null
      : typeof gemini_api_key === 'string' && gemini_api_key.trim() !== ''
      ? gemini_api_key.trim()
      : existing.gemini_api_key || null;

    const nextGeminiModel =
      typeof gemini_model === 'string' && gemini_model.trim() !== ''
        ? gemini_model.trim()
        : existing.gemini_model || DEFAULT_GEMINI_MODEL;

    const nextGmailUser =
      typeof gmail_user === 'string'
        ? gmail_user.trim() || null
        : existing.gmail_user || null;

    const nextGmailPassword = clear_gmail_password
      ? null
      : typeof gmail_app_password === 'string' &&
        gmail_app_password.trim() !== ''
      ? gmail_app_password.replace(/\s+/g, '')
      : existing.gmail_app_password || null;

    const nextSenderName =
      typeof sender_name === 'string'
        ? sender_name.trim() || null
        : existing.sender_name || null;

    const nextSenderProfile =
      typeof sender_profile === 'string'
        ? sender_profile.trim() || null
        : existing.sender_profile || null;

    await pool.query(
      `INSERT INTO email_settings (
        id, gemini_api_key, gemini_model, gmail_user, gmail_app_password, sender_name, sender_profile, updated_at
      ) VALUES (1, $1, $2, $3, $4, $5, $6, NOW())
      ON CONFLICT (id) DO UPDATE SET
        gemini_api_key = EXCLUDED.gemini_api_key,
        gemini_model = EXCLUDED.gemini_model,
        gmail_user = EXCLUDED.gmail_user,
        gmail_app_password = EXCLUDED.gmail_app_password,
        sender_name = EXCLUDED.sender_name,
        sender_profile = EXCLUDED.sender_profile,
        updated_at = NOW()`,
      [
        nextGeminiKey,
        nextGeminiModel,
        nextGmailUser,
        nextGmailPassword,
        nextSenderName,
        nextSenderProfile,
      ]
    );

    const cfg = await getEffectiveSettings();
    res.json({
      ok: true,
      geminiConfigured: Boolean(cfg.geminiApiKey),
      geminiKeyPreview: cfg.geminiApiKey ? maskSecret(cfg.geminiApiKey) : '',
      geminiModel: cfg.geminiModel,
      allowedModels: ALLOWED_GEMINI_MODELS,
      gmailConfigured: Boolean(cfg.gmailUser && cfg.gmailAppPassword),
      gmailUser: cfg.gmailUser,
      gmailUserMasked: cfg.gmailUser ? maskEmail(cfg.gmailUser) : '',
      gmailPasswordPreview: cfg.gmailAppPassword
        ? maskSecret(cfg.gmailAppPassword)
        : '',
      senderName: cfg.senderName,
      senderProfile: cfg.senderProfile,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/email/test-ai
 * Verify Gemini API connectivity.
 */
router.post('/test-ai', async (req, res, next) => {
  try {
    const cfg = await getEffectiveSettings();
    const apiKey = (req.body?.gemini_api_key || cfg.geminiApiKey || '').trim();
    const model = (req.body?.gemini_model || cfg.geminiModel || DEFAULT_GEMINI_MODEL).trim();

    if (!apiKey) {
      return res.status(400).json({
        error: 'Gemini API key is not configured. Add it in Email & AI Settings.',
      });
    }

    const result = await callGeminiJson({
      apiKey,
      model,
      systemPrompt: 'Respond with JSON containing subject "OK" and body "Connected".',
      userPrompt: 'Connection test.',
    });

    res.json({ ok: true, model, sample: result.subject || 'OK' });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/email/test-smtp
 * Verify Gmail SMTP login credentials via Nodemailer.
 */
router.post('/test-smtp', async (req, res, next) => {
  try {
    const cfg = await getEffectiveSettings();
    const gmailUser = (req.body?.gmail_user || cfg.gmailUser || '').trim();
    const gmailAppPassword = (
      req.body?.gmail_app_password ||
      cfg.gmailAppPassword ||
      ''
    ).trim();

    if (!gmailUser || !gmailAppPassword) {
      return res.status(400).json({
        error:
          'Gmail address and 16-character App Password are required to test SMTP.',
      });
    }

    const transporter = createGmailTransporter(gmailUser, gmailAppPassword);
    await transporter.verify();

    res.json({ ok: true, user: gmailUser });
  } catch (err) {
    res.status(400).json({
      error:
        err.message ||
        'Gmail SMTP authentication failed. Verify your Gmail address and App Password.',
    });
  }
});

/**
 * POST /api/email/ai-draft
 * Generate or iteratively refine an email draft using Gemini AI.
 */
router.post('/ai-draft', async (req, res, next) => {
  try {
    const cfg = await getEffectiveSettings();
    if (!cfg.geminiApiKey) {
      return res.status(400).json({
        error:
          'Gemini API key is missing. Open Email & AI Settings to add your key.',
      });
    }

    const {
      jobId = null,
      jobContext = {},
      intent = '',
      prompt = '',
      currentSubject = '',
      currentBody = '',
      history = [],
    } = req.body || {};

    const cleanIntent =
      typeof intent === 'string' && intent.trim() && intent.trim() !== 'Custom'
        ? intent.trim()
        : '';

    let dbJob = {};
    if (jobId) {
      const jobRes = await pool.query('SELECT * FROM jobs WHERE id = $1', [
        jobId,
      ]);
      if (jobRes.rows[0]) {
        dbJob = jobRes.rows[0];
      }
    }

    const rawReqs = Array.isArray(jobContext.key_requirements)
      ? jobContext.key_requirements
      : Array.isArray(dbJob.key_requirements)
      ? dbJob.key_requirements
      : [];

    const merged = {
      company: jobContext.company || dbJob.company || '',
      role: jobContext.role || dbJob.role_title || '',
      job_id: jobContext.job_id || dbJob.job_id || '',
      city: jobContext.city || dbJob.city || '',
      status: jobContext.status || dbJob.application_status || '',
      job_url: jobContext.job_url || dbJob.job_posting_url || '',
      career_page_url:
        jobContext.career_page_url || dbJob.career_page_url || '',
      recruiter_contact:
        jobContext.recruiter_contact || dbJob.recruiter_contact || '',
      contact_name: (jobContext.contact_name || dbJob.contact_name || '').trim(),
      contact_email: (jobContext.contact_email || dbJob.contact_email || '').trim(),
      key_requirements: rawReqs
        .map((r) => String(r || '').trim())
        .filter(Boolean),
      notes: jobContext.notes || dbJob.notes || '',
    };

    const isRefinement = Boolean(currentBody && currentBody.trim());
    const userInstruction =
      prompt.trim() ||
      (isRefinement
        ? 'Improve clarity, tone, and impact while keeping it concise.'
        : cleanIntent
        ? `Write a strong ${cleanIntent} email tailored to this role.`
        : 'Write a concise, tailored outreach email for this role using the provided context.');

    const systemPrompt = [
      'You are an expert career communications assistant integrated into a job application tracker (similar to Gemini "Help me write" inside Gmail Compose).',
      'Write concise, authentic, human-sounding job outreach, referral request, or follow-up emails.',
      'If a Recipient Person Name is provided, greet them directly by name instead of a generic team greeting.',
      'Avoid clichés, buzzword fluff, or fake claims. Ground every claim only in the provided sender profile and job context.',
      'Keep paragraphs tight and easy to scan. Include a clear subject line and plain-text email body with greeting and sign-off.',
      'Return strictly valid JSON with keys: "subject" (string), "body" (string, plain text with \\n line breaks), and "summary" (short 4-8 word note of what changed or was drafted).',
    ].join(' ');

    const contextLines = [
      cleanIntent
        ? `Email Type / Angle: ${cleanIntent}`
        : 'Email Type / Angle: General / Custom (no fixed template — follow user prompt and job context directly)',
      merged.company ? `Target Company: ${merged.company}` : null,
      merged.role ? `Target Role: ${merged.role}` : null,
      merged.job_id ? `Job ID / Requisition: ${merged.job_id}` : null,
      merged.city ? `Location: ${merged.city}` : null,
      merged.status ? `Current Application Status: ${merged.status}` : null,
      merged.contact_name ? `Recipient Person Name: ${merged.contact_name}` : null,
      merged.contact_email ? `Recipient Email: ${merged.contact_email}` : null,
      merged.recruiter_contact
        ? `Recipient / Contact Info: ${merged.recruiter_contact}`
        : null,
      merged.job_url ? `Job Link: ${merged.job_url}` : null,
      merged.key_requirements.length > 0
        ? `Selected Key Requirements to Emphasize:\n- ${merged.key_requirements.join('\n- ')}`
        : null,
      merged.notes ? `Tracker Notes: ${merged.notes}` : null,
      cfg.senderName ? `Sender Name: ${cfg.senderName}` : null,
      cfg.senderProfile
        ? `Sender Background / Profile:\n${cfg.senderProfile}`
        : null,
    ]
      .filter(Boolean)
      .join('\n');

    const historyBlock =
      Array.isArray(history) && history.length > 0
        ? `\nPrior iterative prompts:\n${history
            .slice(-6)
            .map((h, i) => `${i + 1}. ${h.prompt || h}`)
            .join('\n')}`
        : '';

    const userPrompt = isRefinement
      ? `Job & Sender Context:\n${contextLines}${historyBlock}\n\nCurrent Draft Subject:\n${currentSubject}\n\nCurrent Draft Body:\n${currentBody}\n\nRefinement Request:\n${userInstruction}`
      : `Job & Sender Context:\n${contextLines}\n\nUser Prompt:\n${userInstruction}`;

    const draft = await callGeminiJson({
      apiKey: cfg.geminiApiKey,
      model: cfg.geminiModel,
      systemPrompt,
      userPrompt,
    });

    res.json({
      subject: draft.subject || currentSubject,
      body: draft.body,
      summary: draft.summary || (isRefinement ? 'Draft refined' : 'Draft generated'),
      model: cfg.geminiModel,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/email/send
 * Send an email via Gmail SMTP and persist it in sent_emails.
 */
router.post('/send', async (req, res, next) => {
  try {
    await ensureSentAttachmentColumn();
    const cfg = await getEffectiveSettings();
    if (!cfg.gmailUser || !cfg.gmailAppPassword) {
      return res.status(400).json({
        error:
          'Gmail SMTP is not configured. Add your Gmail address and App Password in Email & AI Settings.',
      });
    }

    const {
      to = '',
      subject = '',
      body = '',
      jobId = null,
      company = null,
      roleTitle = null,
      updateFollowup = true,
      attachments = [],
    } = req.body || {};

    const recipient = String(to).trim();
    const cleanSubject = String(subject).trim();
    const cleanBody = String(body).trim();

    if (!recipient || !EMAIL_REGEX.test(recipient)) {
      return res.status(400).json({ error: 'Valid recipient email address is required.' });
    }
    if (!cleanSubject) {
      return res.status(400).json({ error: 'Email subject is required.' });
    }
    if (!cleanBody) {
      return res.status(400).json({ error: 'Email body cannot be empty.' });
    }

    const rawAttachments = Array.isArray(attachments) ? attachments : [];
    if (rawAttachments.length > MAX_ATTACHMENT_FILES) {
      return res.status(400).json({
        error: `Attach at most ${MAX_ATTACHMENT_FILES} files per email.`,
      });
    }

    let totalDecodedBytes = 0;
    const mailAttachments = [];
    const attachmentMetadata = [];

    for (const item of rawAttachments) {
      if (!item || typeof item !== 'object') continue;
      const filename = sanitizeFilename(item.filename || item.name);
      const rawBase64 = String(item.content || '').replace(/^data:[^;]+;base64,/, '').trim();
      if (!rawBase64) {
        return res.status(400).json({
          error: `Attachment "${filename}" is empty or unreadable.`,
        });
      }
      const buffer = Buffer.from(rawBase64, 'base64');
      totalDecodedBytes += buffer.length;
      if (totalDecodedBytes > MAX_TOTAL_ATTACHMENT_BYTES) {
        return res.status(400).json({
          error: 'Total attachment size exceeds the 15 MB limit for Gmail delivery.',
        });
      }
      const contentType =
        typeof item.contentType === 'string' && item.contentType.trim()
          ? item.contentType.trim()
          : 'application/octet-stream';
      mailAttachments.push({
        filename,
        content: buffer,
        contentType,
      });
      attachmentMetadata.push({
        filename,
        size: buffer.length,
        contentType,
      });
    }

    const transporter = createGmailTransporter(
      cfg.gmailUser,
      cfg.gmailAppPassword
    );
    const fromHeader = cfg.senderName
      ? `"${cfg.senderName.replace(/"/g, '')}" <${cfg.gmailUser}>`
      : cfg.gmailUser;

    const mailPayload = {
      from: fromHeader,
      to: recipient,
      subject: cleanSubject,
      text: cleanBody,
    };
    if (mailAttachments.length > 0) {
      mailPayload.attachments = mailAttachments;
    }

    const info = await transporter.sendMail(mailPayload);

    const logRes = await pool.query(
      `INSERT INTO sent_emails (
        job_ref_id, company, role_title, recipient_email, subject, body, attachments, message_id
      ) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8)
      RETURNING *`,
      [
        jobId || null,
        company || null,
        roleTitle || null,
        recipient,
        cleanSubject,
        cleanBody,
        JSON.stringify(attachmentMetadata),
        info.messageId || null,
      ]
    );

    let updatedJob = null;
    if (jobId && updateFollowup) {
      const updRes = await pool.query(
        `UPDATE jobs
         SET last_followup = CURRENT_DATE, updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [jobId]
      );
      updatedJob = updRes.rows[0] || null;
    }

    res.status(201).json({
      ok: true,
      messageId: info.messageId,
      sentEmail: logRes.rows[0],
      updatedJob,
    });
  } catch (err) {
    res.status(400).json({
      error:
        err.message ||
        'Failed to send email via Gmail SMTP. Check your Gmail credentials and try again.',
    });
  }
});

/**
 * GET /api/email/history
 * List sent emails (optionally filtered by ?jobId=).
 */
router.get('/history', async (req, res, next) => {
  try {
    await ensureSentAttachmentColumn();
    const { jobId } = req.query;
    const result = jobId
      ? await pool.query(
          'SELECT * FROM sent_emails WHERE job_ref_id = $1 ORDER BY sent_at DESC LIMIT 50',
          [jobId]
        )
      : await pool.query(
          'SELECT * FROM sent_emails ORDER BY sent_at DESC LIMIT 50'
        );
    res.json(result.rows);
  } catch (err) {
    next(err);
  }
});

export default router;
