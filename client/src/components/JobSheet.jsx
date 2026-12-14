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
  Hash,
  Calendar,
  Sparkles,
  Users,
  ListChecks,
  X,
  Mail,
  User,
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
import { Tooltip, TooltipContent, TooltipTrigger } from './ui/tooltip';
import { ConfirmDialog } from './ConfirmDialog';
import { EmailComposeModal } from './EmailComposeModal';
import {
  getJobs,
  createJob,
  updateJob,
  deleteJob,
  formatDateInput,
  getDeadlineMeta,
  normalizeKeyRequirements,
  parseRequirementText,
  safeExternalUrl,
  getCompanyTheme,
  getCompanyInitials,
  assignRoleThemes,
  STATUS_LIST,
  STATUS_BADGE_VARIANT,
  STATUS_HEX_COLORS,
  PRIORITY_LIST,
  COMPANY_TYPES,
  STAGES_LIST,
  COMMON_CITIES,
} from '../api/jobs';

const EMPTY_FORM = {
  company: '',
  role: '',
  job_id: '',
  status: 'To Apply',
  priority: 'Medium',
  company_type: '',
  city: '',
  career_page_url: '',
  current_stage: 'Not Started',
  application_deadline: '',
  application_date: '',
  last_follow_up: '',
  follow_up_date: '',
  interview_date: '',
  interview_time: '',
  interview_round: '',
  job_url: '',
  source: '',
  contact_person: '',
  contact_name: '',
  contact_email: '',
  outcome: '',
  reapply_eligible_date: '',
  key_requirements: [],
  notes: '',
};

const toDateInput = formatDateInput;
const toTimeInput = (val) => (val ? String(val).slice(0, 5) : '');

const jobToForm = (job) => ({
  company: job.company || '',
  role: job.role || job.role_title || '',
  job_id: job.job_id || '',
  status: job.status || job.application_status || 'To Apply',
  priority: job.priority || 'Medium',
  company_type: job.company_type || '',
  city: job.city || '',
  career_page_url: job.career_page_url || '',
  current_stage: job.current_stage || 'Not Started',
  application_deadline: toDateInput(job.application_deadline),
  application_date: toDateInput(job.application_date || job.date_applied),
  last_follow_up: toDateInput(job.last_follow_up || job.last_followup),
  follow_up_date: toDateInput(job.follow_up_date || job.next_followup),
  interview_date: toDateInput(job.interview_date),
  interview_time: toTimeInput(job.interview_time),
  interview_round: job.interview_round || '',
  job_url: job.job_url || job.job_posting_url || '',
  source: job.source || job.source_referral || '',
  contact_person: job.contact_person || job.recruiter_contact || '',
  contact_name: job.contact_name || '',
  contact_email: job.contact_email || '',
  outcome: job.outcome || '',
  reapply_eligible_date: toDateInput(job.reapply_eligible_date),
  key_requirements: normalizeKeyRequirements(job.key_requirements),
  notes: job.notes || '',
});

const PRIORITY_BUTTON_STYLES = {
  Low: 'bg-background text-zinc-700 shadow-sm border border-border',
  Medium: 'bg-blue-50 text-blue-800 shadow-sm border border-blue-200',
  High: 'bg-orange-50 text-orange-800 shadow-sm border border-orange-200',
};

export function JobSheet({
  open,
  onOpenChange,
  jobToEdit,
  prefillCompany = null,
  initialFocus = null,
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
  const [composeOpen, setComposeOpen] = useState(false);
  const [reqDraft, setReqDraft] = useState('');
  const [reqInsertPos, setReqInsertPos] = useState('end');
  const [errors, setErrors] = useState({});
  const [knownJobs, setKnownJobs] = useState(
    Array.isArray(allJobs) ? allJobs : []
  );
  const touchedCompanyMetaRef = useRef({
    city: false,
    company_type: false,
    career_page_url: false,
  });

  const companyInputRef = useRef(null);
  const roleInputRef = useRef(null);
  const careerUrlInputRef = useRef(null);
  const jobUrlInputRef = useRef(null);
  const recruiterInputRef = useRef(null);
  const contactEmailInputRef = useRef(null);
  const reqInputRef = useRef(null);
  const reqRowRefs = useRef([]);

  const isEditMode = Boolean(activeJob && (activeJob.id || activeJob._id));

  const isDirty =
    Boolean(reqDraft.trim()) ||
    Object.keys(EMPTY_FORM).some((key) => {
      if (key === 'key_requirements') {
        return (
          JSON.stringify(normalizeKeyRequirements(form.key_requirements)) !==
          JSON.stringify(normalizeKeyRequirements(initialForm.key_requirements))
        );
      }
      return (
        String(form[key] ?? '').trim() !== String(initialForm[key] ?? '').trim()
      );
    });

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
      if (!entry.company_type && job.company_type) {
        entry.company_type = job.company_type;
      }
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
    setReqDraft('');
    setReqInsertPos('end');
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
        (nextForm.current_stage &&
          nextForm.current_stage !== 'Not Started' &&
          nextForm.current_stage !== 'Looking for a Referral')
    );
    setShowExtended(hasExtendedData);
  };

  useEffect(() => {
    if (!open) return;
    setDiscardConfirmOpen(false);
    setPendingSwitchAction(null);

    if (jobToEdit) {
      applyFormSnapshot(jobToForm(jobToEdit), jobToEdit);
      if (initialFocus === 'requirements') {
        setTimeout(() => {
          reqInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          reqInputRef.current?.focus();
        }, 90);
      }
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
  }, [open, jobToEdit, prefillCompany, initialFocus]);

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
      if (key === 'status') {
        if (
          value === 'Applied' &&
          (!prev.application_date ||
            ['To Apply', 'Looking for a Referral'].includes(prev.status))
        ) {
          next.application_date = dayjs().format('YYYY-MM-DD');
        } else if (value === 'In Progress' && !prev.application_date) {
          next.application_date = dayjs().format('YYYY-MM-DD');
        }
        if (
          value === 'Looking for a Referral' &&
          (!prev.current_stage || prev.current_stage === 'Not Started')
        ) {
          next.current_stage = 'Looking for a Referral';
        } else if (
          value === 'To Apply' &&
          prev.current_stage === 'Looking for a Referral'
        ) {
          next.current_stage = 'Not Started';
        }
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

  const handleCopy = async (fieldKey, value) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(fieldKey);
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      toast({
        title: 'Copy failed',
        description: 'Could not copy value to clipboard.',
        variant: 'destructive',
      });
    }
  };

  const focusRequirementRow = (idx) => {
    setTimeout(() => {
      reqRowRefs.current[idx]?.focus();
    }, 20);
  };

  const insertRequirementsAt = (insertIndex, items = [''], focusIdx = insertIndex) => {
    const current = [...(form.key_requirements || [])];
    const safeIndex = Math.min(Math.max(0, insertIndex), current.length);
    current.splice(safeIndex, 0, ...items);
    setField('key_requirements', current);
    if (focusIdx !== null) {
      focusRequirementRow(safeIndex);
    }
  };

  const moveRequirement = (fromIdx, toIdx) => {
    const current = [...(form.key_requirements || [])];
    if (toIdx < 0 || toIdx >= current.length || fromIdx === toIdx) return;
    const [moved] = current.splice(fromIdx, 1);
    current.splice(toIdx, 0, moved);
    setField('key_requirements', current);
    focusRequirementRow(toIdx);
  };

  const resolveBottomInsertIndex = (listLength) => {
    if (reqInsertPos === 'end') return listLength;
    const parsed = Number(reqInsertPos);
    if (Number.isNaN(parsed)) return listLength;
    return Math.min(Math.max(0, parsed), listLength);
  };

  const commitDraftRequirement = () => {
    const parsed = parseRequirementText(reqDraft);
    if (parsed.length === 0) return;
    const current = form.key_requirements || [];
    const targetIdx = resolveBottomInsertIndex(current.length);
    insertRequirementsAt(targetIdx, parsed, null);
    setReqDraft('');
    if (reqInsertPos !== 'end') {
      setReqInsertPos(String(targetIdx + parsed.length));
    }
    reqInputRef.current?.focus();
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
    if (
      form.contact_email.trim() &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.contact_email.trim())
    ) {
      nextErrors.contact_email = 'Enter a valid email address.';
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
    if (nextErrors.contact_email) {
      contactEmailInputRef.current?.focus();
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
      const pendingPoints = reqDraft.trim() ? parseRequirementText(reqDraft) : [];
      const currentReqs = [...(form.key_requirements || [])];
      if (pendingPoints.length > 0) {
        const idx =
          reqInsertPos === 'end'
            ? currentReqs.length
            : Math.min(Math.max(0, Number(reqInsertPos) || 0), currentReqs.length);
        currentReqs.splice(idx, 0, ...pendingPoints);
      }
      const finalRequirements = normalizeKeyRequirements(currentReqs);

      const payload = {
        ...form,
        company: form.company.trim(),
        job_id: form.job_id.trim() || null,
        career_page_url: form.career_page_url.trim() || null,
        job_url: form.job_url.trim() || null,
        contact_name: form.contact_name.trim() || null,
        contact_email: form.contact_email.trim() || null,
        application_deadline: form.application_deadline || null,
        key_requirements: finalRequirements,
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
          description: `Updated ${payload.company}${
            payload.role ? ` — ${payload.role}` : ''
          }.`,
          variant: 'success',
        });
      } else {
        await createJob(payload);
        toast({
          title: 'Application added',
          description: `${payload.company}${
            payload.role ? ` — ${payload.role}` : ''
          } added.`,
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
        description: `Removed ${activeJob.company}${
          activeJob.role ? ` (${activeJob.role})` : ''
        }.`,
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
  const companyRoleThemes = useMemo(
    () => assignRoleThemes(companyRoles),
    [companyRoles]
  );
  const companyTheme = getCompanyTheme(form.company);
  const deadlineMeta = getDeadlineMeta(form.application_deadline);
  const allStagesForSelect = useMemo(() => {
    const list = [...STATUS_LIST];
    if (form.status && !list.includes(form.status)) list.push(form.status);
    return list;
  }, [form.status]);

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
          <SheetHeader className="space-y-1.5 bg-zinc-50/60">
            <div className="flex items-start justify-between gap-3 pr-8">
              <div className="flex items-center gap-3 min-w-0">
                {form.company.trim() && (
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-semibold tracking-tight ${companyTheme.avatarBg} ${companyTheme.avatarText}`}
                    aria-hidden="true"
                  >
                    {getCompanyInitials(form.company)}
                  </div>
                )}
                <div className="min-w-0">
                  <SheetTitle className="truncate">
                    {isEditMode
                      ? activeJob.company
                      : prefillCompany?.company
                      ? `Add Role at ${prefillCompany.company}`
                      : 'Add Application'}
                  </SheetTitle>
                  <SheetDescription className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span>
                      {isEditMode
                        ? activeJob.role || 'Update role details, stage, or links.'
                        : 'Track role details, job ID, deadline, and links.'}
                    </span>
                    {isEditMode && activeJob.job_id && (
                      <span className="font-mono text-[11px] rounded bg-zinc-100 px-1.5 py-0.5 text-zinc-700">
                        {activeJob.job_id}
                      </span>
                    )}
                  </SheetDescription>
                </div>
              </div>
              {isEditMode && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="bg-background"
                    onClick={() => setComposeOpen(true)}
                  >
                    <Mail className="h-3.5 w-3.5 text-purple-700" />
                    Email
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="bg-background"
                    onClick={handleStartAddRoleForCompany}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Role
                  </Button>
                </div>
              )}
            </div>
          </SheetHeader>

          <form
            noValidate
            onSubmit={handleSubmit}
            className="flex flex-1 flex-col overflow-hidden"
          >
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
              {/* Existing Roles at this Company */}
              {companyRoles.length > 0 && (
                <div
                  className={`rounded-xl border ${companyTheme.border} ${companyTheme.headerBg} px-3.5 py-3 space-y-2`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-foreground">
                      {companyRoles.length}{' '}
                      {companyRoles.length === 1 ? 'role' : 'roles'} tracked at{' '}
                      {matchedCompany.company}
                    </span>
                    {!isEditMode && (
                      <span className="text-foreground/70">
                        Adding another role
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {companyRoles.map((r, idx) => {
                      const isCurrent =
                        isEditMode && String(r.id) === String(activeJob.id);
                      const status = r.status || 'To Apply';
                      const roleTheme = companyRoleThemes[idx];
                      return (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => handleSwitchToRole(r)}
                          className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                            isCurrent
                              ? `${roleTheme.pill} ring-2 ring-primary/30 font-semibold`
                              : 'border-border bg-background text-foreground hover:bg-zinc-50'
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full shrink-0 ${roleTheme.dot}`}
                          />
                          <span className="truncate max-w-[150px]">
                            {r.role || 'Role unspecified'}
                          </span>
                          {r.job_id && (
                            <span className="font-mono text-[10px] opacity-75">
                              #{r.job_id}
                            </span>
                          )}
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

              {/* Section 1: Company & Role Details */}
              <section className="space-y-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                  <Sparkles className="h-3.5 w-3.5 text-primary" />
                  <h2>Role & Company</h2>
                </div>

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
                      placeholder="e.g. Frontend Developer"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label
                      htmlFor="job-id"
                      className="inline-flex items-center gap-1.5"
                    >
                      <Hash className="h-3.5 w-3.5 text-muted-foreground" />
                      Job ID / Requisition
                    </Label>
                    <div className="flex items-center gap-1.5">
                      <Input
                        id="job-id"
                        value={form.job_id}
                        onChange={(e) => setField('job_id', e.target.value)}
                        placeholder="e.g. REQ-2026-104"
                        className="font-mono text-xs sm:text-sm"
                      />
                      {form.job_id && (
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          onClick={() => handleCopy('job_id', form.job_id)}
                          aria-label="Copy Job ID"
                        >
                          {copiedField === 'job_id' ? (
                            <Check className="h-4 w-4 text-emerald-600" />
                          ) : (
                            <Copy className="h-4 w-4" />
                          )}
                        </Button>
                      )}
                    </div>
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

                  <div className="space-y-1.5 sm:col-span-2">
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
              </section>

              {/* Section 2: Stage, Priority & Timeline */}
              <section className="space-y-4 rounded-xl border bg-zinc-50/50 p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                    <Calendar className="h-3.5 w-3.5 text-primary" />
                    <h2>Stage & Deadlines</h2>
                  </div>
                  {deadlineMeta && (
                    <Badge variant={deadlineMeta.variant}>
                      {deadlineMeta.label}
                    </Badge>
                  )}
                </div>

                {/* Visual Stage Selector */}
                <div className="space-y-2">
                  <Label id="job-stage-group-label">Pipeline Stage</Label>
                  <div
                    role="radiogroup"
                    aria-labelledby="job-stage-group-label"
                    className="flex flex-wrap gap-1.5"
                  >
                    {allStagesForSelect.map((stage) => {
                      const selected = form.status === stage;
                      const dotColor = STATUS_HEX_COLORS[stage] || '#71717a';
                      return (
                        <button
                          key={stage}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          onClick={() => setField('status', stage)}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                            selected
                              ? 'border-primary/50 bg-background text-foreground shadow-sm ring-2 ring-primary/15'
                              : 'border-border/80 bg-background/70 text-muted-foreground hover:bg-background hover:text-foreground'
                          }`}
                        >
                          <span
                            className="h-2 w-2 rounded-full shrink-0"
                            style={{ backgroundColor: dotColor }}
                          />
                          <span>{stage}</span>
                        </button>
                      );
                    })}
                  </div>

                  {form.status === 'Looking for a Referral' && (
                    <div className="flex items-center justify-between gap-2 rounded-lg border border-purple-200 bg-purple-50/70 px-3 py-2 text-xs text-purple-900">
                      <span className="inline-flex items-center gap-1.5">
                        <Users className="h-3.5 w-3.5 shrink-0 text-purple-700" />
                        Track who you reached out to and follow-up dates below.
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setShowExtended(true);
                          setTimeout(
                            () => recruiterInputRef.current?.focus(),
                            50
                          );
                        }}
                        className="shrink-0 font-semibold text-purple-800 underline-offset-2 hover:underline"
                      >
                        Add contact
                      </button>
                    </div>
                  )}
                </div>

                {/* Priority Segmented Control */}
                <div className="space-y-1.5">
                  <Label id="job-priority-label">Priority</Label>
                  <div
                    role="radiogroup"
                    aria-labelledby="job-priority-label"
                    className="grid grid-cols-3 gap-1.5 rounded-lg border bg-zinc-100/80 p-1"
                  >
                    {PRIORITY_LIST.map((p) => {
                      const active = form.priority === p;
                      return (
                        <button
                          key={p}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => setField('priority', p)}
                          className={`rounded-md py-1.5 text-xs font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                            active
                              ? PRIORITY_BUTTON_STYLES[p]
                              : 'text-muted-foreground hover:text-foreground'
                          }`}
                        >
                          {p}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Dates Row: Last Date of Application + Date Applied */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="job-deadline">
                      Last Date of Application
                    </Label>
                    <Input
                      id="job-deadline"
                      type="date"
                      value={form.application_deadline}
                      onChange={(e) =>
                        setField('application_deadline', e.target.value)
                      }
                      className="bg-background tabular-nums"
                    />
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
                      className="bg-background tabular-nums"
                    />
                  </div>
                </div>
              </section>

              {/* Section 3: Links (Career Page + Role Application Link) */}
              <section className="space-y-4 rounded-xl border bg-zinc-50/50 p-4">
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
                      Shared across company roles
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
                            handleCopy('career', form.career_page_url)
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
                          onClick={() => handleCopy('job', form.job_url)}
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
              </section>

              {/* Section 3b: Outreach Recipient (Optional) */}
              <section className="space-y-3 rounded-xl border bg-zinc-50/50 p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                    <Mail className="h-3.5 w-3.5 text-primary" />
                    <h2>Email Recipient (Optional)</h2>
                  </div>
                  <span className="text-[11px] text-muted-foreground">
                    Auto-fills Gmail compose &amp; AI greeting
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label
                      htmlFor="job-contact-name"
                      className="inline-flex items-center gap-1.5"
                    >
                      <User className="h-3.5 w-3.5 text-muted-foreground" />
                      Person Name
                    </Label>
                    <Input
                      id="job-contact-name"
                      value={form.contact_name}
                      onChange={(e) => setField('contact_name', e.target.value)}
                      placeholder="e.g. Priya Sharma"
                      className="bg-background"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label
                      htmlFor="job-contact-email"
                      className="inline-flex items-center gap-1.5"
                    >
                      <Mail className="h-3.5 w-3.5 text-muted-foreground" />
                      Recipient Email
                    </Label>
                    <Input
                      ref={contactEmailInputRef}
                      id="job-contact-email"
                      type="email"
                      value={form.contact_email}
                      onChange={(e) => setField('contact_email', e.target.value)}
                      placeholder="e.g. priya@company.com"
                      className="bg-background"
                      aria-invalid={Boolean(errors.contact_email)}
                    />
                    {errors.contact_email && (
                      <p className="text-xs text-destructive">
                        {errors.contact_email}
                      </p>
                    )}
                  </div>
                </div>
              </section>

              {/* Section 4: Key Requirements (Multi-point Bullet List) */}
              <section className="space-y-3 rounded-xl border bg-zinc-50/50 p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                    <ListChecks className="h-3.5 w-3.5 text-primary" />
                    <h2>Key Requirements</h2>
                  </div>
                  <span className="rounded-full bg-zinc-200/70 px-2 py-0.5 text-[11px] font-medium text-zinc-700 tabular-nums">
                    {(form.key_requirements || []).length}{' '}
                    {(form.key_requirements || []).length === 1
                      ? 'point'
                      : 'points'}
                  </span>
                </div>

                {(form.key_requirements || []).length > 0 && (
                  <ol className="space-y-2">
                    {form.key_requirements.map((point, idx) => (
                      <li key={idx} className="flex items-center gap-1.5">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-background border text-[11px] font-semibold text-muted-foreground tabular-nums">
                          {idx + 1}
                        </span>
                        <Input
                          ref={(el) => {
                            reqRowRefs.current[idx] = el;
                          }}
                          value={point}
                          placeholder={`Requirement point ${idx + 1}`}
                          onChange={(e) => {
                            const updated = [...form.key_requirements];
                            updated[idx] = e.target.value;
                            setField('key_requirements', updated);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              insertRequirementsAt(idx + 1, ['']);
                            } else if (
                              e.key === 'Backspace' &&
                              point === '' &&
                              form.key_requirements.length > 1
                            ) {
                              e.preventDefault();
                              const updated = form.key_requirements.filter(
                                (_, i) => i !== idx
                              );
                              setField('key_requirements', updated);
                              focusRequirementRow(Math.max(0, idx - 1));
                            } else if (e.altKey && e.key === 'ArrowUp' && idx > 0) {
                              e.preventDefault();
                              moveRequirement(idx, idx - 1);
                            } else if (
                              e.altKey &&
                              e.key === 'ArrowDown' &&
                              idx < form.key_requirements.length - 1
                            ) {
                              e.preventDefault();
                              moveRequirement(idx, idx + 1);
                            }
                          }}
                          onPaste={(e) => {
                            const pasted = e.clipboardData?.getData('text') || '';
                            if (/\r?\n/.test(pasted)) {
                              const parsed = parseRequirementText(pasted);
                              if (parsed.length > 0) {
                                e.preventDefault();
                                const current = [...form.key_requirements];
                                if (point.trim() === '') {
                                  current.splice(idx, 1, ...parsed);
                                  setField('key_requirements', current);
                                  focusRequirementRow(idx + parsed.length - 1);
                                } else {
                                  current.splice(idx + 1, 0, ...parsed);
                                  setField('key_requirements', current);
                                  focusRequirementRow(idx + parsed.length);
                                }
                              }
                            }
                          }}
                          aria-label={`Requirement point ${idx + 1}`}
                          className="h-8 bg-background text-xs sm:text-sm"
                        />
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              onClick={() => insertRequirementsAt(idx + 1, [''])}
                              aria-label={`Insert point after ${idx + 1}`}
                              className="text-muted-foreground hover:text-primary shrink-0"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>
                            Insert point after #{idx + 1}
                          </TooltipContent>
                        </Tooltip>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              onClick={() => {
                                const updated = form.key_requirements.filter(
                                  (_, i) => i !== idx
                                );
                                setField('key_requirements', updated);
                              }}
                              aria-label={`Remove requirement ${idx + 1}`}
                              className="text-muted-foreground hover:text-destructive shrink-0"
                            >
                              <X className="h-3.5 w-3.5" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>Remove point</TooltipContent>
                        </Tooltip>
                      </li>
                    ))}
                  </ol>
                )}

                <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center">
                  <Input
                    ref={reqInputRef}
                    id="job-req-add"
                    value={reqDraft}
                    onChange={(e) => setReqDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        commitDraftRequirement();
                      }
                    }}
                    onPaste={(e) => {
                      const pasted = e.clipboardData?.getData('text') || '';
                      if (/\r?\n/.test(pasted)) {
                        const parsed = parseRequirementText(pasted);
                        if (parsed.length > 0) {
                          e.preventDefault();
                          const current = form.key_requirements || [];
                          const targetIdx = resolveBottomInsertIndex(
                            current.length
                          );
                          insertRequirementsAt(targetIdx, parsed, null);
                          if (reqInsertPos !== 'end') {
                            setReqInsertPos(String(targetIdx + parsed.length));
                          }
                        }
                      }
                    }}
                    placeholder="Add a point (e.g. 3+ yrs React) or paste multiple lines..."
                    className="h-9 bg-background text-xs sm:text-sm flex-1"
                  />
                  <div className="flex items-center gap-1.5 shrink-0">
                    {(form.key_requirements || []).length > 0 && (
                      <Select
                        value={reqInsertPos}
                        onValueChange={setReqInsertPos}
                      >
                        <SelectTrigger
                          className="h-9 w-[112px] bg-background text-xs"
                          aria-label="Insert position"
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="end">At end</SelectItem>
                          <SelectItem value="0">Before #1</SelectItem>
                          {form.key_requirements.map((_, idx) => (
                            <SelectItem key={idx + 1} value={String(idx + 1)}>
                              After #{idx + 1}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!reqDraft.trim()}
                      onClick={commitDraftRequirement}
                      className="h-9 shrink-0 bg-background"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add
                    </Button>
                  </div>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Click + on any row (or press Enter) to insert right after it without breaking numbering.
                </p>
              </section>

              {/* Notes */}
              <div className="space-y-1.5">
                <Label htmlFor="job-notes">Notes</Label>
                <Textarea
                  id="job-notes"
                  rows={3}
                  value={form.notes}
                  onChange={(e) => setField('notes', e.target.value)}
                  placeholder="Resume version, referral outreach notes, interview prep..."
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
                    <span>Interviews, Follow-ups & Contacts</span>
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
                      <Label htmlFor="job-stage">Detailed Round / Stage</Label>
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
                      <Label htmlFor="job-recruiter">
                        Referral / Recruiter Contact
                      </Label>
                      <Input
                        ref={recruiterInputRef}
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
                        placeholder="Employee referral, LinkedIn..."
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
                      <Label htmlFor="job-outcome">Outcome / Offer</Label>
                      <Input
                        id="job-outcome"
                        value={form.outcome}
                        onChange={(e) => setField('outcome', e.target.value)}
                        placeholder="Offer details or feedback"
                      />
                    </div>

                    <div className="space-y-1.5">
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

      <EmailComposeModal
        open={composeOpen}
        onOpenChange={setComposeOpen}
        job={activeJob}
        allJobs={knownJobs}
        onSent={() => onSuccess?.()}
      />
    </>
  );
}

export default JobSheet;
