import React, { useEffect, useState, useMemo, useRef } from 'react';
import {
  Search,
  RefreshCw,
  MapPin,
  ExternalLink,
  MoreHorizontal,
  Pencil,
  Trash2,
  ArrowRight,
  X,
  Building2,
  Plus,
  AlertCircle,
  Mail,
} from 'lucide-react';
import {
  getJobs,
  updateJobStatus,
  deleteJob,
  getCompanyTheme,
  getCompanyInitials,
  getRoleTheme,
  formatDisplayDate,
  getTodayDateInput,
  getDeadlineMeta,
  safeExternalUrl,
  STATUS_LIST,
  STATUS_HEX_COLORS,
  PRIORITY_LIST,
  PRIORITY_BADGE_VARIANT,
  COMMON_CITIES,
} from '../api/jobs';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Badge } from './ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from './ui/select';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './ui/dropdown-menu';
import { Skeleton } from './ui/skeleton';
import { Tooltip, TooltipContent, TooltipTrigger } from './ui/tooltip';
import { useToast } from './ui/toast';
import { JobSheet } from './JobSheet';
import { ConfirmDialog } from './ConfirmDialog';
import { EmailComposeModal } from './EmailComposeModal';

const COLUMN_THEMES = {
  'To Apply': {
    column: 'border-slate-200/90 bg-slate-50/85',
    header: 'border-slate-200/80 bg-slate-100/75',
    title: 'text-slate-900',
    count: 'bg-slate-200/80 text-slate-800',
    empty: 'border-slate-200/90 bg-white/60 text-slate-600',
    dragOver: 'bg-slate-100/90 ring-2 ring-inset ring-slate-400/50',
    mobileActive: 'border-slate-300 bg-slate-100 text-slate-900',
  },
  'Looking for a Referral': {
    column: 'border-purple-200/80 bg-purple-50/55',
    header: 'border-purple-200/70 bg-purple-100/65',
    title: 'text-purple-950',
    count: 'bg-purple-200/75 text-purple-900',
    empty: 'border-purple-200/80 bg-white/60 text-purple-700',
    dragOver: 'bg-purple-100/80 ring-2 ring-inset ring-purple-400/50',
    mobileActive: 'border-purple-300 bg-purple-100 text-purple-950',
  },
  Applied: {
    column: 'border-blue-200/80 bg-blue-50/55',
    header: 'border-blue-200/70 bg-blue-100/60',
    title: 'text-blue-950',
    count: 'bg-blue-200/75 text-blue-900',
    empty: 'border-blue-200/80 bg-white/60 text-blue-700',
    dragOver: 'bg-blue-100/80 ring-2 ring-inset ring-blue-400/50',
    mobileActive: 'border-blue-300 bg-blue-100 text-blue-950',
  },
  'In Progress': {
    column: 'border-amber-200/80 bg-amber-50/55',
    header: 'border-amber-200/70 bg-amber-100/65',
    title: 'text-amber-950',
    count: 'bg-amber-200/75 text-amber-950',
    empty: 'border-amber-200/80 bg-white/60 text-amber-800',
    dragOver: 'bg-amber-100/80 ring-2 ring-inset ring-amber-400/50',
    mobileActive: 'border-amber-300 bg-amber-100 text-amber-950',
  },
  Offer: {
    column: 'border-emerald-200/80 bg-emerald-50/55',
    header: 'border-emerald-200/70 bg-emerald-100/65',
    title: 'text-emerald-950',
    count: 'bg-emerald-200/75 text-emerald-900',
    empty: 'border-emerald-200/80 bg-white/60 text-emerald-700',
    dragOver: 'bg-emerald-100/80 ring-2 ring-inset ring-emerald-400/50',
    mobileActive: 'border-emerald-300 bg-emerald-100 text-emerald-950',
  },
  Rejected: {
    column: 'border-rose-200/80 bg-rose-50/50',
    header: 'border-rose-200/70 bg-rose-100/55',
    title: 'text-rose-950',
    count: 'bg-rose-200/70 text-rose-900',
    empty: 'border-rose-200/80 bg-white/60 text-rose-700',
    dragOver: 'bg-rose-100/75 ring-2 ring-inset ring-rose-400/50',
    mobileActive: 'border-rose-300 bg-rose-100 text-rose-950',
  },
  Withdrawn: {
    column: 'border-stone-200/90 bg-stone-100/60',
    header: 'border-stone-200/80 bg-stone-200/55',
    title: 'text-stone-900',
    count: 'bg-stone-300/60 text-stone-800',
    empty: 'border-stone-300/80 bg-white/60 text-stone-600',
    dragOver: 'bg-stone-200/75 ring-2 ring-inset ring-stone-400/50',
    mobileActive: 'border-stone-300 bg-stone-200/80 text-stone-900',
  },
};

const KanbanBoard = ({ refreshKey = 0 }) => {
  const { toast } = useToast();
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [searchText, setSearchText] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('ALL');
  const [cityFilter, setCityFilter] = useState('ALL');
  const [mobileStage, setMobileStage] = useState(STATUS_LIST[0]);
  const [draggedJobId, setDraggedJobId] = useState(null);
  const [dragOverColumn, setDragOverColumn] = useState(null);

  const [sheetOpen, setSheetOpen] = useState(false);
  const [selectedJob, setSelectedJob] = useState(null);
  const [prefillCompany, setPrefillCompany] = useState(null);
  const [composeJob, setComposeJob] = useState(null);
  const [composeOpen, setComposeOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadSeqRef = useRef(0);
  const statusSeqRef = useRef(new Map());
  const searchInputRef = useRef(null);

  const fetchJobs = async () => {
    const reqId = ++loadSeqRef.current;
    const isInitial = jobs.length === 0;
    try {
      if (isInitial) setLoading(true);
      else setRefreshing(true);
      setLoadError(null);
      const data = await getJobs();
      if (reqId !== loadSeqRef.current) return;
      setJobs(data);
    } catch {
      if (reqId !== loadSeqRef.current) return;
      setLoadError('Unable to reach the job tracker server. Verify the backend is running.');
      toast({
        title: 'Failed to load board',
        description: 'Could not fetch applications from the server.',
        variant: 'destructive',
      });
    } finally {
      if (reqId === loadSeqRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  };

  useEffect(() => {
    fetchJobs();
  }, [refreshKey]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = e.target?.tagName?.toLowerCase();
      if (
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        e.target?.isContentEditable ||
        document.querySelector('[role="dialog"]')
      ) {
        return;
      }
      e.preventDefault();
      searchInputRef.current?.focus();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const uniqueCities = useMemo(() => {
    const set = new Set(COMMON_CITIES);
    jobs.forEach((j) => {
      j.city
        ?.split(',')
        .map((c) => c.trim())
        .filter(Boolean)
        .forEach((c) => set.add(c));
    });
    return Array.from(set).sort();
  }, [jobs]);

  const filteredJobs = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    const list = jobs.filter((job) => {
      const matchesSearch =
        !q ||
        (job.company && job.company.toLowerCase().includes(q)) ||
        (job.role && job.role.toLowerCase().includes(q)) ||
        (job.job_id && job.job_id.toLowerCase().includes(q)) ||
        (job.city && job.city.toLowerCase().includes(q)) ||
        (job.company_type && job.company_type.toLowerCase().includes(q)) ||
        (job.notes && job.notes.toLowerCase().includes(q));

      const matchesPriority =
        priorityFilter === 'ALL' ||
        (job.priority && job.priority.toLowerCase() === priorityFilter.toLowerCase());

      const matchesCity =
        cityFilter === 'ALL' ||
        (job.city && job.city.toLowerCase().includes(cityFilter.toLowerCase()));

      return matchesSearch && matchesPriority && matchesCity;
    });

    return [...list].sort((a, b) => {
      if (a.created_at && b.created_at) {
        const diff =
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
        if (diff !== 0) return diff;
      }
      return (Number(b.id) || 0) - (Number(a.id) || 0);
    });
  }, [jobs, searchText, priorityFilter, cityFilter]);

  const jobsByStatus = useMemo(() => {
    const map = {};
    STATUS_LIST.forEach((s) => {
      map[s] = [];
    });
    filteredJobs.forEach((job) => {
      const s = job.status || 'To Apply';
      if (map[s]) map[s].push(job);
      else map['To Apply'].push(job);
    });
    return map;
  }, [filteredJobs]);

  const moveJobToStatus = async (
    job,
    targetStatus,
    skipUndo = false,
    restoreDateApplied = undefined
  ) => {
    if (!job || (job.status === targetStatus && restoreDateApplied === undefined)) return;
    const prevStatus = job.status;
    const prevDateApplied = job.application_date || job.date_applied || null;
    const id = job.id || job._id;
    const key = String(id);
    const seq = (statusSeqRef.current.get(key) || 0) + 1;
    statusSeqRef.current.set(key, seq);

    const shouldAutoFillDate =
      restoreDateApplied === undefined &&
      targetStatus === 'Applied' &&
      (!prevDateApplied ||
        ['To Apply', 'Looking for a Referral'].includes(prevStatus));

    const nextDateApplied =
      restoreDateApplied !== undefined
        ? restoreDateApplied
        : shouldAutoFillDate
        ? getTodayDateInput()
        : prevDateApplied;

    setJobs((prev) =>
      prev.map((j) =>
        String(j.id || j._id) === key
          ? {
              ...j,
              status: targetStatus,
              application_status: targetStatus,
              application_date: nextDateApplied,
              date_applied: nextDateApplied,
            }
          : j
      )
    );

    try {
      const extra =
        restoreDateApplied !== undefined || shouldAutoFillDate
          ? { date_applied: nextDateApplied }
          : {};
      const updated = await updateJobStatus(id, targetStatus, extra);
      if (statusSeqRef.current.get(key) !== seq) return;
      setJobs((prev) =>
        prev.map((j) => (String(j.id || j._id) === key ? { ...j, ...updated } : j))
      );
      toast({
        title: 'Moved application',
        description: `${job.company}${job.role ? ` (${job.role})` : ''} moved to ${targetStatus}.`,
        variant: 'success',
        action: skipUndo
          ? undefined
          : {
              label: 'Undo',
              onClick: () =>
                moveJobToStatus(
                  { ...job, status: targetStatus, application_date: nextDateApplied },
                  prevStatus,
                  true,
                  prevDateApplied
                ),
            },
      });
    } catch {
      if (statusSeqRef.current.get(key) !== seq) return;
      setJobs((prev) =>
        prev.map((j) =>
          String(j.id || j._id) === key
            ? {
                ...j,
                status: prevStatus,
                application_status: prevStatus,
                application_date: prevDateApplied,
                date_applied: prevDateApplied,
              }
            : j
        )
      );
      toast({
        title: 'Move failed',
        description: 'Could not update application status.',
        variant: 'destructive',
      });
    }
  };

  const handleDragStart = (e, job) => {
    const id = String(job.id || job._id);
    e.dataTransfer.setData('text/plain', id);
    e.dataTransfer.effectAllowed = 'move';
    setDraggedJobId(id);
  };

  const handleDragEnd = () => {
    setDraggedJobId(null);
    setDragOverColumn(null);
  };

  const handleDragOver = (e, status) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverColumn !== status) setDragOverColumn(status);
  };

  const handleDragLeave = (e, status) => {
    if (e.currentTarget.contains(e.relatedTarget)) return;
    if (dragOverColumn === status) setDragOverColumn(null);
  };

  const handleDrop = (e, targetStatus) => {
    e.preventDefault();
    setDragOverColumn(null);
    const jobIdStr = e.dataTransfer.getData('text/plain');
    if (!jobIdStr) return;
    const targetJob = jobs.find(
      (j) => String(j.id || j._id) === String(jobIdStr)
    );
    if (targetJob) moveJobToStatus(targetJob, targetStatus);
  };

  const handleOpenEdit = (job) => {
    setPrefillCompany(null);
    setSelectedJob(job);
    setSheetOpen(true);
  };

  const handleAddRoleForCompany = (job) => {
    setSelectedJob(null);
    setPrefillCompany({
      company: job.company,
      city: job.city || '',
      company_type: job.company_type || '',
      career_page_url: job.career_page_url || '',
    });
    setSheetOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const id = deleteTarget.id || deleteTarget._id;
    try {
      setDeleting(true);
      await deleteJob(id);
      toast({
        title: 'Application deleted',
        description: `Removed ${deleteTarget.company}${
          deleteTarget.role ? ` (${deleteTarget.role})` : ''
        }.`,
      });
      setDeleteTarget(null);
      fetchJobs();
    } catch {
      toast({
        title: 'Delete failed',
        description: 'Could not delete application.',
        variant: 'destructive',
      });
    } finally {
      setDeleting(false);
    }
  };

  const hasFilters =
    Boolean(searchText) || priorityFilter !== 'ALL' || cityFilter !== 'ALL';

  const renderCard = (job, currentStatus) => {
    const id = String(job.id || job._id);
    const isDragging = draggedJobId === id;
    const priority = job.priority || 'Medium';
    const careerUrl = safeExternalUrl(job.career_page_url);
    const jobUrl = safeExternalUrl(job.job_url);
    const companyTheme = getCompanyTheme(job.company);
    const roleTheme = getRoleTheme(job.role);
    const dateLabel = job.application_date
      ? `Applied ${formatDisplayDate(job.application_date)}`
      : null;

    return (
      <div
        key={id}
        draggable
        onDragStart={(e) => handleDragStart(e, job)}
        onDragEnd={handleDragEnd}
        className={`group rounded-lg border border-border/80 bg-background p-3 shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-all duration-150 hover:border-zinc-300 hover:shadow ${
          isDragging ? 'opacity-40 ring-2 ring-primary' : ''
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <button
            type="button"
            onClick={() => handleOpenEdit(job)}
            className="min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded space-y-1.5"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-[10px] font-semibold ${companyTheme.avatarBg} ${companyTheme.avatarText}`}
                aria-hidden="true"
              >
                {getCompanyInitials(job.company)}
              </span>
              <h3 className="text-sm font-semibold text-foreground leading-snug truncate">
                {job.company}
              </h3>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium max-w-full ${roleTheme.pill}`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full shrink-0 ${roleTheme.dot}`}
                />
                <span className="truncate">
                  {job.role || 'Role not specified'}
                </span>
              </span>
              {job.job_id && (
                <span className="rounded border bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                  #{job.job_id}
                </span>
              )}
            </div>
          </button>

          <div className="shrink-0">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="opacity-75 group-hover:opacity-100"
                  aria-label={`Actions for ${job.company}`}
                >
                  <MoreHorizontal className="h-3.5 w-3.5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => handleOpenEdit(job)}>
                  <Pencil className="h-3.5 w-3.5" />
                  Inspect & Edit
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => {
                    setComposeJob(job);
                    setComposeOpen(true);
                  }}
                >
                  <Mail className="h-3.5 w-3.5 text-purple-700" />
                  Compose Email (AI + Gmail)
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleAddRoleForCompany(job)}>
                  <Plus className="h-3.5 w-3.5" />
                  Add Role at {job.company}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuLabel>Move to</DropdownMenuLabel>
                {STATUS_LIST.filter((s) => s !== currentStatus).map((s) => (
                  <DropdownMenuItem
                    key={s}
                    onClick={() => moveJobToStatus(job, s)}
                  >
                    <ArrowRight className="h-3 w-3 text-muted-foreground" />
                    {s}
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() => setDeleteTarget(job)}
                  className="text-destructive focus:text-destructive"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <Badge variant={PRIORITY_BADGE_VARIANT[priority] || 'neutral'}>
            {priority}
          </Badge>
          {job.company_type && (
            <Badge variant="outline">{job.company_type}</Badge>
          )}
          {job.current_stage && job.current_stage !== 'Not Started' && (
            <Badge variant="secondary">{job.current_stage}</Badge>
          )}
          {job.application_deadline &&
            ['To Apply', 'Looking for a Referral'].includes(currentStatus) && (() => {
              const dl = getDeadlineMeta(job.application_deadline);
              return dl ? (
                <Badge variant={dl.variant}>Due {dl.label}</Badge>
              ) : null;
            })()}
        </div>

        <div className="mt-3 flex items-center justify-between border-t pt-2 text-xs text-muted-foreground">
          <div className="min-w-0 truncate">
            {job.city ? (
              <span className="inline-flex items-center gap-1 truncate max-w-[165px]">
                <MapPin className="h-3 w-3 shrink-0" />
                <span className="truncate">{job.city}</span>
              </span>
            ) : (
              <span>{dateLabel || 'No location'}</span>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {careerUrl && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <a
                    href={careerUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Open career page"
                    className="inline-flex h-7 w-7 items-center justify-center rounded text-muted-foreground hover:bg-zinc-100 hover:text-foreground"
                  >
                    <Building2 className="h-3.5 w-3.5" />
                  </a>
                </TooltipTrigger>
                <TooltipContent>Open career page</TooltipContent>
              </Tooltip>
            )}
            {jobUrl && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <a
                    href={jobUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Open application link"
                    className="inline-flex h-7 w-7 items-center justify-center rounded text-primary hover:bg-blue-50"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </TooltipTrigger>
                <TooltipContent>Open application link</TooltipContent>
              </Tooltip>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Pipeline Board
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Drag cards across stages or use card menus to move roles.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-56">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              ref={searchInputRef}
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Filter board... (/)"
              className="pl-8 pr-8 h-9 bg-background"
            />
            {searchText && (
              <button
                type="button"
                onClick={() => setSearchText('')}
                className="absolute right-2 top-2 rounded p-0.5 text-muted-foreground hover:text-foreground"
                aria-label="Clear filter"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <Select value={priorityFilter} onValueChange={setPriorityFilter}>
            <SelectTrigger className="h-9 w-[135px] bg-background">
              <SelectValue placeholder="Priority" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Priorities</SelectItem>
              {PRIORITY_LIST.map((p) => (
                <SelectItem key={p} value={p}>
                  {p} Priority
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={cityFilter} onValueChange={setCityFilter}>
            <SelectTrigger className="h-9 w-[140px] bg-background">
              <SelectValue placeholder="City" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Cities</SelectItem>
              {uniqueCities.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {hasFilters && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setSearchText('');
                setPriorityFilter('ALL');
                setCityFilter('ALL');
              }}
            >
              <X className="h-3.5 w-3.5" />
              Reset
            </Button>
          )}

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="outline"
                size="icon-sm"
                onClick={fetchJobs}
                disabled={refreshing}
                aria-label="Refresh board"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`}
                />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Refresh board</TooltipContent>
          </Tooltip>
        </div>
      </div>

      {/* Inline Error Banner */}
      {loadError && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
            <span>{loadError}</span>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={fetchJobs}
            className="border-red-200 bg-white hover:bg-red-100/50 shrink-0"
          >
            Retry
          </Button>
        </div>
      )}

      {/* Board Content */}
      {loading && jobs.length === 0 ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, col) => (
            <div
              key={col}
              className="rounded-lg border bg-zinc-50/60 p-3 space-y-3"
            >
              <Skeleton className="h-6 w-32" />
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-24 w-full" />
            </div>
          ))}
        </div>
      ) : (
        <>
          {/* Mobile Stage Selector + Single Column (< md) */}
          <div className="space-y-3 md:hidden">
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {STATUS_LIST.map((status) => {
                const count = (jobsByStatus[status] || []).length;
                const active = mobileStage === status;
                const theme = COLUMN_THEMES[status] || COLUMN_THEMES['To Apply'];
                return (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setMobileStage(status)}
                    className={`inline-flex items-center gap-1.5 shrink-0 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? theme.mobileActive
                        : 'border-border bg-background text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{
                        backgroundColor: STATUS_HEX_COLORS[status] || '#71717a',
                      }}
                    />
                    {status}
                    <span className="tabular-nums">({count})</span>
                  </button>
                );
              })}
            </div>

            {(() => {
              const activeTheme =
                COLUMN_THEMES[mobileStage] || COLUMN_THEMES['To Apply'];
              const mobileCards = jobsByStatus[mobileStage] || [];
              return (
                <div
                  className={`rounded-xl border p-2.5 space-y-2.5 ${activeTheme.column}`}
                >
                  {mobileCards.length === 0 ? (
                    <div
                      className={`rounded-lg border border-dashed p-8 text-center text-xs ${activeTheme.empty}`}
                    >
                      No applications in {mobileStage}.
                    </div>
                  ) : (
                    mobileCards.map((job) => renderCard(job, mobileStage))
                  )}
                </div>
              );
            })()}
          </div>

          {/* Desktop Multi-Column Board (md+) */}
          <div className="hidden md:flex gap-4 overflow-x-auto pb-4 items-start min-h-[calc(100vh-220px)]">
            {STATUS_LIST.map((status) => {
              const cards = jobsByStatus[status] || [];
              const isOver = dragOverColumn === status;
              const dotColor = STATUS_HEX_COLORS[status] || '#71717a';
              const theme = COLUMN_THEMES[status] || COLUMN_THEMES['To Apply'];

              return (
                <div
                  key={status}
                  className={`flex w-[290px] shrink-0 flex-col rounded-xl border shadow-[0_1px_2px_rgba(0,0,0,0.03)] max-h-[calc(100vh-230px)] overflow-hidden ${theme.column}`}
                >
                  {/* Column Header */}
                  <div
                    className={`flex items-center justify-between border-b px-3.5 py-2.5 ${theme.header}`}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: dotColor }}
                      />
                      <span className={`text-sm font-semibold ${theme.title}`}>
                        {status}
                      </span>
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${theme.count}`}
                    >
                      {cards.length}
                    </span>
                  </div>

                  {/* Droppable Container */}
                  <div
                    onDragOver={(e) => handleDragOver(e, status)}
                    onDragLeave={(e) => handleDragLeave(e, status)}
                    onDrop={(e) => handleDrop(e, status)}
                    className={`flex-1 overflow-y-auto p-2.5 space-y-2.5 min-h-[140px] transition-colors duration-150 ${
                      isOver ? `${theme.dragOver} rounded-b-xl` : ''
                    }`}
                  >
                    {cards.length === 0 ? (
                      <div
                        className={`flex h-24 items-center justify-center rounded-lg border border-dashed px-3 text-center text-xs ${theme.empty}`}
                      >
                        Drop application here
                      </div>
                    ) : (
                      cards.map((job) => renderCard(job, status))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      <JobSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        jobToEdit={selectedJob}
        prefillCompany={prefillCompany}
        allJobs={jobs}
        onSuccess={fetchJobs}
      />

      <EmailComposeModal
        open={composeOpen}
        onOpenChange={setComposeOpen}
        job={composeJob}
        allJobs={jobs}
        onSent={fetchJobs}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete application?"
        description={
          deleteTarget
            ? `This will permanently remove "${deleteTarget.company}${
                deleteTarget.role ? ` — ${deleteTarget.role}` : ''
              }" from your tracker.`
            : ''
        }
        onConfirm={handleConfirmDelete}
        loading={deleting}
      />
    </div>
  );
};

export default KanbanBoard;
