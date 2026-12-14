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
  RotateCcw,
  Mail,
  AlertCircle,
  Wand2,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from './ui/dialog';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Textarea } from './ui/textarea';
import { Badge } from './ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from './ui/select';
import { useToast } from './ui/toast';
import { EmailSettingsDialog } from './EmailSettingsDialog';
import { formatDisplayDate, getJobs } from '../api/jobs';
import {
  EMAIL_INTENTS,
  QUICK_REFINE_PROMPTS,
  extractEmailAddress,
  getEmailSettings,
  generateAiEmailDraft,
  sendEmailViaGmail,
  getEmailHistory,
} from '../api/email';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const defaultIntentForJob = (job) => {
  const s = (job?.status || job?.application_status || '').toLowerCase();
  if (s.includes('referral')) return 'Referral Request';
  if (s === 'applied' || s === 'in progress') return 'Application Follow-up';
  return 'Cold Outreach';
};

export function EmailComposeModal({
  open,
  onOpenChange,
  job = null,
  allJobs = null,
  onSent,
}) {
  const { toast } = useToast();
  const [knownJobs, setKnownJobs] = useState(
    Array.isArray(allJobs) ? allJobs : []
  );
  const [selectedJobId, setSelectedJobId] = useState('');

  const [to, setTo] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [updateFollowup, setUpdateFollowup] = useState(true);

  const [intent, setIntent] = useState('Cold Outreach');
  const [promptInput, setPromptInput] = useState('');
  const [revisions, setRevisions] = useState([]);
  const [activeRevIndex, setActiveRevIndex] = useState(-1);

  const [settings, setSettings] = useState(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [historyItems, setHistoryItems] = useState([]);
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
    if (selectedJobId && selectedJobId !== '__none__') {
      return (
        knownJobs.find((j) => String(j.id) === String(selectedJobId)) || null
      );
    }
    return null;
  }, [job, selectedJobId, knownJobs]);

  const refreshSettingsAndHistory = async (targetJobId) => {
    try {
      const [cfg, hist] = await Promise.all([
        getEmailSettings(),
        getEmailHistory(targetJobId || null),
      ]);
      setSettings(cfg);
      setHistoryItems(Array.isArray(hist) ? hist : []);
    } catch {
      // Keep UI usable even if settings load fails
    }
  };

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setCopied(false);
    setPromptInput('');
    setRevisions([]);
    setActiveRevIndex(-1);
    setShowHistory(false);

    const initialId = job?.id ? String(job.id) : '__none__';
    setSelectedJobId(initialId);
    setIntent(defaultIntentForJob(job));
    setTo(extractEmailAddress(job?.contact_person || job?.recruiter_contact || ''));
    setSubject('');
    setBody('');
    setUpdateFollowup(true);

    if (!Array.isArray(allJobs)) {
      getJobs()
        .then((rows) => setKnownJobs(rows))
        .catch(() => {});
    }

    refreshSettingsAndHistory(job?.id || null);
  }, [open, job, allJobs]);

  const handleSelectRole = (nextId) => {
    setSelectedJobId(nextId);
    const found =
      nextId === '__none__'
        ? null
        : knownJobs.find((j) => String(j.id) === String(nextId)) || null;
    if (found) {
      setIntent(defaultIntentForJob(found));
      const foundEmail = extractEmailAddress(
        found.contact_person || found.recruiter_contact || ''
      );
      if (foundEmail) setTo(foundEmail);
      getEmailHistory(found.id)
        .then((h) => setHistoryItems(Array.isArray(h) ? h : []))
        .catch(() => {});
    } else {
      getEmailHistory(null)
        .then((h) => setHistoryItems(Array.isArray(h) ? h : []))
        .catch(() => {});
    }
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
      setGenerating(true);
      const res = await generateAiEmailDraft({
        jobId: activeJob?.id || null,
        jobContext: activeJob
          ? {
              company: activeJob.company,
              role: activeJob.role || activeJob.role_title,
              job_id: activeJob.job_id,
              city: activeJob.city,
              status: activeJob.status || activeJob.application_status,
              job_url: activeJob.job_url || activeJob.job_posting_url,
              career_page_url: activeJob.career_page_url,
              recruiter_contact:
                activeJob.contact_person || activeJob.recruiter_contact,
              key_requirements: activeJob.key_requirements || [],
              notes: activeJob.notes,
            }
          : {},
        intent,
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

      const entry = {
        id: `${Date.now()}`,
        prompt: instruction || `${intent} draft`,
        summary: res.summary || 'Updated draft',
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
      await sendEmailViaGmail({
        to: to.trim(),
        subject: subject.trim(),
        body: body.trim(),
        jobId: activeJob?.id || null,
        company: activeJob?.company || null,
        roleTitle: activeJob?.role || activeJob?.role_title || null,
        updateFollowup: Boolean(activeJob?.id && updateFollowup),
      });

      toast({
        title: 'Email sent via Gmail',
        description: `Delivered to ${to.trim()}.`,
        variant: 'success',
      });
      onSent?.();
      onOpenChange(false);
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

  const reqCount = Array.isArray(activeJob?.key_requirements)
    ? activeJob.key_requirements.length
    : 0;

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-5xl max-h-[92vh] flex flex-col p-0 overflow-hidden">
          <DialogHeader className="border-b bg-zinc-50/70 px-6 py-4 pr-12">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <DialogTitle className="flex items-center gap-2">
                  <Mail className="h-4 w-4 text-primary shrink-0" />
                  <span>
                    {activeJob
                      ? `Email ${activeJob.company}`
                      : 'Compose Outreach Email'}
                  </span>
                </DialogTitle>
                <DialogDescription className="truncate">
                  {activeJob
                    ? [
                        activeJob.role || activeJob.role_title,
                        activeJob.job_id ? `#${activeJob.job_id}` : null,
                      ]
                        .filter(Boolean)
                        .join(' · ') || 'Draft with Gemini AI and send via Gmail SMTP'
                    : 'Draft with Gemini AI iteratively and send directly via Gmail SMTP.'}
                </DialogDescription>
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setSettingsOpen(true)}
                className="h-8 text-xs bg-background shrink-0"
              >
                <Settings className="h-3.5 w-3.5" />
                Email & AI Settings
              </Button>
            </div>
          </DialogHeader>

          <form
            noValidate
            onSubmit={handleSend}
            className="flex flex-1 flex-col overflow-hidden"
          >
            <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x">
              {/* Left: Compose Fields */}
              <div className="lg:col-span-7 p-5 sm:p-6 space-y-4 flex flex-col">
                {/* Optional Role Context Picker when opened without a locked job */}
                {!job && knownJobs.length > 0 && (
                  <div className="space-y-1.5">
                    <Label htmlFor="compose-role-select">
                      Target Application (optional context)
                    </Label>
                    <Select
                      value={selectedJobId || '__none__'}
                      onValueChange={handleSelectRole}
                    >
                      <SelectTrigger id="compose-role-select">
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
                )}

                {/* From status bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-zinc-50/70 px-3 py-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-medium text-muted-foreground">
                      From:
                    </span>
                    {settings?.gmailConfigured ? (
                      <span className="font-medium text-foreground truncate">
                        {settings.senderName
                          ? `${settings.senderName} <${settings.gmailUser}>`
                          : settings.gmailUser}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-amber-800">
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                        Gmail SMTP not configured yet
                      </span>
                    )}
                  </div>
                  {!settings?.gmailConfigured && (
                    <button
                      type="button"
                      onClick={() => setSettingsOpen(true)}
                      className="font-semibold text-primary hover:underline shrink-0"
                    >
                      Configure Gmail
                    </button>
                  )}
                </div>

                {/* To */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="compose-to">
                      To <span className="text-destructive">*</span>
                    </Label>
                    {(activeJob?.contact_person || activeJob?.recruiter_contact) && (
                      <span className="text-[11px] text-muted-foreground truncate max-w-[240px]">
                        Contact:{' '}
                        {activeJob.contact_person || activeJob.recruiter_contact}
                      </span>
                    )}
                  </div>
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
                  />
                  {errors.to && (
                    <p className="text-xs text-destructive">{errors.to}</p>
                  )}
                </div>

                {/* Subject */}
                <div className="space-y-1.5">
                  <Label htmlFor="compose-subject">
                    Subject <span className="text-destructive">*</span>
                  </Label>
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
                    placeholder="Application for Frontend Developer — ..."
                    aria-invalid={Boolean(errors.subject)}
                  />
                  {errors.subject && (
                    <p className="text-xs text-destructive">{errors.subject}</p>
                  )}
                </div>

                {/* Body */}
                <div className="space-y-1.5 flex-1 flex flex-col">
                  <Label htmlFor="compose-body">
                    Message <span className="text-destructive">*</span>
                  </Label>
                  <Textarea
                    ref={bodyInputRef}
                    id="compose-body"
                    rows={10}
                    value={body}
                    onChange={(e) => {
                      setBody(e.target.value);
                      if (errors.body) {
                        setErrors((p) => ({ ...p, body: undefined }));
                      }
                    }}
                    placeholder="Write your message or use Gemini AI on the right to draft and refine iteratively..."
                    className="flex-1 min-h-[210px] leading-relaxed"
                    aria-invalid={Boolean(errors.body)}
                  />
                  {errors.body && (
                    <p className="text-xs text-destructive">{errors.body}</p>
                  )}
                </div>

                {activeJob?.id && (
                  <label className="inline-flex items-center gap-2 text-xs text-muted-foreground cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={updateFollowup}
                      onChange={(e) => setUpdateFollowup(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-input accent-primary"
                    />
                    <span>
                      Update Last Follow-up date on {activeJob.company} after sending
                    </span>
                  </label>
                )}

                {/* Sent Email History */}
                {historyItems.length > 0 && (
                  <div className="border-t pt-3">
                    <button
                      type="button"
                      onClick={() => setShowHistory((v) => !v)}
                      aria-expanded={showHistory}
                      className="flex w-full items-center justify-between text-xs font-medium text-muted-foreground hover:text-foreground"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <History className="h-3.5 w-3.5" />
                        Sent History ({historyItems.length})
                      </span>
                      {showHistory ? (
                        <ChevronDown className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5" />
                      )}
                    </button>
                    {showHistory && (
                      <div className="mt-2.5 max-h-36 overflow-y-auto divide-y rounded-lg border bg-zinc-50/50">
                        {historyItems.map((item) => (
                          <div key={item.id} className="px-3 py-2 text-xs space-y-0.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-medium text-foreground truncate">
                                {item.subject}
                              </span>
                              <span className="text-[11px] text-muted-foreground tabular-nums shrink-0">
                                {formatDisplayDate(item.sent_at)}
                              </span>
                            </div>
                            <div className="text-[11px] text-muted-foreground truncate">
                              To: {item.recipient_email}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Right: Gemini AI Iterative Compose Assistant */}
              <aside className="lg:col-span-5 bg-purple-50/25 p-5 sm:p-6 space-y-4 flex flex-col">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                    <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-purple-100 text-purple-700">
                      <Sparkles className="h-4 w-4" />
                    </div>
                    <div>
                      <h2 className="text-sm font-semibold leading-none">
                        Help me write
                      </h2>
                      <p className="mt-0.5 text-[11px] font-normal text-muted-foreground">
                        Gemini iterative drafting
                      </p>
                    </div>
                  </div>
                  {settings?.geminiModel && (
                    <Badge variant="referral" className="text-[10px]">
                      {settings.geminiModel}
                    </Badge>
                  )}
                </div>

                {!settings?.geminiConfigured && (
                  <div className="rounded-xl border border-purple-200 bg-purple-50/80 p-3.5 space-y-2">
                    <p className="text-xs text-purple-950">
                      Add your Gemini API key to generate tailored drafts and refine them iteratively.
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setSettingsOpen(true)}
                      className="h-7 bg-white text-xs border-purple-200 text-purple-900 hover:bg-purple-100/50"
                    >
                      <Settings className="h-3 w-3" />
                      Add Gemini API Key
                    </Button>
                  </div>
                )}

                {/* Context summary pills */}
                <div className="flex flex-wrap gap-1.5">
                  {activeJob ? (
                    <>
                      <Badge variant="outline" className="bg-background">
                        {activeJob.company}
                      </Badge>
                      {(activeJob.role || activeJob.role_title) && (
                        <Badge variant="outline" className="bg-background">
                          {activeJob.role || activeJob.role_title}
                        </Badge>
                      )}
                      {activeJob.job_id && (
                        <Badge variant="outline" className="bg-background font-mono">
                          #{activeJob.job_id}
                        </Badge>
                      )}
                      {reqCount > 0 && (
                        <Badge variant="outline" className="bg-background">
                          {reqCount} {reqCount === 1 ? 'requirement' : 'requirements'}
                        </Badge>
                      )}
                    </>
                  ) : (
                    <Badge variant="outline" className="bg-background">
                      General outreach
                    </Badge>
                  )}
                  {settings?.senderProfile && (
                    <Badge variant="success">Profile loaded</Badge>
                  )}
                </div>

                {/* Email Intent Pills */}
                <div className="space-y-1.5">
                  <Label className="text-xs">Email Type</Label>
                  <div className="flex flex-wrap gap-1.5">
                    {EMAIL_INTENTS.map((item) => {
                      const active = intent === item;
                      return (
                        <button
                          key={item}
                          type="button"
                          onClick={() => setIntent(item)}
                          className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                            active
                              ? 'border-purple-300 bg-purple-100 text-purple-950'
                              : 'border-border bg-background text-muted-foreground hover:text-foreground'
                          }`}
                        >
                          {item}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Iterative Prompt Input */}
                <div className="space-y-2 rounded-xl border bg-background p-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                  <Label htmlFor="ai-prompt-input" className="text-xs">
                    {hasDraft
                      ? 'Refine this draft (iterative prompt)'
                      : 'Tell Gemini what to write'}
                  </Label>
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
                        ? 'e.g. Mention my 3 years with React & TypeScript and make the opening punchier...'
                        : 'e.g. Write a crisp referral request referencing the key requirements...'
                    }
                    className="text-xs sm:text-sm"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-muted-foreground">
                      Press Enter to {hasDraft ? 'refine' : 'generate'}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      disabled={generating}
                      onClick={() => runAiPrompt()}
                      className="h-8 bg-purple-700 hover:bg-purple-800 text-white"
                    >
                      {generating ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Wand2 className="h-3.5 w-3.5" />
                      )}
                      {generating
                        ? 'Drafting...'
                        : hasDraft
                        ? 'Refine Draft'
                        : 'Generate Draft'}
                    </Button>
                  </div>
                </div>

                {/* Quick Refine Chips (shown whenever a draft exists) */}
                {hasDraft && (
                  <div className="space-y-1.5">
                    <Label className="text-xs">Quick refinements</Label>
                    <div className="flex flex-wrap gap-1.5">
                      {QUICK_REFINE_PROMPTS.map((chip) => (
                        <button
                          key={chip.label}
                          type="button"
                          disabled={generating}
                          onClick={() => runAiPrompt(chip.prompt)}
                          className="rounded-full border border-purple-200 bg-background px-2.5 py-1 text-[11px] font-medium text-purple-900 transition-colors hover:bg-purple-100/70 disabled:opacity-50"
                        >
                          {chip.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Iterative Revision History */}
                {revisions.length > 0 && (
                  <div className="space-y-2 border-t pt-3">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
                        <RotateCcw className="h-3.5 w-3.5 text-purple-700" />
                        Draft Versions
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {revisions.map((rev, idx) => (
                          <button
                            key={rev.id}
                            type="button"
                            onClick={() => applyRevision(idx)}
                            className={`rounded px-2 py-0.5 text-[11px] font-semibold tabular-nums transition-colors ${
                              activeRevIndex === idx
                                ? 'bg-purple-700 text-white'
                                : 'border bg-background text-muted-foreground hover:text-foreground'
                            }`}
                          >
                            v{idx + 1}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="max-h-28 overflow-y-auto space-y-1 text-[11px] text-muted-foreground">
                      {revisions.map((rev, idx) => (
                        <button
                          key={rev.id}
                          type="button"
                          onClick={() => applyRevision(idx)}
                          className={`block w-full text-left rounded px-2 py-1 truncate transition-colors ${
                            activeRevIndex === idx
                              ? 'bg-purple-100/80 text-purple-950 font-medium'
                              : 'hover:bg-background'
                          }`}
                        >
                          v{idx + 1}: {rev.prompt}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </aside>
            </div>

            <DialogFooter className="border-t bg-zinc-50/70 px-4 sm:px-6 py-3.5 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full sm:w-auto"
                onClick={handleCopyEmail}
                disabled={!body.trim() && !subject.trim()}
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copied ? 'Copied' : 'Copy Email'}
              </Button>

              <div className="flex w-full sm:w-auto items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1 sm:flex-initial"
                  onClick={() => onOpenChange(false)}
                  disabled={sending}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  className="flex-1 sm:flex-initial"
                  disabled={sending || !settings?.gmailConfigured}
                  title={
                    !settings?.gmailConfigured
                      ? 'Configure Gmail SMTP in Email & AI Settings first'
                      : 'Send email via Gmail SMTP'
                  }
                >
                  {sending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  {sending ? 'Sending...' : 'Send via Gmail'}
                </Button>
              </div>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <EmailSettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        onSaved={(updated) => setSettings(updated)}
      />
    </>
  );
}

export default EmailComposeModal;
