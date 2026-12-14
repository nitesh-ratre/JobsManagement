import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Search,
  Send,
  Copy,
  Check,
  Sparkles,
  Loader2,
  ExternalLink,
  Bookmark,
  History,
  Settings,
  AlertCircle,
  X,
  Mail,
} from 'lucide-react';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Textarea } from './ui/textarea';
import { Badge } from './ui/badge';
import { Skeleton } from './ui/skeleton';
import { useToast } from './ui/toast';
import { EmailSettingsDialog } from './EmailSettingsDialog';
import { SentHistoryList } from './SentHistoryList';
import { AttachmentPicker } from './AttachmentPicker';
import {
  getJobs,
  getCompanyInitials,
  assignCompanyThemes,
  assignRoleThemes,
  getDeadlineMeta,
  STATUS_BADGE_VARIANT,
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

export function OutreachWorkspace({ refreshKey = 0, onRefresh }) {
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [jobs, setJobs] = useState([]);
  const [loadingJobs, setLoadingJobs] = useState(true);
  const [roleSearch, setRoleSearch] = useState('');
  const [selectedJobId, setSelectedJobId] = useState('');

  const [to, setTo] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [updateFollowup, setUpdateFollowup] = useState(true);
  const [errors, setErrors] = useState({});

  const [intent, setIntent] = useState('');
  const [selectedReqIndices, setSelectedReqIndices] = useState([]);
  const [promptInput, setPromptInput] = useState('');
  const [revisions, setRevisions] = useState([]);
  const [activeRevIndex, setActiveRevIndex] = useState(-1);
  const [aiError, setAiError] = useState('');

  const [settings, setSettings] = useState(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [allHistory, setAllHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [historyScope, setHistoryScope] = useState('role'); // 'role' | 'all'

  const [generating, setGenerating] = useState(false);
  const [sending, setSending] = useState(false);
  const [copied, setCopied] = useState(false);
  const [attachments, setAttachments] = useState([]);

  const toInputRef = useRef(null);
  const subjectInputRef = useRef(null);
  const bodyInputRef = useRef(null);
  const promptInputRef = useRef(null);
  const didInitSelectionRef = useRef(false);

  const loadWorkspaceData = useCallback(async () => {
    try {
      const [jobRows, cfg, hist] = await Promise.all([
        getJobs(),
        getEmailSettings().catch(() => null),
        getEmailHistory(null).catch(() => []),
      ]);
      setJobs(Array.isArray(jobRows) ? jobRows : []);
      if (cfg) setSettings(cfg);
      setAllHistory(Array.isArray(hist) ? hist : []);
    } catch {
      toast({
        title: 'Could not load outreach workspace',
        description: 'Verify the backend server is running and try again.',
        variant: 'destructive',
      });
    } finally {
      setLoadingJobs(false);
      setLoadingHistory(false);
    }
  }, [toast]);

  useEffect(() => {
    loadWorkspaceData();
  }, [loadWorkspaceData, refreshKey]);

  const activeJob = useMemo(() => {
    if (!selectedJobId || selectedJobId === '__none__') return null;
    return jobs.find((j) => String(j.id) === String(selectedJobId)) || null;
  }, [jobs, selectedJobId]);

  const selectRole = useCallback((jobObj) => {
    setErrors({});
    setAiError('');
    setRevisions([]);
    setActiveRevIndex(-1);
    setPromptInput('');
    setAttachments([]);

    if (!jobObj) {
      setSelectedJobId('__none__');
      setIntent('');
      setSelectedReqIndices([]);
      setHistoryScope('all');
      setSearchParams({}, { replace: true });
      return;
    }

    const nextId = String(jobObj.id);
    setSelectedJobId(nextId);
    setIntent(defaultIntentForJob(jobObj));
    setSelectedReqIndices(extractRoleRequirements(jobObj).map((_, i) => i));
    setTo(getPreferredRecipientEmail(jobObj));
    setSubject('');
    setBody('');
    setHistoryScope('role');
    setSearchParams({ jobId: nextId }, { replace: true });
  }, [setSearchParams]);

  // Initial selection when jobs finish loading
  useEffect(() => {
    if (loadingJobs || didInitSelectionRef.current) return;
    didInitSelectionRef.current = true;

    const paramId = searchParams.get('jobId');
    if (paramId) {
      const matched = jobs.find((j) => String(j.id) === String(paramId));
      if (matched) {
        selectRole(matched);
        return;
      }
    }
    if (jobs.length > 0) {
      selectRole(jobs[0]);
    } else {
      selectRole(null);
    }
  }, [loadingJobs, jobs, searchParams, selectRole]);

  // Group filtered roles by company using existing palette helpers
  const companyGroups = useMemo(() => {
    const q = roleSearch.trim().toLowerCase();
    const filtered = q
      ? jobs.filter((j) =>
          [j.company, j.role || j.role_title, j.job_id, j.city]
            .filter(Boolean)
            .some((val) => String(val).toLowerCase().includes(q))
        )
      : jobs;

    const map = new Map();
    filtered.forEach((j) => {
      const companyKey = (j.company || 'Unknown').trim();
      const lowerKey = companyKey.toLowerCase();
      if (!map.has(lowerKey)) {
        map.set(lowerKey, { company: companyKey, roles: [] });
      }
      map.get(lowerKey).roles.push(j);
    });

    const groups = Array.from(map.values());
    const themes = assignCompanyThemes(groups);
    return groups.map((g, idx) => ({
      ...g,
      theme: themes[idx],
      roleThemes: assignRoleThemes(g.roles),
    }));
  }, [jobs, roleSearch]);

  // Count sent emails per job id for subtle sidebar badges
  const sentCountByJob = useMemo(() => {
    const counts = {};
    allHistory.forEach((item) => {
      if (item.job_ref_id) {
        counts[item.job_ref_id] = (counts[item.job_ref_id] || 0) + 1;
      }
    });
    return counts;
  }, [allHistory]);

  const roleHistory = useMemo(() => {
    if (!activeJob) return [];
    return allHistory.filter(
      (item) => String(item.job_ref_id) === String(activeJob.id)
    );
  }, [allHistory, activeJob]);

  const displayedHistory =
    !activeJob || historyScope === 'all' ? allHistory : roleHistory;

  const roleRequirements = useMemo(
    () => extractRoleRequirements(activeJob),
    [activeJob]
  );

  const selectedRequirements = useMemo(
    () => roleRequirements.filter((_, idx) => selectedReqIndices.includes(idx)),
    [roleRequirements, selectedReqIndices]
  );

  const toggleRequirement = (idx) => {
    setSelectedReqIndices((prev) =>
      prev.includes(idx)
        ? prev.filter((item) => item !== idx)
        : [...prev, idx].sort((a, b) => a - b)
    );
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
        'Could not generate draft. Check your Gemini API key in Email & AI Settings.';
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
      description: 'You can edit directly or ask Gemini to draft a follow-up.',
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
        setAllHistory((prev) => [res.sentEmail, ...prev]);
      } else {
        getEmailHistory(null)
          .then((h) => setAllHistory(Array.isArray(h) ? h : []))
          .catch(() => {});
      }
      onRefresh?.();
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

  const deadlineMeta = activeJob
    ? getDeadlineMeta(activeJob.application_deadline)
    : null;
  const activeRoleTitle = activeJob?.role || activeJob?.role_title || '';
  const activeJobUrl = activeJob?.job_url || activeJob?.job_posting_url || '';

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT PANE (~25% / col-span-3): Company & Role Switcher */}
        <aside className="lg:col-span-3 rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="p-3 border-b border-slate-100">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <Input
                value={roleSearch}
                onChange={(e) => setRoleSearch(e.target.value)}
                placeholder="Search roles or companies..."
                aria-label="Search roles or companies"
                className="h-8 pl-8 pr-7 text-xs bg-slate-50/70 border-slate-200"
              />
              {roleSearch && (
                <button
                  type="button"
                  onClick={() => setRoleSearch('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="max-h-[340px] lg:max-h-[calc(100vh-200px)] overflow-y-auto p-2.5 space-y-3">
            {/* General Outreach Option */}
            <button
              type="button"
              onClick={() => selectRole(null)}
              className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                !activeJob
                  ? 'border-indigo-200 bg-indigo-50/80 text-indigo-800'
                  : 'border-slate-200/80 bg-slate-50/50 text-slate-700 hover:bg-slate-100/70'
              }`}
            >
              <span className="inline-flex items-center gap-2">
                <Mail className="h-3.5 w-3.5 shrink-0" />
                General Outreach
              </span>
              {allHistory.length > 0 && (
                <span className="text-[11px] tabular-nums text-slate-500">
                  {allHistory.length} sent
                </span>
              )}
            </button>

            {loadingJobs ? (
              <div className="space-y-2 px-1">
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-full" />
              </div>
            ) : companyGroups.length === 0 ? (
              <p className="px-2 py-4 text-center text-xs text-slate-500">
                No matching roles found.
              </p>
            ) : (
              companyGroups.map((group) => (
                <div key={group.company} className="space-y-1">
                  <div className="flex items-center gap-2 px-1.5 py-1">
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded text-[10px] font-bold ${group.theme.avatarBg} ${group.theme.avatarText}`}
                    >
                      {getCompanyInitials(group.company)}
                    </span>
                    <span className="text-xs font-semibold text-slate-800 truncate">
                      {group.company}
                    </span>
                  </div>

                  <div className="space-y-1 pl-2">
                    {group.roles.map((roleObj, rIdx) => {
                      const isSelected =
                        activeJob && String(activeJob.id) === String(roleObj.id);
                      const rTheme = group.roleThemes[rIdx];
                      const roleLabel =
                        roleObj.role || roleObj.role_title || 'General Role';
                      const sentCnt = sentCountByJob[roleObj.id] || 0;

                      return (
                        <button
                          key={roleObj.id}
                          type="button"
                          onClick={() => selectRole(roleObj)}
                          className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs transition-colors ${
                            isSelected
                              ? 'border-indigo-300 bg-indigo-50 text-indigo-800 font-medium shadow-[inset_2px_0_0_0_#4f46e5]'
                              : `border-transparent hover:border-slate-200 ${rTheme.rowBg} text-slate-700`
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <span
                              className={`h-1.5 w-1.5 rounded-full shrink-0 ${rTheme.dot}`}
                            />
                            <span className="truncate">{roleLabel}</span>
                          </span>
                          {sentCnt > 0 && (
                            <span className="shrink-0 rounded bg-white/90 border border-slate-200 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 tabular-nums">
                              {sentCnt}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        </aside>

        {/* CENTER PANE (~50% / col-span-6): Main Email Composer + Gemini Dock */}
        <section className="lg:col-span-6 rounded-xl border border-slate-200 bg-white overflow-hidden flex flex-col">
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5">
            <div className="flex items-center gap-2 min-w-0 flex-wrap">
              <h1 className="text-sm sm:text-[15px] font-semibold text-slate-900 truncate">
                {activeJob
                  ? `Drafting Outreach — ${activeJob.company}${
                      activeRoleTitle ? ` · ${activeRoleTitle}` : ''
                    }`
                  : 'Drafting General Outreach'}
              </h1>
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                title="Open Email & Gemini AI Settings"
                className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                  settings?.gmailConfigured
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-amber-200 bg-amber-50 text-amber-800'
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

            <div className="flex items-center gap-2 shrink-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleCopyEmail}
                disabled={!body.trim() && !subject.trim()}
                className="h-8 border-slate-200 text-xs text-slate-700"
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copied ? 'Copied' : 'Copy'}
              </Button>
              <Button
                type="submit"
                form="outreach-compose-form"
                size="sm"
                disabled={sending || !settings?.gmailConfigured}
                title={
                  !settings?.gmailConfigured
                    ? 'Configure Gmail SMTP in Email & AI Settings first'
                    : 'Send email via Gmail SMTP'
                }
                className="h-8 bg-indigo-600 hover:bg-indigo-700 text-white px-3.5 shadow-sm text-xs"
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

          <form
            id="outreach-compose-form"
            noValidate
            onSubmit={handleSend}
            className="flex flex-1 flex-col"
          >
            {/* From Row */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-2.5">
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
                  <span className="inline-flex items-center gap-1.5 text-xs text-amber-800">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    Gmail SMTP not configured
                  </span>
                )}
              </div>
              {!settings?.gmailConfigured && (
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  className="text-xs font-semibold text-indigo-600 hover:underline"
                >
                  Configure Gmail
                </button>
              )}
            </div>

            {/* To Row */}
            <div className="border-b border-slate-100 px-5 py-2">
              <div className="flex items-center gap-3">
                <label
                  htmlFor="outreach-to"
                  className="w-14 shrink-0 text-xs font-medium text-slate-500"
                >
                  To
                </label>
                <Input
                  ref={toInputRef}
                  id="outreach-to"
                  type="email"
                  value={to}
                  onChange={(e) => {
                    setTo(e.target.value);
                    if (errors.to) setErrors((p) => ({ ...p, to: undefined }));
                  }}
                  placeholder="talent@company.com"
                  aria-invalid={Boolean(errors.to)}
                  className="h-8 flex-1 border-0 bg-transparent px-0 text-sm text-slate-900 shadow-none placeholder:text-slate-400 focus-visible:ring-0"
                />
                {(activeJob?.contact_name ||
                  activeJob?.contact_person ||
                  activeJob?.recruiter_contact) && (
                  <span className="hidden sm:inline-block shrink-0 max-w-[180px] truncate rounded bg-slate-100 px-2 py-0.5 text-[11px] text-slate-700">
                    {activeJob.contact_name ||
                      activeJob.contact_person ||
                      activeJob.recruiter_contact}
                  </span>
                )}
              </div>
              {errors.to && (
                <p className="mt-1 pl-[68px] text-xs text-red-600">{errors.to}</p>
              )}
            </div>

            {/* Subject Row */}
            <div className="border-b border-slate-100 px-5 py-2">
              <div className="flex items-center gap-3">
                <label
                  htmlFor="outreach-subject"
                  className="w-14 shrink-0 text-xs font-medium text-slate-500"
                >
                  Subject
                </label>
                <Input
                  ref={subjectInputRef}
                  id="outreach-subject"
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

            {/* Body */}
            <div className="px-5 pt-4 pb-3 flex-1 flex flex-col">
              <label htmlFor="outreach-body" className="sr-only">
                Outreach Email Message
              </label>
              <Textarea
                ref={bodyInputRef}
                id="outreach-body"
                rows={11}
                value={body}
                onChange={(e) => {
                  setBody(e.target.value);
                  if (errors.body) setErrors((p) => ({ ...p, body: undefined }));
                }}
                placeholder="Write your email or use Gemini below to generate & refine with your selected key requirements..."
                aria-invalid={Boolean(errors.body)}
                className="min-h-[230px] flex-1 resize-none border-0 bg-transparent p-0 text-[14px] leading-[1.65] text-slate-800 shadow-none placeholder:text-slate-400 focus-visible:ring-0"
              />
              {errors.body && (
                <p className="mt-1.5 text-xs text-red-600">{errors.body}</p>
              )}

              <div className="pt-3 mt-2 border-t border-slate-100">
                <AttachmentPicker
                  attachments={attachments}
                  onChange={setAttachments}
                  disabled={sending}
                  compact
                />
              </div>

              {activeJob?.id && (
                <div className="pt-2.5 mt-2 border-t border-slate-100">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={updateFollowup}
                      onChange={(e) => setUpdateFollowup(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-slate-300 accent-indigo-600"
                    />
                    <span>
                      Update Last Follow-up date on {activeJob.company} after sending
                    </span>
                  </label>
                </div>
              )}
            </div>
          </form>

          {/* Bottom Inline Gemini Refine Dock */}
          <div className="mx-4 mb-4 rounded-xl border border-indigo-200/80 bg-indigo-50/45 p-3.5 space-y-2.5">
            {/* Email Type Toggle Pills + Model Tag */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {EMAIL_INTENTS.map((item) => {
                  const active = intent === item;
                  return (
                    <button
                      key={item}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleIntent(item)}
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                        active
                          ? 'border-indigo-300 bg-indigo-100 text-indigo-800'
                          : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'
                      }`}
                    >
                      <span>{item}</span>
                      {active && <X className="h-3 w-3 text-indigo-600" />}
                    </button>
                  );
                })}
                <span className="text-[11px] text-slate-500 pl-0.5">
                  {intent ? 'Click active to clear' : 'Optional · none selected'}
                </span>
              </div>

              {settings?.geminiModel && (
                <span className="rounded-full border border-indigo-200 bg-white px-2 py-0.5 text-[10px] font-medium text-indigo-700">
                  {settings.geminiModel}
                </span>
              )}
            </div>

            {!settings?.geminiConfigured && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-indigo-200 bg-white px-3 py-2 text-xs text-slate-700">
                <span>Add your Gemini API key to generate and refine drafts.</span>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:underline"
                >
                  <Settings className="h-3 w-3" />
                  Configure AI
                </button>
              </div>
            )}

            {/* Prompt Input + Refine Button */}
            <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 shadow-sm focus-within:border-indigo-300 focus-within:ring-2 focus-within:ring-indigo-500/15">
              <Sparkles className="h-4 w-4 shrink-0 text-indigo-600" />
              <Input
                ref={promptInputRef}
                value={promptInput}
                onChange={(e) => setPromptInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    runAiPrompt();
                  }
                }}
                aria-label="Gemini email prompt"
                placeholder={
                  hasDraft
                    ? 'Refine with Gemini (e.g., Make it punchier and emphasize Go)...'
                    : 'Tell Gemini what to draft (or click Generate to use role context)...'
                }
                className="h-8 flex-1 border-0 bg-transparent px-1 text-xs sm:text-sm text-slate-900 shadow-none placeholder:text-slate-400 focus-visible:ring-0"
              />
              <Button
                type="button"
                size="sm"
                disabled={generating}
                onClick={() => runAiPrompt()}
                className="h-8 bg-indigo-600 hover:bg-indigo-700 text-white px-3 text-xs shrink-0"
              >
                {generating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : null}
                {generating ? 'Drafting...' : hasDraft ? 'Refine' : 'Generate'}
              </Button>
            </div>

            {aiError && (
              <div
                role="alert"
                className="flex items-start justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
              >
                <span>{aiError}</span>
                <button
                  type="button"
                  onClick={() => setAiError('')}
                  aria-label="Dismiss error"
                  className="text-red-600 hover:text-red-900"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Quick Chips + Inline Version Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-2">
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
                    className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-700 transition-colors hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700 disabled:opacity-50"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>

              {revisions.length > 0 && (
                <div className="flex items-center gap-1 text-[11px] tabular-nums ml-auto">
                  {revisions.map((rev, idx) => {
                    const active = activeRevIndex === idx;
                    return (
                      <React.Fragment key={rev.id}>
                        {idx > 0 && <span className="text-slate-300">/</span>}
                        <button
                          type="button"
                          onClick={() => applyRevision(idx)}
                          title={rev.summary || rev.prompt}
                          className={`rounded px-1.5 py-0.5 transition-colors ${
                            active
                              ? 'bg-indigo-100 font-semibold text-indigo-700'
                              : 'text-slate-500 hover:text-slate-900'
                          }`}
                        >
                          v{idx + 1}
                        </button>
                      </React.Fragment>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* RIGHT PANE (~25% / col-span-3): Role Reference & Sent History */}
        <aside className="lg:col-span-3 space-y-4">
          {/* Card 1: Role Reference & Selectable Key Requirements */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Bookmark className="h-3.5 w-3.5 text-slate-500" />
                <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-700">
                  Role Reference
                </h2>
              </div>
              {activeJob?.status && (
                <Badge variant={STATUS_BADGE_VARIANT[activeJob.status] || 'neutral'}>
                  {activeJob.status}
                </Badge>
              )}
            </div>

            {activeJob ? (
              <>
                <div className="space-y-2">
                  {activeJob.career_page_url ? (
                    <a
                      href={activeJob.career_page_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 hover:border-slate-300"
                    >
                      <span>Company Career Page</span>
                      <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                    </a>
                  ) : (
                    <div className="flex w-full items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/60 px-3 py-1.5 text-[11px] text-slate-500">
                      No career page link saved
                    </div>
                  )}

                  {activeJobUrl ? (
                    <a
                      href={activeJobUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 hover:border-slate-300"
                    >
                      <span>Application Link</span>
                      <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                    </a>
                  ) : (
                    <div className="flex w-full items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/60 px-3 py-1.5 text-[11px] text-slate-500">
                      No application link saved
                    </div>
                  )}
                </div>

                {(activeJob.contact_name || activeJob.contact_email) && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs space-y-0.5">
                    <span className="text-[11px] font-medium text-slate-500">
                      Outreach Recipient
                    </span>
                    {activeJob.contact_name && (
                      <div className="font-medium text-slate-900 truncate">
                        {activeJob.contact_name}
                      </div>
                    )}
                    {activeJob.contact_email && (
                      <div className="text-[11px] text-slate-600 truncate">
                        {activeJob.contact_email}
                      </div>
                    )}
                  </div>
                )}

                {(activeJob.job_id || deadlineMeta) && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                    {activeJob.job_id ? (
                      <span className="font-mono font-medium text-slate-700">
                        Job ID: #{activeJob.job_id}
                      </span>
                    ) : (
                      <span className="text-slate-500">No Job ID</span>
                    )}
                    {deadlineMeta && (
                      <Badge variant={deadlineMeta.variant}>
                        {deadlineMeta.label}
                      </Badge>
                    )}
                  </div>
                )}

                {/* Selectable Key Requirements Checklist */}
                <div className="border-t border-slate-100 pt-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-800">
                      Key Requirements
                    </span>
                    {roleRequirements.length > 0 && (
                      <div className="flex items-center gap-1.5 text-[11px] tabular-nums">
                        <span className="text-slate-500">
                          {selectedReqIndices.length}/{roleRequirements.length}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedReqIndices(roleRequirements.map((_, i) => i))
                          }
                          className="font-medium text-indigo-600 hover:underline"
                        >
                          All
                        </button>
                        <span className="text-slate-300">/</span>
                        <button
                          type="button"
                          onClick={() => setSelectedReqIndices([])}
                          className="font-medium text-indigo-600 hover:underline"
                        >
                          Clear
                        </button>
                      </div>
                    )}
                  </div>

                  {roleRequirements.length > 0 ? (
                    <div className="max-h-52 overflow-y-auto space-y-1.5 pr-0.5">
                      {roleRequirements.map((reqText, idx) => {
                        const checked = selectedReqIndices.includes(idx);
                        return (
                          <button
                            key={`${idx}-${reqText.slice(0, 20)}`}
                            type="button"
                            role="checkbox"
                            aria-checked={checked}
                            onClick={() => toggleRequirement(idx)}
                            className={`flex w-full items-start gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs transition-colors ${
                              checked
                                ? 'border-indigo-200 bg-indigo-50/80 text-slate-900'
                                : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                            }`}
                          >
                            <span
                              className={`mt-0.5 flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border ${
                                checked
                                  ? 'border-indigo-600 bg-indigo-600 text-white'
                                  : 'border-slate-300 bg-white'
                              }`}
                            >
                              {checked && <Check className="h-2.5 w-2.5 stroke-[2.5]" />}
                            </span>
                            <span className="leading-snug">{reqText}</span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500">
                      No key requirements saved for this role yet.
                    </p>
                  )}
                </div>
              </>
            ) : (
              <p className="text-xs text-slate-500">
                Select a tracked role on the left to inspect its career page, application link, deadline, and key requirements.
              </p>
            )}
          </div>

          {/* Card 2: Sent History */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <History className="h-3.5 w-3.5 text-slate-500" />
                <h2 className="text-xs font-semibold text-slate-800">
                  Sent History ({displayedHistory.length})
                </h2>
              </div>

              {activeJob && (
                <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setHistoryScope('role')}
                    className={`rounded px-2 py-0.5 font-medium transition-colors ${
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
                    className={`rounded px-2 py-0.5 font-medium transition-colors ${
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

            <SentHistoryList
              items={displayedHistory}
              loading={loadingHistory}
              showCompanyMeta={!activeJob || historyScope === 'all'}
              onReuseItem={handleReuseSentEmail}
              emptyText={
                activeJob && historyScope === 'role'
                  ? `No emails sent yet for ${activeJob.company}${
                      activeRoleTitle ? ` — ${activeRoleTitle}` : ''
                    }.`
                  : 'No emails sent yet.'
              }
              maxHeightClass="max-h-72"
            />
          </div>
        </aside>
      </div>

      <EmailSettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        onSaved={(updated) => setSettings(updated)}
      />
    </div>
  );
}

export default OutreachWorkspace;
