import React, { useEffect, useMemo, useRef, useState } from 'react';
import dayjs from 'dayjs';
import {
  ExternalLink,
  Copy,
  Check,
  Trash2,
  ChevronDown,
  ChevronRight,
  Plus,
  Building2,
  Link2,
} from 'lucide-react';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
} from './ui/sheet';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Textarea } from './ui/textarea';
import { Label } from './ui/label';
import { Badge } from './ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from './ui/select';
import { useToast } from './ui/toast';
import { ConfirmDialog } from './ConfirmDialog';
import {
  getJobs,
  createJob,
  updateJob,
  deleteJob,
  formatDateInput,
  safeExternalUrl,
  STATUS_LIST,
  STATUS_BADGE_VARIANT,
  PRIORITY_LIST,
  COMPANY_TYPES,
  STAGES_LIST,
  COMMON_CITIES,
} from '../api/jobs';

const EMPTY_FORM = {
  company: '',
  role: '',
  status: 'To Apply',
  priority: 'Medium',
  company_type: '',
  city: '',
  career_page_url: '',
  current_stage: 'Not Started',
  application_date: '',
  last_follow_up: '',
  follow_up_date: '',
  interview_date: '',
  interview_time: '',
  interview_round: '',
  job_url: '',
  source: '',
  contact_person: '',
  outcome: '',
  reapply_eligible_date: '',
  notes: '',
};

const toDateInput = formatDateInput;
const toTimeInput = (val) => (val ? String(val).slice(0, 5) : '');

const jobToForm = (job) => ({
  company: job.company || '',
  role: job.role || job.role_title || '',
  status: job.status || job.application_status || 'To Apply',
  priority: job.priority || 'Medium',
  company_type: job.company_type || '',
  city: job.city || '',
  career_page_url: job.career_page_url || '',
  current_stage: job.current_stage || 'Not Started',
  application_date: toDateInput(job.application_date || job.date_applied),
  last_follow_up: toDateInput(job.last_follow_up || job.last_followup),
  follow_up_date: toDateInput(job.follow_up_date || job.next_followup),
  interview_date: toDateInput(job.interview_date),
  interview_time: toTimeInput(job.interview_time),
  interview_round: job.interview_round || '',
  job_url: job.job_url || job.job_posting_url || '',
  source: job.source || job.source_referral || '',
  contact_person: job.contact_person || job.recruiter_contact || '',
  outcome: job.outcome || '',
  reapply_eligible_date: toDateInput(job.reapply_eligible_date),
  notes: job.notes || '',
});

export function JobSheet({
  open,
  onOpenChange,
  jobToEdit,
  prefillCompany = null,
  allJobs = null,
  onSuccess,
}) {
  const { toast } = useToast();
  const [activeJob, setActiveJob] = useState(jobToEdit);
  const [form, setForm] = useState(EMPTY_FORM);
  const [initialForm, setInitialForm] = useState(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [discardConfirmOpen, setDiscardConfirmOpen] = useState(false);
  const [pendingSwitchAction, setPendingSwitchAction] = useState(null);
  const [copiedField, setCopiedField] = useState(null);
  const [showExtended, setShowExtended] = useState(false);
  const [errors, setErrors] = useState({});
  const [knownJobs, setKnownJobs] = useState(Array.isArray(allJobs) ? allJobs : []);
  const touchedCompanyMetaRef = useRef({
    city: false,
    company_type: false,
    career_page_url: false,
  });

  const companyInputRef = useRef(null);
  const roleInputRef = useRef(null);
  const careerUrlInputRef = useRef(null);
  const jobUrlInputRef = useRef(null);

  const isEditMode = Boolean(activeJob && (activeJob.id || activeJob._id));

  const isDirty = Object.keys(EMPTY_FORM).some(
    (key) =>
      String(form[key] ?? '').trim() !== String(initialForm[key] ?? '').trim()
  );

  useEffect(() => {
    if (Array.isArray(allJobs)) {
      setKnownJobs(allJobs);
    }
  }, [allJobs]);

  useEffect(() => {
    if (!open) return;
    if (!Array.isArray(allJobs)) {
      getJobs()
        .then((rows) => setKnownJobs(rows))
        .catch(() => {});
    }
  }, [open, allJobs]);

  const companyDirectory = useMemo(() => {
    const map = new Map();
    knownJobs.forEach((job) => {
      const name = (job.company || '').trim();
      if (!name) return;
      const key = name.toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          company: name,
          city: job.city || '',
          company_type: job.company_type || '',
          career_page_url: job.career_page_url || '',
          roles: [],
        });
      }
      const entry = map.get(key);
      if (!entry.city && job.city) entry.city = job.city;
      if (!entry.company_type && job.company_type) entry.company_type = job.company_type;
      if (!entry.career_page_url && job.career_page_url) {
        entry.career_page_url = job.career_page_url;
      }
      entry.roles.push(job);
    });
    return map;
  }, [knownJobs]);

  const companyOptions = useMemo(
    () =>
      Array.from(companyDirectory.values())
        .map((c) => c.company)
        .sort((a, b) => a.localeCompare(b)),
    [companyDirectory]
  );

  const matchedCompany = useMemo(() => {
    const key = form.company.trim().toLowerCase();
    if (!key) return null;
    return companyDirectory.get(key) || null;
  }, [form.company, companyDirectory]);

  const applyFormSnapshot = (nextForm, nextActiveJob) => {
    setActiveJob(nextActiveJob);
    setForm(nextForm);
    setInitialForm(nextForm);
    setErrors({});
    setConfirmingDelete(false);
    setCopiedField(null);
    touchedCompanyMetaRef.current = {
      city: Boolean(nextForm.city),
      company_type: Boolean(nextForm.company_type),
      career_page_url: Boolean(nextForm.career_page_url),
    };
    const hasExtendedData = Boolean(
      nextForm.last_follow_up ||
        nextForm.follow_up_date ||
        nextForm.interview_date ||
        nextForm.interview_round ||
        nextForm.contact_person ||
        nextForm.source ||
        nextForm.outcome ||
        nextForm.reapply_eligible_date ||
        (nextForm.current_stage && nextForm.current_stage !== 'Not Started')
    );
    setShowExtended(hasExtendedData);
  };

  useEffect(() => {
    if (!open) return;
    setDiscardConfirmOpen(false);
    setPendingSwitchAction(null);

    if (jobToEdit) {
      applyFormSnapshot(jobToForm(jobToEdit), jobToEdit);
    } else if (prefillCompany) {
      const next = {
        ...EMPTY_FORM,
        company: prefillCompany.company || '',
        city: prefillCompany.city || '',
        company_type: prefillCompany.company_type || '',
        career_page_url: prefillCompany.career_page_url || '',
      };
      applyFormSnapshot(next, null);
      setTimeout(() => roleInputRef.current?.focus(), 60);
    } else {
      applyFormSnapshot(EMPTY_FORM, null);
    }
  }, [open, jobToEdit, prefillCompany]);

  const runWithDirtyCheck = (action) => {
    if (submitting || discardConfirmOpen) return;
    if (isDirty) {
      setPendingSwitchAction(() => action);
      setDiscardConfirmOpen(true);
      return;
    }
    action();
  };

  const requestClose = () => {
    runWithDirtyCheck(() => onOpenChange(false));
  };

  const handleConfirmDiscard = () => {
    setDiscardConfirmOpen(false);
    const action = pendingSwitchAction;
    setPendingSwitchAction(null);
    if (action) {
      action();
    } else {
      onOpenChange(false);
    }
  };

  const handleStartAddRoleForCompany = () => {
    const companyName = form.company.trim() || activeJob?.company || '';
    const existing = companyDirectory.get(companyName.toLowerCase());
    const next = {
      ...EMPTY_FORM,
      company: companyName,
      city: form.city || existing?.city || '',
      company_type: form.company_type || existing?.company_type || '',
      career_page_url:
        form.career_page_url || existing?.career_page_url || '',
    };
    runWithDirtyCheck(() => {
      applyFormSnapshot(next, null);
      setTimeout(() => roleInputRef.current?.focus(), 40);
    });
  };

  const handleSwitchToRole = (roleJob) => {
    if (activeJob && String(activeJob.id) === String(roleJob.id)) return;
    runWithDirtyCheck(() => {
      applyFormSnapshot(jobToForm(roleJob), roleJob);
    });
  };

  const setField = (key, value) => {
    if (
      key === 'city' ||
      key === 'company_type' ||
      key === 'career_page_url'
    ) {
      touchedCompanyMetaRef.current[key] = Boolean(String(value).trim());
    }

    setForm((prev) => {
      const next = { ...prev, [key]: value };
      if (
        key === 'status' &&
        (value === 'Applied' || value === 'In Progress') &&
        !prev.application_date
      ) {
        next.application_date = dayjs().format('YYYY-MM-DD');
      }
      if (key === 'company' && !isEditMode) {
        const match = companyDirectory.get(String(value).trim().toLowerCase());
        if (match) {
          if (!touchedCompanyMetaRef.current.city && !prev.city && match.city) {
            next.city = match.city;
          }
          if (
            !touchedCompanyMetaRef.current.company_type &&
            !prev.company_type &&
            match.company_type
          ) {
            next.company_type = match.company_type;
          }
          if (
            !touchedCompanyMetaRef.current.career_page_url &&
            !prev.career_page_url &&
            match.career_page_url
          ) {
            next.career_page_url = match.career_page_url;
          }
        }
      }
      return next;
    });

    if (errors[key]) {
      setErrors((prev) => ({ ...prev, [key]: undefined }));
    }
  };

  const handleCopyUrl = async (fieldKey, value) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(fieldKey);
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      toast({
        title: 'Copy failed',
        description: 'Could not copy URL to clipboard.',
        variant: 'destructive',
      });
    }
  };

  const extendedFilledCount = useMemo(() => {
    const keys = [
      'last_follow_up',
      'follow_up_date',
      'interview_date',
      'interview_time',
      'interview_round',
      'contact_person',
      'source',
      'outcome',
      'reapply_eligible_date',
    ];
    let count = keys.filter((k) => Boolean(String(form[k] ?? '').trim())).length;
    if (form.application_date) count += 1;
    if (form.current_stage && form.current_stage !== 'Not Started') count += 1;
    return count;
  }, [form]);

  const validate = () => {
    const nextErrors = {};
    if (!form.company.trim()) {
      nextErrors.company = 'Company name is required.';
    }
    if (form.career_page_url.trim() && !safeExternalUrl(form.career_page_url)) {
      nextErrors.career_page_url =
        'Enter a valid URL starting with http:// or https://';
    }
    if (form.job_url.trim() && !safeExternalUrl(form.job_url)) {
      nextErrors.job_url =
        'Enter a valid URL starting with http:// or https://';
    }
    setErrors(nextErrors);

    if (nextErrors.company) {
      companyInputRef.current?.focus();
      return false;
    }
    if (nextErrors.career_page_url) {
      careerUrlInputRef.current?.focus();
      return false;
    }
    if (nextErrors.job_url) {
      jobUrlInputRef.current?.focus();
      return false;
    }
    return true;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    if (!validate()) return;

    try {
      setSubmitting(true);
      const payload = {
        ...form,
        company: form.company.trim(),
        career_page_url: form.career_page_url.trim() || null,
        job_url: form.job_url.trim() || null,
        interview_time:
          form.interview_time && form.interview_time.length === 5
            ? `${form.interview_time}:00`
            : form.interview_time || null,
        sync_career_page: true,
      };

      if (isEditMode) {
        const id = activeJob.id || activeJob._id;
        await updateJob(id, payload);
        toast({
          title: 'Saved',
          description: `Updated ${payload.company}${payload.role ? ` — ${payload.role}` : ''}.`,
          variant: 'success',
        });
      } else {
        await createJob(payload);
        toast({
          title: 'Application added',
          description: `${payload.company}${payload.role ? ` — ${payload.role}` : ''} added.`,
          variant: 'success',
        });
      }
      onSuccess?.();
      onOpenChange(false);
    } catch (err) {
      toast({
        title: 'Save failed',
        description:
          err.response?.data?.error ||
          err.response?.data?.message ||
          'Check that the server is running and try again.',
        variant: 'destructive',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!isEditMode || submitting) return;
    const id = activeJob.id || activeJob._id;
    try {
      setSubmitting(true);
      await deleteJob(id);
      toast({
        title: 'Deleted',
        description: `Removed ${activeJob.company}${activeJob.role ? ` (${activeJob.role})` : ''}.`,
      });
      onSuccess?.();
      onOpenChange(false);
    } catch {
      toast({
        title: 'Delete failed',
        description: 'Could not remove this application.',
        variant: 'destructive',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const companyRoles = matchedCompany?.roles || [];

  return (
    <>
      <Sheet
        open={open}
        onOpenChange={(nextOpen) => {
          if (submitting) return;
          if (!nextOpen) {
            requestClose();
          } else {
            onOpenChange(true);
          }
        }}
      >
        <SheetContent
          className="sm:max-w-xl p-0"
          onInteractOutside={(e) => {
            if (discardConfirmOpen) e.preventDefault();
          }}
          onEscapeKeyDown={(e) => {
            if (discardConfirmOpen) e.preventDefault();
          }}
        >
          <SheetHeader className="space-y-1.5">
            <div className="flex items-start justify-between gap-3 pr-8">
              <div className="min-w-0">
                <SheetTitle className="truncate">
                  {isEditMode
                    ? activeJob.company
                    : prefillCompany?.company
                    ? `Add Role at ${prefillCompany.company}`
                    : 'Add Application'}
                </SheetTitle>
                <SheetDescription className="truncate">
                  {isEditMode
                    ? activeJob.role || 'Update role details, links, or status.'
                    : 'Track a role, company career page, and application link.'}
                </SheetDescription>
              </div>
              {isEditMode && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="shrink-0"
                  onClick={handleStartAddRoleForCompany}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Role
                </Button>
              )}
            </div>
          </SheetHeader>

          <form
            noValidate
            onSubmit={handleSubmit}
            className="flex flex-1 flex-col overflow-hidden"
          >
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
              {/* Existing Roles at this Company */}
              {companyRoles.length > 0 && (
                <div className="rounded-lg border bg-zinc-50/80 px-3.5 py-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-foreground">
                      {companyRoles.length}{' '}
                      {companyRoles.length === 1 ? 'role' : 'roles'} tracked at{' '}
                      {matchedCompany.company}
                    </span>
                    {!isEditMode && (
                      <span className="text-muted-foreground">
                        Adding another role
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {companyRoles.map((r) => {
                      const isCurrent =
                        isEditMode && String(r.id) === String(activeJob.id);
                      const status = r.status || 'To Apply';
                      return (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => handleSwitchToRole(r)}
                          className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                            isCurrent
                              ? 'border-primary/40 bg-primary/10 font-medium text-primary'
                              : 'border-border bg-background text-foreground hover:bg-zinc-100'
                          }`}
                        >
                          <span className="truncate max-w-[170px]">
                            {r.role || 'Role unspecified'}
                          </span>
                          <Badge
                            variant={STATUS_BADGE_VARIANT[status] || 'neutral'}
                            className="px-1.5 py-0 text-[10px]"
                          >
                            {status}
                          </Badge>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Essential Fields */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="job-company">
                    Company <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    ref={companyInputRef}
                    id="job-company"
                    list="company-suggestions"
                    value={form.company}
                    onChange={(e) => setField('company', e.target.value)}
                    placeholder="e.g. Google, Atlassian"
                    aria-invalid={Boolean(errors.company)}
                  />
                  <datalist id="company-suggestions">
                    {companyOptions.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                  {errors.company && (
                    <p className="text-xs text-destructive">{errors.company}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="job-role">Role / Position</Label>
                  <Input
                    ref={roleInputRef}
                    id="job-role"
                    value={form.role}
                    onChange={(e) => setField('role', e.target.value)}
                    placeholder="e.g. Frontend Developer, Fullstack Developer"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="job-status">Status</Label>
                  <Select
                    value={form.status}
                    onValueChange={(val) => setField('status', val)}
                  >
                    <SelectTrigger id="job-status">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {STATUS_LIST.map((s) => (
                        <SelectItem key={s} value={s}>
                          {s}
                        </SelectItem>
                      ))}
                      {form.status && !STATUS_LIST.includes(form.status) && (
                        <SelectItem value={form.status}>{form.status}</SelectItem>
                      )}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="job-priority">Priority</Label>
                  <Select
                    value={form.priority}
                    onValueChange={(val) => setField('priority', val)}
                  >
                    <SelectTrigger id="job-priority">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {PRIORITY_LIST.map((p) => (
                        <SelectItem key={p} value={p}>
                          {p}
                        </SelectItem>
                      ))}
                      {form.priority && !PRIORITY_LIST.includes(form.priority) && (
                        <SelectItem value={form.priority}>{form.priority}</SelectItem>
                      )}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="job-city">City</Label>
                  <Input
                    id="job-city"
                    list="city-suggestions"
                    value={form.city}
                    onChange={(e) => setField('city', e.target.value)}
                    placeholder="Bengaluru, Remote..."
                  />
                  <datalist id="city-suggestions">
                    {COMMON_CITIES.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="job-type">Company Type</Label>
                  <Select
                    value={form.company_type || '__empty__'}
                    onValueChange={(val) =>
                      setField('company_type', val === '__empty__' ? '' : val)
                    }
                  >
                    <SelectTrigger id="job-type">
                      <SelectValue placeholder="Select type" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__empty__">Unspecified</SelectItem>
                      {COMPANY_TYPES.map((t) => (
                        <SelectItem key={t} value={t}>
                          {t}
                        </SelectItem>
                      ))}
                      {form.company_type &&
                        !COMPANY_TYPES.includes(form.company_type) && (
                          <SelectItem value={form.company_type}>
                            {form.company_type}
                          </SelectItem>
                        )}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Links Section: Career Page + Role Application Link */}
              <div className="space-y-4 rounded-lg border bg-zinc-50/50 p-3.5">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <Label
                      htmlFor="career-page-url"
                      className="inline-flex items-center gap-1.5"
                    >
                      <Building2 className="h-3.5 w-3.5 text-muted-foreground" />
                      Company Career Page Link
                    </Label>
                    <span className="text-[11px] text-muted-foreground">
                      Shared across roles at this company
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Input
                      ref={careerUrlInputRef}
                      id="career-page-url"
                      type="url"
                      value={form.career_page_url}
                      onChange={(e) =>
                        setField('career_page_url', e.target.value)
                      }
                      placeholder="https://careers.company.com"
                      className="bg-background"
                      aria-invalid={Boolean(errors.career_page_url)}
                    />
                    {form.career_page_url && (
                      <>
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          onClick={() =>
                            handleCopyUrl('career', form.career_page_url)
                          }
                          aria-label="Copy career page URL"
                        >
                          {copiedField === 'career' ? (
                            <Check className="h-4 w-4 text-emerald-600" />
                          ) : (
                            <Copy className="h-4 w-4" />
                          )}
                        </Button>
                        {safeExternalUrl(form.career_page_url) && (
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            asChild
                            aria-label="Open career page"
                          >
                            <a
                              href={safeExternalUrl(form.career_page_url)}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              <ExternalLink className="h-4 w-4" />
                            </a>
                          </Button>
                        )}
                      </>
                    )}
                  </div>
                  {errors.career_page_url && (
                    <p className="text-xs text-destructive">
                      {errors.career_page_url}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <Label
                      htmlFor="job-url"
                      className="inline-flex items-center gap-1.5"
                    >
                      <Link2 className="h-3.5 w-3.5 text-muted-foreground" />
                      Role Application Link
                    </Label>
                    <span className="text-[11px] text-muted-foreground">
                      Specific to this role
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Input
                      ref={jobUrlInputRef}
                      id="job-url"
                      type="url"
                      value={form.job_url}
                      onChange={(e) => setField('job_url', e.target.value)}
                      placeholder="https://careers.company.com/jobs/frontend-developer"
                      className="bg-background"
                      aria-invalid={Boolean(errors.job_url)}
                    />
                    {form.job_url && (
                      <>
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          onClick={() => handleCopyUrl('job', form.job_url)}
                          aria-label="Copy application link"
                        >
                          {copiedField === 'job' ? (
                            <Check className="h-4 w-4 text-emerald-600" />
                          ) : (
                            <Copy className="h-4 w-4" />
                          )}
                        </Button>
                        {safeExternalUrl(form.job_url) && (
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            asChild
                            aria-label="Open application link"
                          >
                            <a
                              href={safeExternalUrl(form.job_url)}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              <ExternalLink className="h-4 w-4" />
                            </a>
                          </Button>
                        )}
                      </>
                    )}
                  </div>
                  {errors.job_url && (
                    <p className="text-xs text-destructive">{errors.job_url}</p>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="job-notes">Notes</Label>
                <Textarea
                  id="job-notes"
                  rows={3}
                  value={form.notes}
                  onChange={(e) => setField('notes', e.target.value)}
                  placeholder="Resume version, key requirements, interview prep..."
                />
              </div>

              {/* Progressive Disclosure for Extended Tracking */}
              <div className="border-t pt-4">
                <button
                  type="button"
                  onClick={() => setShowExtended((v) => !v)}
                  aria-expanded={showExtended}
                  className="flex w-full items-center justify-between rounded-md py-1 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="inline-flex items-center gap-2">
                    <span>Stage, Dates, Interviews & Contacts</span>
                    {extendedFilledCount > 0 && (
                      <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-700 tabular-nums">
                        {extendedFilledCount} filled
                      </span>
                    )}
                  </span>
                  {showExtended ? (
                    <ChevronDown className="h-4 w-4" />
                  ) : (
                    <ChevronRight className="h-4 w-4" />
                  )}
                </button>

                {showExtended && (
                  <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="job-stage">Current Stage</Label>
                      <Select
                        value={form.current_stage || 'Not Started'}
                        onValueChange={(val) => setField('current_stage', val)}
                      >
                        <SelectTrigger id="job-stage">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {STAGES_LIST.map((st) => (
                            <SelectItem key={st} value={st}>
                              {st}
                            </SelectItem>
                          ))}
                          {form.current_stage &&
                            !STAGES_LIST.includes(form.current_stage) && (
                              <SelectItem value={form.current_stage}>
                                {form.current_stage}
                              </SelectItem>
                            )}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="job-applied">Date Applied</Label>
                      <Input
                        id="job-applied"
                        type="date"
                        value={form.application_date}
                        onChange={(e) =>
                          setField('application_date', e.target.value)
                        }
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="job-last-followup">Last Follow-up</Label>
                      <Input
                        id="job-last-followup"
                        type="date"
                        value={form.last_follow_up}
                        onChange={(e) =>
                          setField('last_follow_up', e.target.value)
                        }
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="job-next-followup">Next Follow-up</Label>
                      <Input
                        id="job-next-followup"
                        type="date"
                        value={form.follow_up_date}
                        onChange={(e) =>
                          setField('follow_up_date', e.target.value)
                        }
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="job-interview-date">Interview Date</Label>
                      <Input
                        id="job-interview-date"
                        type="date"
                        value={form.interview_date}
                        onChange={(e) =>
                          setField('interview_date', e.target.value)
                        }
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="job-interview-time">Interview Time</Label>
                      <Input
                        id="job-interview-time"
                        type="time"
                        value={form.interview_time}
                        onChange={(e) =>
                          setField('interview_time', e.target.value)
                        }
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="job-interview-round">
                        Interview Round
                      </Label>
                      <Input
                        id="job-interview-round"
                        value={form.interview_round}
                        onChange={(e) =>
                          setField('interview_round', e.target.value)
                        }
                        placeholder="e.g. Round 2 - System Design"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="job-recruiter">Recruiter / Contact</Label>
                      <Input
                        id="job-recruiter"
                        value={form.contact_person}
                        onChange={(e) =>
                          setField('contact_person', e.target.value)
                        }
                        placeholder="Name, email, or LinkedIn"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="job-source">Source / Referral</Label>
                      <Input
                        id="job-source"
                        value={form.source}
                        onChange={(e) => setField('source', e.target.value)}
                        placeholder="LinkedIn, Referral..."
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="job-outcome">Outcome / Offer</Label>
                      <Input
                        id="job-outcome"
                        value={form.outcome}
                        onChange={(e) => setField('outcome', e.target.value)}
                        placeholder="Offer details or feedback"
                      />
                    </div>

                    <div className="space-y-1.5 sm:col-span-2">
                      <Label htmlFor="job-reapply">Reapply Eligible Date</Label>
                      <Input
                        id="job-reapply"
                        type="date"
                        value={form.reapply_eligible_date}
                        onChange={(e) =>
                          setField('reapply_eligible_date', e.target.value)
                        }
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            <SheetFooter className="justify-between">
              <div>
                {isEditMode &&
                  (confirmingDelete ? (
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        onClick={handleDelete}
                        disabled={submitting}
                      >
                        Confirm Delete
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setConfirmingDelete(false)}
                        disabled={submitting}
                      >
                        Cancel
                      </Button>
                    </div>
                  ) : (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-destructive hover:bg-red-50 hover:text-destructive"
                      onClick={() => setConfirmingDelete(true)}
                    >
                      <Trash2 className="h-4 w-4" />
                      Delete
                    </Button>
                  ))}
              </div>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={requestClose}
                  disabled={submitting}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={submitting}>
                  {submitting
                    ? 'Saving...'
                    : isEditMode
                    ? 'Save Changes'
                    : 'Create Application'}
                </Button>
              </div>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      <ConfirmDialog
        open={discardConfirmOpen}
        onOpenChange={(next) => {
          setDiscardConfirmOpen(next);
          if (!next) setPendingSwitchAction(null);
        }}
        title="Discard unsaved changes?"
        description="You have unsaved changes in this form. Continuing will discard them."
        cancelLabel="Keep Editing"
        confirmLabel="Discard Changes"
        onConfirm={handleConfirmDiscard}
      />
    </>
  );
}

export default JobSheet;
