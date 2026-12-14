import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Sparkles,
  Send,
  Copy,
  Check,
  Settings,
  Loader2,
  History,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  Mail,
  AlertCircle,
  ExternalLink,
  X,
} from 'lucide-react';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Textarea } from './ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from './ui/select';
import { useToast } from './ui/toast';
import { EmailSettingsDialog } from './EmailSettingsDialog';
import { SentHistoryList } from './SentHistoryList';
import { AttachmentPicker } from './AttachmentPicker';
import {
  getCompanyInitials,
  getJobs,
  getDeadlineMeta,
  safeExternalUrl,
} from '../api/jobs';
import {
  EMAIL_REGEX,
  EMAIL_INTENTS,
  QUICK_REFINE_PROMPTS,
  getPreferredRecipientEmail,
  defaultIntentForJob,
  extractRoleRequirements,
  buildJobEmailContext,
  getEmailSettings,
  generateAiEmailDraft,
  sendEmailViaGmail,
  getEmailHistory,
} from '../api/email';

/**
 * Reusable Elevated Split Studio email composer + Gemini "Help me write" AI copilot.
 * Shared identically by both the quick Compose modal and the full /outreach workspace.
 */
export function OutreachSplitComposer({
  job = null,
  allJobs = null,
  mode = 'modal', // 'modal' | 'workspace'
  activeKey = '', // Triggers clean state reset when active selection changes
  onSent,
  onClose,
  TitleComponent = 'h2',
  DescriptionNode = null,
}) {
  const { toast } = useToast();
  const [knownJobs, setKnownJobs] = useState(
    Array.isArray(allJobs) ? allJobs : []
  );
  const [selectedJobId, setSelectedJobId] = useState('');

  const [to, setTo] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [attachments, setAttachments] = useState([]);
  const [updateFollowup, setUpdateFollowup] = useState(true);

  const [intent, setIntent] = useState('');
  const [selectedReqIndices, setSelectedReqIndices] = useState([]);
  const [promptInput, setPromptInput] = useState('');
  const [revisions, setRevisions] = useState([]);
  const [activeRevIndex, setActiveRevIndex] = useState(-1);
  const [aiError, setAiError] = useState('');

  const [settings, setSettings] = useState(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [roleHistory, setRoleHistory] = useState([]);
  const [allHistory, setAllHistory] = useState([]);
  const [historyScope, setHistoryScope] = useState('role'); // 'role' | 'all'
  const [showHistory, setShowHistory] = useState(false);

  const [generating, setGenerating] = useState(false);
  const [sending, setSending] = useState(false);
  const [copied, setCopied] = useState(false);
  const [errors, setErrors] = useState({});

  const promptInputRef = useRef(null);
  const toInputRef = useRef(null);
  const subjectInputRef = useRef(null);
  const bodyInputRef = useRef(null);

  useEffect(() => {
    if (Array.isArray(allJobs)) {
      setKnownJobs(allJobs);
    }
  }, [allJobs]);

  const activeJob = useMemo(() => {
    if (job && (!selectedJobId || String(job.id) === String(selectedJobId))) {
      return job;
    }
    if (mode === 'modal' && selectedJobId && selectedJobId !== '__none__') {
      return (
        knownJobs.find((j) => String(j.id) === String(selectedJobId)) || null
      );
    }
    return job || null;
  }, [job, selectedJobId, knownJobs, mode]);

  const roleRequirements = useMemo(
    () => extractRoleRequirements(activeJob),
    [activeJob]
  );

  const selectedRequirements = useMemo(
    () =>
      roleRequirements.filter((_, idx) => selectedReqIndices.includes(idx)),
    [roleRequirements, selectedReqIndices]
  );

  const loadSettingsAndHistory = async (targetJobId) => {
    try {
      const requests = [getEmailSettings(), getEmailHistory(targetJobId || null)];
      if (targetJobId) {
        requests.push(getEmailHistory(null));
      }
      const [cfg, scopedHist, globalHist] = await Promise.all(requests);
      setSettings(cfg);
      const scoped = Array.isArray(scopedHist) ? scopedHist : [];
      setRoleHistory(scoped);
      setAllHistory(
        targetJobId
          ? Array.isArray(globalHist)
            ? globalHist
            : []
          : scoped
      );
    } catch {
      // Keep UI usable even if settings load fails
    }
  };

  useEffect(() => {
    setErrors({});
    setAiError('');
    setCopied(false);
    setPromptInput('');
    setRevisions([]);
    setActiveRevIndex(-1);
    setShowHistory(false);

    const initialId = job?.id ? String(job.id) : '__none__';
    setSelectedJobId(initialId);
    setIntent(job ? defaultIntentForJob(job) : '');
    setSelectedReqIndices(extractRoleRequirements(job).map((_, idx) => idx));
    setTo(getPreferredRecipientEmail(job));
    setSubject('');
    setBody('');
    setAttachments([]);
    setUpdateFollowup(true);
    setHistoryScope(job?.id ? 'role' : 'all');

    if (!Array.isArray(allJobs) && mode === 'modal') {
      getJobs()
        .then((rows) => setKnownJobs(rows))
        .catch(() => {});
    }

    loadSettingsAndHistory(job?.id || null);
  }, [activeKey, job, allJobs, mode]);

  const handleSelectDropdownRole = (nextId) => {
    setSelectedJobId(nextId);
    const found =
      nextId === '__none__'
        ? null
        : knownJobs.find((j) => String(j.id) === String(nextId)) || null;
    if (found) {
      setIntent(defaultIntentForJob(found));
      setSelectedReqIndices(extractRoleRequirements(found).map((_, idx) => idx));
      setTo(getPreferredRecipientEmail(found));
      setHistoryScope('role');
      loadSettingsAndHistory(found.id);
    } else {
      setSelectedReqIndices([]);
      setIntent('');
      setTo('');
      setHistoryScope('all');
      loadSettingsAndHistory(null);
    }
  };

  const toggleRequirement = (idx) => {
    setSelectedReqIndices((prev) =>
      prev.includes(idx)
        ? prev.filter((item) => item !== idx)
        : [...prev, idx].sort((a, b) => a - b)
    );
  };

  const selectAllRequirements = () => {
    setSelectedReqIndices(roleRequirements.map((_, idx) => idx));
  };

  const clearAllRequirements = () => {
    setSelectedReqIndices([]);
  };

  const toggleIntent = (item) => {
    setIntent((prev) => (prev === item ? '' : item));
  };

  const hasDraft = Boolean(body.trim());

  const runAiPrompt = async (customPrompt = null) => {
    if (generating) return;
    const instruction = (customPrompt ?? promptInput).trim();
    if (hasDraft && !instruction) {
      promptInputRef.current?.focus();
      return;
    }

    try {
      setAiError('');
      setGenerating(true);
      const res = await generateAiEmailDraft({
        jobId: activeJob?.id || null,
        jobContext: buildJobEmailContext(activeJob, selectedRequirements),
        intent: intent || '',
        prompt: instruction,
        currentSubject: subject,
        currentBody: body,
        history: revisions.map((r) => ({ prompt: r.prompt })),
      });

      const nextSubject = res.subject || subject;
      const nextBody = res.body || body;
      setSubject(nextSubject);
      setBody(nextBody);
      setErrors((prev) => ({
        ...prev,
        subject: undefined,
        body: undefined,
      }));

      const fallbackSummary = intent ? `${intent} draft` : 'Generated draft';
      const entry = {
        id: `${Date.now()}`,
        prompt: instruction || fallbackSummary,
        summary: res.summary || fallbackSummary,
        subject: nextSubject,
        body: nextBody,
      };
      setRevisions((prev) => {
        const nextList = [...prev, entry];
        setActiveRevIndex(nextList.length - 1);
        return nextList;
      });
      if (customPrompt === null) {
        setPromptInput('');
      }
    } catch (err) {
      const msg =
        err.response?.data?.error ||
        'Could not generate draft. Check your Gemini API key in Settings.';
      setAiError(msg);
      toast({
        title: 'Gemini AI unavailable',
        description: msg,
        variant: 'destructive',
      });
    } finally {
      setGenerating(false);
    }
  };

  const applyRevision = (idx) => {
    const rev = revisions[idx];
    if (!rev) return;
    setActiveRevIndex(idx);
    setSubject(rev.subject);
    setBody(rev.body);
  };

  const handleCopyEmail = async () => {
    const content = subject ? `Subject: ${subject}\n\n${body}` : body;
    if (!content.trim()) return;
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast({
        title: 'Copy failed',
        description: 'Could not copy email to clipboard.',
        variant: 'destructive',
      });
    }
  };

  const handleReuseSentEmail = (item) => {
    if (item.recipient_email) setTo(item.recipient_email);
    if (item.subject) setSubject(item.subject);
    if (item.body) setBody(item.body);
    setErrors({});
    toast({
      title: 'Loaded sent email into composer',
      description: 'Edit directly or ask Gemini to draft a follow-up.',
    });
  };

  const handleSend = async (e) => {
    e.preventDefault();
    if (sending) return;

    const nextErrors = {};
    if (!to.trim() || !EMAIL_REGEX.test(to.trim())) {
      nextErrors.to = 'Enter a valid recipient email address.';
    }
    if (!subject.trim()) {
      nextErrors.subject = 'Subject is required.';
    }
    if (!body.trim()) {
      nextErrors.body = 'Email body cannot be empty.';
    }
    setErrors(nextErrors);

    if (nextErrors.to) {
      toInputRef.current?.focus();
      return;
    }
    if (nextErrors.subject) {
      subjectInputRef.current?.focus();
      return;
    }
    if (nextErrors.body) {
      bodyInputRef.current?.focus();
      return;
    }

    try {
      setSending(true);
      const res = await sendEmailViaGmail({
        to: to.trim(),
        subject: subject.trim(),
        body: body.trim(),
        jobId: activeJob?.id || null,
        company: activeJob?.company || null,
        roleTitle: activeJob?.role || activeJob?.role_title || null,
        updateFollowup: Boolean(activeJob?.id && updateFollowup),
        attachments: attachments.map(({ filename, contentType, content }) => ({
          filename,
          contentType,
          content,
        })),
      });

      toast({
        title: 'Email sent via Gmail',
        description: `Delivered to ${to.trim()}.`,
        variant: 'success',
      });
      setAttachments([]);
      if (res?.sentEmail) {
        if (activeJob?.id) {
          setRoleHistory((prev) => [res.sentEmail, ...prev]);
        }
        setAllHistory((prev) => [res.sentEmail, ...prev]);
      } else {
        loadSettingsAndHistory(activeJob?.id || null);
      }
      onSent?.(res);
      if (mode === 'modal') {
        onClose?.();
      }
    } catch (err) {
      toast({
        title: 'Failed to send email',
        description:
          err.response?.data?.error ||
          'Check your Gmail SMTP settings and try again.',
        variant: 'destructive',
      });
    } finally {
      setSending(false);
    }
  };

  const companyMonogram = activeJob ? getCompanyInitials(activeJob.company) : '';
  const activeRoleTitle = activeJob?.role || activeJob?.role_title || '';
  const activeRevision =
    activeRevIndex >= 0 && activeRevIndex < revisions.length
      ? revisions[activeRevIndex]
      : null;
  const deadlineMeta = activeJob
    ? getDeadlineMeta(activeJob.application_deadline)
    : null;
  const safeCareerUrl = safeExternalUrl(activeJob?.career_page_url);
  const safeJobUrl = safeExternalUrl(
    activeJob?.job_url || activeJob?.job_posting_url
  );
  const displayedHistory =
    !activeJob || historyScope === 'all' ? allHistory : roleHistory;

  return (
    <>
      <div
        className={
          mode === 'modal'
            ? 'flex flex-1 flex-col overflow-hidden bg-white'
            : 'flex flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm'
        }
      >
        {/* Top Modal / Studio Header */}
        <header
          className={`flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-3.5 sm:px-6 ${
            mode === 'modal' ? 'pr-14 sm:pr-14' : ''
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
            {companyMonogram ? (
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-slate-900 text-[11px] font-semibold tracking-wide text-white">
                {companyMonogram}
              </div>
            ) : (
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-indigo-50 text-indigo-600 border border-indigo-200/80">
                <Mail className="h-3.5 w-3.5" />
              </div>
            )}

            <TitleComponent className="text-[15px] font-semibold text-slate-900 truncate max-w-[420px] sm:max-w-none">
              {activeJob
                ? `Email ${activeJob.company}${
                    activeRoleTitle ? ` — ${activeRoleTitle}` : ''
                  }`
                : 'Compose Outreach Email'}
            </TitleComponent>

            {DescriptionNode}

            {activeJob?.job_id && (
              <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-700">
                #{activeJob.job_id}
              </span>
            )}

            {deadlineMeta && mode === 'workspace' && (
              <span className="inline-flex items-center rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                {deadlineMeta.label}
              </span>
            )}

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              title="Open Email & Gemini AI Settings"
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                settings?.gmailConfigured
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100/70'
                  : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100/70'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  settings?.gmailConfigured ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
              />
              {settings?.gmailConfigured ? 'SMTP Ready' : 'Setup SMTP'}
            </button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
            {mode === 'workspace' && safeCareerUrl && (
              <a
                href={safeCareerUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
              >
                <span>Career Page</span>
                <ExternalLink className="h-3 w-3 text-slate-400" />
              </a>
            )}
            {mode === 'workspace' && safeJobUrl && (
              <a
                href={safeJobUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
              >
                <span>Job Link</span>
                <ExternalLink className="h-3 w-3 text-slate-400" />
              </a>
            )}
            {revisions.length > 0 && (
              <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-700 tabular-nums">
                Draft v{activeRevIndex + 1} of {revisions.length}
              </span>
            )}
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => setSettingsOpen(true)}
              aria-label="Email and Gemini AI Settings"
              title="Email & Gemini AI Settings"
              className="h-7 w-7 text-slate-500 hover:text-slate-900"
            >
              <Settings className="h-3.5 w-3.5" />
            </Button>
          </div>
        </header>

        {/* Split Body: Left Composer + Right AI Copilot */}
        <form
          noValidate
          onSubmit={handleSend}
          className="flex flex-1 flex-col overflow-hidden"
        >
          <div className="flex-1 overflow-y-auto lg:overflow-hidden grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
            {/* LEFT PANE (~58% / col-span-7): Distraction-Free Gmail Composer */}
            <div className="lg:col-span-7 flex flex-col bg-white lg:overflow-hidden">
              <div className="flex-1 flex flex-col lg:overflow-y-auto">
                {/* Optional Role Context Picker when opened as modal without a locked job */}
                {mode === 'modal' && !job && knownJobs.length > 0 && (
                  <div className="flex items-center gap-3 border-b border-slate-100 px-5 sm:px-6 py-2.5">
                    <label
                      htmlFor="compose-role-select"
                      className="w-14 shrink-0 text-xs font-medium text-slate-500"
                    >
                      Role
                    </label>
                    <div className="flex-1 min-w-0">
                      <Select
                        value={selectedJobId || '__none__'}
                        onValueChange={handleSelectDropdownRole}
                      >
                        <SelectTrigger
                          id="compose-role-select"
                          className="h-8 border-slate-200 bg-slate-50/70 text-xs sm:text-sm"
                        >
                          <SelectValue placeholder="Choose a tracked company / role" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__none__">
                            General / Custom Company
                          </SelectItem>
                          {knownJobs.map((j) => (
                            <SelectItem key={j.id} value={String(j.id)}>
                              {j.company}
                              {j.role ? ` — ${j.role}` : ''}
                              {j.job_id ? ` (#${j.job_id})` : ''}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                )}

                {/* From row */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 sm:px-6 py-2.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-14 shrink-0 text-xs font-medium text-slate-500">
                      From
                    </span>
                    {settings?.gmailConfigured ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-800 truncate">
                        <span className="h-2 w-2 rounded-full bg-emerald-500 shrink-0" />
                        <span className="truncate">
                          {settings.senderName
                            ? `${settings.senderName} <${settings.gmailUser}>`
                            : settings.gmailUser}
                        </span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-800">
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                        Gmail SMTP not configured
                      </span>
                    )}
                  </div>
                  {!settings?.gmailConfigured && (
                    <button
                      type="button"
                      onClick={() => setSettingsOpen(true)}
                      className="text-xs font-semibold text-indigo-600 hover:underline shrink-0"
                    >
                      Configure Gmail
                    </button>
                  )}
                </div>

                {/* To row */}
                <div className="border-b border-slate-100 px-5 sm:px-6 py-2">
                  <div className="flex items-center gap-3">
                    <label
                      htmlFor="compose-to"
                      className="w-14 shrink-0 text-xs font-medium text-slate-500"
                    >
                      To
                    </label>
                    <Input
                      ref={toInputRef}
                      id="compose-to"
                      type="email"
                      value={to}
                      onChange={(e) => {
                        setTo(e.target.value);
                        if (errors.to) setErrors((p) => ({ ...p, to: undefined }));
                      }}
                      placeholder="recruiter@company.com"
                      aria-invalid={Boolean(errors.to)}
                      className="h-8 flex-1 border-0 bg-transparent px-0 text-sm text-slate-900 shadow-none placeholder:text-slate-400 focus-visible:ring-0"
                    />
                    {(activeJob?.contact_name ||
                      activeJob?.contact_person ||
                      activeJob?.recruiter_contact) && (
                      <span className="hidden sm:inline-block shrink-0 max-w-[200px] truncate rounded bg-slate-100 px-2 py-0.5 text-[11px] text-slate-700">
                        {activeJob.contact_name ||
                          activeJob.contact_person ||
                          activeJob.recruiter_contact}
                      </span>
                    )}
                  </div>
                  {errors.to && (
                    <p className="mt-1 pl-[68px] text-xs text-red-600">
                      {errors.to}
                    </p>
                  )}
                </div>

                {/* Subject row */}
                <div className="border-b border-slate-100 px-5 sm:px-6 py-2">
                  <div className="flex items-center gap-3">
                    <label
                      htmlFor="compose-subject"
                      className="w-14 shrink-0 text-xs font-medium text-slate-500"
                    >
                      Subject
                    </label>
                    <Input
                      ref={subjectInputRef}
                      id="compose-subject"
                      value={subject}
                      onChange={(e) => {
                        setSubject(e.target.value);
                        if (errors.subject) {
                          setErrors((p) => ({ ...p, subject: undefined }));
                        }
                      }}
                      placeholder="Application / Outreach subject line..."
                      aria-invalid={Boolean(errors.subject)}
                      className="h-8 flex-1 border-0 bg-transparent px-0 text-sm font-medium text-slate-900 shadow-none placeholder:text-slate-400 focus-visible:ring-0"
                    />
                  </div>
                  {errors.subject && (
                    <p className="mt-1 pl-[68px] text-xs text-red-600">
                      {errors.subject}
                    </p>
                  )}
                </div>

                {/* Message Prose Area (distraction-free, no toolbar clutter) */}
                <div className="flex-1 flex flex-col px-5 sm:px-6 pt-4 pb-3 min-h-[230px]">
                  <label htmlFor="compose-body" className="sr-only">
                    Email Message Body
                  </label>
                  <Textarea
                    ref={bodyInputRef}
                    id="compose-body"
                    rows={11}
                    value={body}
                    onChange={(e) => {
                      setBody(e.target.value);
                      if (errors.body) {
                        setErrors((p) => ({ ...p, body: undefined }));
                      }
                    }}
                    placeholder="Write your message here or select key requirements on the right and click Help me write..."
                    aria-invalid={Boolean(errors.body)}
                    className="flex-1 min-h-[210px] resize-none border-0 bg-transparent p-0 text-[14px] leading-[1.65] text-slate-800 shadow-none placeholder:text-slate-400 focus-visible:ring-0"
                  />
                  {errors.body && (
                    <p className="mt-1.5 text-xs text-red-600">{errors.body}</p>
                  )}
                </div>

                {/* Sent History Accordion */}
                {(allHistory.length > 0 || roleHistory.length > 0) && (
                  <div className="border-t border-slate-100 px-5 sm:px-6 py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setShowHistory((v) => !v)}
                        aria-expanded={showHistory}
                        className="flex flex-1 items-center justify-between text-xs font-medium text-slate-600 hover:text-slate-900"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <History className="h-3.5 w-3.5" />
                          Sent History ({displayedHistory.length})
                        </span>
                        {showHistory ? (
                          <ChevronDown className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5" />
                        )}
                      </button>

                      {showHistory && activeJob && (
                        <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5 text-[11px] shrink-0">
                          <button
                            type="button"
                            onClick={() => setHistoryScope('role')}
                            className={`rounded px-1.5 py-0.5 font-medium ${
                              historyScope === 'role'
                                ? 'bg-white text-slate-900 shadow-sm'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            Role ({roleHistory.length})
                          </button>
                          <button
                            type="button"
                            onClick={() => setHistoryScope('all')}
                            className={`rounded px-1.5 py-0.5 font-medium ${
                              historyScope === 'all'
                                ? 'bg-white text-slate-900 shadow-sm'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            All ({allHistory.length})
                          </button>
                        </div>
                      )}
                    </div>

                    {showHistory && (
                      <div className="mt-2">
                        <SentHistoryList
                          items={displayedHistory}
                          showCompanyMeta={!activeJob || historyScope === 'all'}
                          maxHeightClass="max-h-44"
                          emptyText={
                            activeJob && historyScope === 'role'
                              ? `No emails sent yet for ${activeJob.company}${
                                  activeRoleTitle ? ` — ${activeRoleTitle}` : ''
                                }.`
                              : 'No sent emails recorded yet.'
                          }
                          onReuseItem={handleReuseSentEmail}
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Left Pane Footer Controls */}
              <div className="border-t border-slate-100 bg-white px-5 sm:px-6 py-3.5 space-y-3 shrink-0">
                <AttachmentPicker
                  attachments={attachments}
                  onChange={setAttachments}
                  disabled={sending}
                  compact
                />

                {activeJob?.id && (
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={updateFollowup}
                      onChange={(e) => setUpdateFollowup(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 accent-indigo-600"
                    />
                    <span>Update Last Follow-up date on send</span>
                  </label>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleCopyEmail}
                    disabled={!body.trim() && !subject.trim()}
                    className="h-9 border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  >
                    {copied ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {copied ? 'Copied' : 'Copy Email'}
                  </Button>

                  <div className="flex items-center gap-2 ml-auto">
                    {mode === 'modal' && onClose && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={onClose}
                        disabled={sending}
                        className="h-9 border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      >
                        Cancel
                      </Button>
                    )}
                    <Button
                      type="submit"
                      size="sm"
                      disabled={sending || !settings?.gmailConfigured}
                      title={
                        !settings?.gmailConfigured
                          ? 'Configure Gmail SMTP in Email & AI Settings first'
                          : 'Send email via Gmail SMTP'
                      }
                      className="h-9 bg-indigo-600 hover:bg-indigo-700 text-white px-4 shadow-sm"
                    >
                      {sending ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Send className="h-3.5 w-3.5" />
                      )}
                      {sending ? 'Sending...' : 'Send via Gmail'}
                    </Button>
                  </div>
                </div>
              </div>
            </div>

            {/* RIGHT PANE (~42% / col-span-5): Structured "Help me write" AI Copilot Rail */}
            <aside className="lg:col-span-5 bg-slate-50/90 flex flex-col lg:overflow-hidden">
              <div className="flex-1 flex flex-col p-5 space-y-4 lg:overflow-y-auto">
                {/* Copilot Header */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-indigo-600 shrink-0" />
                    <h2 className="text-sm font-semibold text-slate-900">
                      Help me write
                    </h2>
                  </div>
                  {settings?.geminiModel && (
                    <span className="inline-flex items-center rounded-full border border-indigo-200/80 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-medium text-indigo-700">
                      {settings.geminiModel}
                    </span>
                  )}
                </div>

                {!settings?.geminiConfigured && (
                  <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3 space-y-2">
                    <p className="text-xs text-slate-800">
                      Add your Gemini API key to draft and refine tailored outreach emails.
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setSettingsOpen(true)}
                      className="h-7 bg-white text-xs border-indigo-200 text-indigo-700 hover:bg-indigo-50"
                    >
                      <Settings className="h-3 w-3" />
                      Add Gemini API Key
                    </Button>
                  </div>
                )}

                {/* Section 1: Selectable Key Requirements Checklist Cards */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-800">
                      Key Requirements
                    </span>
                    {roleRequirements.length > 0 && (
                      <div className="flex items-center gap-1.5 text-[11px] tabular-nums">
                        <span className="text-slate-600">
                          {selectedReqIndices.length} of {roleRequirements.length} selected
                        </span>
                        <span className="text-slate-300">·</span>
                        <button
                          type="button"
                          onClick={selectAllRequirements}
                          className="font-medium text-indigo-600 hover:underline"
                        >
                          All
                        </button>
                        <span className="text-slate-300">/</span>
                        <button
                          type="button"
                          onClick={clearAllRequirements}
                          className="font-medium text-indigo-600 hover:underline"
                        >
                          Clear
                        </button>
                      </div>
                    )}
                  </div>

                  {roleRequirements.length > 0 ? (
                    <div className="max-h-[172px] overflow-y-auto space-y-1.5 pr-0.5">
                      {roleRequirements.map((reqText, idx) => {
                        const checked = selectedReqIndices.includes(idx);
                        return (
                          <button
                            key={`${idx}-${reqText.slice(0, 24)}`}
                            type="button"
                            role="checkbox"
                            aria-checked={checked}
                            onClick={() => toggleRequirement(idx)}
                            className={`flex w-full items-start gap-2.5 rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                              checked
                                ? 'border-indigo-200 bg-indigo-50/85 text-slate-900'
                                : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'
                            }`}
                          >
                            <span
                              className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                                checked
                                  ? 'border-indigo-600 bg-indigo-600 text-white'
                                  : 'border-slate-300 bg-white'
                              }`}
                            >
                              {checked && <Check className="h-3 w-3 stroke-[2.5]" />}
                            </span>
                            <span className="leading-snug">{reqText}</span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="rounded-lg border border-dashed border-slate-200 bg-white/80 px-3 py-2.5 text-xs text-slate-600">
                      {activeJob
                        ? 'No key requirements saved for this role yet. You can guide Gemini directly below.'
                        : 'Pick a tracked role on the left to load its saved key requirements.'}
                    </div>
                  )}
                </div>

                {/* Section 2: Toggleable (Select / Unselect) Email Type Pills */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-800">
                      Email Type
                    </span>
                    <span className="text-[11px] text-slate-600">
                      {intent
                        ? 'Click again to unselect'
                        : 'Optional · none selected'}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {EMAIL_INTENTS.map((item) => {
                      const active = intent === item;
                      return (
                        <button
                          key={item}
                          type="button"
                          aria-pressed={active}
                          onClick={() => toggleIntent(item)}
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[11.5px] font-medium transition-colors whitespace-nowrap ${
                            active
                              ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900'
                          }`}
                        >
                          <span>{item}</span>
                          {active && <X className="h-3 w-3 text-indigo-600" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {aiError && (
                  <div
                    role="alert"
                    className="flex items-start justify-between gap-2 rounded-lg border border-red-200 bg-red-50/90 px-3 py-2 text-xs text-red-800"
                  >
                    <span className="leading-snug">{aiError}</span>
                    <button
                      type="button"
                      onClick={() => setAiError('')}
                      aria-label="Dismiss Gemini error"
                      className="shrink-0 text-red-600 hover:text-red-900"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                {/* Section 3: Iterative Prompt Box & Quick Chips */}
                <div className="space-y-2">
                  <div className="rounded-xl border border-slate-200 bg-white p-2.5 shadow-sm focus-within:border-indigo-300 focus-within:ring-2 focus-within:ring-indigo-500/15 transition-all">
                    <label htmlFor="ai-prompt-input" className="sr-only">
                      Iterative Gemini prompt instruction
                    </label>
                    <Textarea
                      ref={promptInputRef}
                      id="ai-prompt-input"
                      rows={3}
                      value={promptInput}
                      onChange={(e) => setPromptInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          runAiPrompt();
                        }
                      }}
                      placeholder={
                        hasDraft
                          ? 'Make it punchier and emphasize selected requirements...'
                          : 'Describe what to write (or leave blank and click sparkle to generate)...'
                      }
                      className="min-h-[68px] resize-none border-0 bg-transparent p-1 text-xs sm:text-[13px] text-slate-800 shadow-none placeholder:text-slate-400 focus-visible:ring-0"
                    />
                    <div className="flex items-center justify-between pt-1">
                      <span className="pl-1 text-[11px] text-slate-500">
                        {generating
                          ? 'Drafting with Gemini...'
                          : hasDraft
                          ? 'Enter to refine draft'
                          : 'Enter to generate draft'}
                      </span>
                      <Button
                        type="button"
                        size="icon-sm"
                        disabled={generating}
                        onClick={() => runAiPrompt()}
                        aria-label={
                          hasDraft
                            ? 'Refine draft with Gemini'
                            : 'Generate draft with Gemini'
                        }
                        title={hasDraft ? 'Refine draft' : 'Generate draft'}
                        className="h-8 w-8 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm"
                      >
                        {generating ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Sparkles className="h-4 w-4" />
                        )}
                      </Button>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_REFINE_PROMPTS.map((chip) => (
                      <button
                        key={chip.label}
                        type="button"
                        disabled={generating}
                        onClick={() => {
                          let targetPrompt = hasDraft
                            ? chip.draftPrompt
                            : chip.newPrompt;
                          if (
                            chip.label === 'Weave selected reqs' &&
                            selectedRequirements.length > 0
                          ) {
                            targetPrompt = `${targetPrompt} Focus specifically on: ${selectedRequirements.join(
                              '; '
                            )}.`;
                          }
                          runAiPrompt(targetPrompt);
                        }}
                        className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 transition-colors hover:border-indigo-200 hover:bg-indigo-50/70 hover:text-indigo-700 disabled:opacity-50"
                      >
                        {chip.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Section 4: Compact Bottom Draft History Stepper */}
              <div className="border-t border-slate-200/80 bg-slate-50 px-5 py-3 shrink-0">
                {revisions.length > 0 ? (
                  <div className="flex items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => applyRevision(activeRevIndex - 1)}
                        disabled={activeRevIndex <= 0}
                        aria-label="Previous draft version"
                        className="inline-flex h-6 w-6 items-center justify-center rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                      </button>
                      {revisions.map((rev, idx) => {
                        const isCurrent = activeRevIndex === idx;
                        return (
                          <button
                            key={rev.id}
                            type="button"
                            onClick={() => applyRevision(idx)}
                            className={`whitespace-nowrap shrink-0 rounded-md px-2 py-0.5 text-[11px] font-medium tabular-nums transition-colors ${
                              isCurrent
                                ? 'border border-indigo-200 bg-indigo-50 text-indigo-700 font-semibold'
                                : 'border border-transparent text-slate-600 hover:bg-white hover:border-slate-200'
                            }`}
                          >
                            {isCurrent ? `v${idx + 1} · Active` : `v${idx + 1}`}
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        onClick={() => applyRevision(activeRevIndex + 1)}
                        disabled={activeRevIndex >= revisions.length - 1}
                        aria-label="Next draft version"
                        className="inline-flex h-6 w-6 items-center justify-center rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                      >
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {activeRevision && (
                      <span
                        className="text-[11px] text-slate-600 truncate max-w-[190px]"
                        title={`v${activeRevIndex + 1}: ${activeRevision.summary}`}
                      >
                        v{activeRevIndex + 1}: {activeRevision.summary}
                      </span>
                    )}
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500">
                    Draft versions will appear here as you iterate with Gemini.
                  </p>
                )}
              </div>
            </aside>
          </div>
        </form>
      </div>

      <EmailSettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        onSaved={(updated) => setSettings(updated)}
      />
    </>
  );
}

export default OutreachSplitComposer;
