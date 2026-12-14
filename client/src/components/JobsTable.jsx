import React, { useEffect, useState, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Search,
  Download,
  RefreshCw,
  ExternalLink,
  MapPin,
  MoreHorizontal,
  Pencil,
  Trash2,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  ChevronDown,
  ChevronRight,
  X,
  Briefcase,
  Building2,
  Plus,
  Layers,
  List,
  ListChecks,
  AlertCircle,
  Mail,
} from 'lucide-react';
import {
  getJobs,
  updateJobStatus,
  deleteJob,
  groupJobsByCompany,
  getCompanyTheme,
  assignCompanyThemes,
  getCompanyInitials,
  getRoleTheme,
  assignRoleThemes,
  formatDisplayDate,
  getTodayDateInput,
  getDeadlineMeta,
  safeExternalUrl,
  STATUS_LIST,
  STATUS_BADGE_VARIANT,
  STATUS_HEX_COLORS,
  PRIORITY_LIST,
  PRIORITY_BADGE_VARIANT,
  COMMON_CITIES,
} from '../api/jobs';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Badge } from './ui/badge';
import { Tabs, TabsList, TabsTrigger } from './ui/tabs';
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

const JobsTable = ({ refreshKey = 0 }) => {
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(null);

  const [viewMode, setViewMode] = useState('grouped'); // 'grouped' | 'flat'
  const [searchText, setSearchText] = useState('');
  const [statusFilter, setStatusFilter] = useState(
    () => searchParams.get('status') || 'ALL'
  );
  const [priorityFilter, setPriorityFilter] = useState('ALL');
  const [cityFilter, setCityFilter] = useState(
    () => searchParams.get('city') || 'ALL'
  );
  const [sortField, setSortField] = useState('created_at');
  const [sortDir, setSortDir] = useState('desc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);

  const [sheetOpen, setSheetOpen] = useState(false);
  const [selectedJob, setSelectedJob] = useState(null);
  const [prefillCompany, setPrefillCompany] = useState(null);
  const [sheetInitialFocus, setSheetInitialFocus] = useState(null);
  const [expandedReqIds, setExpandedReqIds] = useState(() => new Set());
  const [composeJob, setComposeJob] = useState(null);
  const [composeOpen, setComposeOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadSeqRef = useRef(0);
  const statusSeqRef = useRef(new Map());
  const searchInputRef = useRef(null);

  useEffect(() => {
    const paramStatus = searchParams.get('status');
    const paramCity = searchParams.get('city');
    if (paramStatus) setStatusFilter(paramStatus);
    if (paramCity) setCityFilter(paramCity);
  }, [searchParams]);

  const fetchJobsData = async () => {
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
        title: 'Failed to load applications',
        description: 'Check that the backend API is running and reachable.',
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
    fetchJobsData();
  }, [refreshKey]);

  useEffect(() => {
    setPage(1);
  }, [searchText, statusFilter, priorityFilter, cityFilter, pageSize, viewMode]);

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

  const handleEdit = (record, focusSection = null) => {
    setPrefillCompany(null);
    setSheetInitialFocus(focusSection);
    setSelectedJob(record);
    setSheetOpen(true);
  };

  const handleAddRoleForCompany = (companySource) => {
    setSelectedJob(null);
    setSheetInitialFocus(null);
    setPrefillCompany({
      company: companySource.company,
      city: companySource.city || '',
      company_type: companySource.company_type || '',
      career_page_url: companySource.career_page_url || '',
    });
    setSheetOpen(true);
  };

  const handleOpenEmail = (job) => {
    setComposeJob(job);
    setComposeOpen(true);
  };

  const toggleRequirements = (jobId) => {
    const key = String(jobId);
    setExpandedReqIds((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleQuickStatusChange = async (
    job,
    nextStatus,
    skipUndo = false,
    restoreDateApplied = undefined
  ) => {
    if (job.status === nextStatus && restoreDateApplied === undefined) return;
    const prevStatus = job.status;
    const prevDateApplied = job.application_date || job.date_applied || null;
    const id = job.id || job._id;
    const key = String(id);
    const seq = (statusSeqRef.current.get(key) || 0) + 1;
    statusSeqRef.current.set(key, seq);

    const shouldAutoFillDate =
      restoreDateApplied === undefined &&
      nextStatus === 'Applied' &&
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
              status: nextStatus,
              application_status: nextStatus,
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
      const updated = await updateJobStatus(id, nextStatus, extra);
      if (statusSeqRef.current.get(key) !== seq) return;
      setJobs((prev) =>
        prev.map((j) => (String(j.id || j._id) === key ? { ...j, ...updated } : j))
      );
      toast({
        title: 'Status updated',
        description: `${job.company}${job.role ? ` (${job.role})` : ''} moved to ${nextStatus}.`,
        variant: 'success',
        action: skipUndo
          ? undefined
          : {
              label: 'Undo',
              onClick: () =>
                handleQuickStatusChange(
                  { ...job, status: nextStatus, application_date: nextDateApplied },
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
        title: 'Status update failed',
        description: 'Could not save the status change.',
        variant: 'destructive',
      });
    }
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
      fetchJobsData();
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

  const statusCounts = useMemo(() => {
    const counts = { ALL: jobs.length };
    STATUS_LIST.forEach((s) => {
      counts[s] = 0;
    });
    jobs.forEach((j) => {
      const s = j.status || 'To Apply';
      counts[s] = (counts[s] || 0) + 1;
    });
    return counts;
  }, [jobs]);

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

  const toggleSort = (field) => {
    if (sortField === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir(field === 'created_at' ? 'desc' : 'asc');
    }
  };

  const filteredJobs = useMemo(() => {
    const query = searchText.trim().toLowerCase();

    const matched = jobs.filter((job) => {
      const matchesSearch =
        !query ||
        (job.company && job.company.toLowerCase().includes(query)) ||
        (job.role && job.role.toLowerCase().includes(query)) ||
        (job.job_id && job.job_id.toLowerCase().includes(query)) ||
        (job.city && job.city.toLowerCase().includes(query)) ||
        (job.company_type && job.company_type.toLowerCase().includes(query)) ||
        (job.current_stage && job.current_stage.toLowerCase().includes(query)) ||
        (job.notes && job.notes.toLowerCase().includes(query)) ||
        (Array.isArray(job.key_requirements) &&
          job.key_requirements.some((req) => req.toLowerCase().includes(query)));

      const matchesStatus =
        statusFilter === 'ALL' ||
        (job.status && job.status.toLowerCase() === statusFilter.toLowerCase());

      const matchesPriority =
        priorityFilter === 'ALL' ||
        (job.priority && job.priority.toLowerCase() === priorityFilter.toLowerCase());

      const matchesCity =
        cityFilter === 'ALL' ||
        (job.city && job.city.toLowerCase().includes(cityFilter.toLowerCase()));

      return matchesSearch && matchesStatus && matchesPriority && matchesCity;
    });

    const mult = sortDir === 'asc' ? 1 : -1;
    const priorityRank = { High: 3, Medium: 2, Low: 1 };

    return [...matched].sort((a, b) => {
      if (sortField === 'created_at') {
        const diff =
          (new Date(a.created_at || 0).getTime() -
            new Date(b.created_at || 0).getTime()) *
          mult;
        if (diff !== 0) return diff;
        return ((Number(a.id) || 0) - (Number(b.id) || 0)) * mult;
      }
      if (sortField === 'priority') {
        return (
          ((priorityRank[a.priority] || 0) - (priorityRank[b.priority] || 0)) *
          mult
        );
      }
      const valA = String(a[sortField] || '').toLowerCase();
      const valB = String(b[sortField] || '').toLowerCase();
      return valA.localeCompare(valB) * mult;
    });
  }, [jobs, searchText, statusFilter, priorityFilter, cityFilter, sortField, sortDir]);

  const groupedCompanies = useMemo(
    () => groupJobsByCompany(filteredJobs),
    [filteredJobs]
  );

  const activeCollection =
    viewMode === 'grouped' ? groupedCompanies : filteredJobs;
  const totalPages = Math.max(1, Math.ceil(activeCollection.length / pageSize));
  const currentPage = Math.min(page, totalPages);

  const paginatedCompanies = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return groupedCompanies.slice(start, start + pageSize);
  }, [groupedCompanies, currentPage, pageSize]);

  const paginatedJobs = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredJobs.slice(start, start + pageSize);
  }, [filteredJobs, currentPage, pageSize]);

  const hasActiveFilters =
    Boolean(searchText) ||
    statusFilter !== 'ALL' ||
    priorityFilter !== 'ALL' ||
    cityFilter !== 'ALL';

  const handleStatusTabChange = (next) => {
    setStatusFilter(next);
    const params = new URLSearchParams(searchParams);
    if (next === 'ALL') params.delete('status');
    else params.set('status', next);
    setSearchParams(params, { replace: true });
  };

  const handleCityChange = (next) => {
    setCityFilter(next);
    const params = new URLSearchParams(searchParams);
    if (next === 'ALL') params.delete('city');
    else params.set('city', next);
    setSearchParams(params, { replace: true });
  };

  const handleResetFilters = () => {
    setSearchText('');
    setStatusFilter('ALL');
    setPriorityFilter('ALL');
    setCityFilter('ALL');
    setSearchParams({}, { replace: true });
  };

  const handleExportCSV = () => {
    if (!filteredJobs.length) return;
    const headers = [
      'Company',
      'Role',
      'Job ID',
      'City',
      'Company Type',
      'Status',
      'Priority',
      'Current Stage',
      'Last Date of Application',
      'Date Applied',
      'Next Follow-up',
      'Career Page URL',
      'Application Link',
      'Key Requirements',
      'Recruiter',
      'Added On',
      'Notes',
    ];

    const esc = (val) => {
      const raw = val == null ? '' : String(val);
      const safe = /^\s*[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
      return `"${safe.replace(/"/g, '""')}"`;
    };

    const rows = [
      headers.join(','),
      ...filteredJobs.map((j) =>
        [
          esc(j.company),
          esc(j.role),
          esc(j.job_id),
          esc(j.city),
          esc(j.company_type),
          esc(j.status),
          esc(j.priority),
          esc(j.current_stage),
          esc(j.application_deadline),
          esc(j.application_date),
          esc(j.follow_up_date),
          esc(j.career_page_url),
          esc(j.job_url),
          esc((j.key_requirements || []).join(' | ')),
          esc(j.contact_person),
          esc(j.created_at),
          esc(j.notes),
        ].join(',')
      ),
    ];

    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `jobtrack_applications_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);

    toast({
      title: 'CSV exported',
      description: `Downloaded ${filteredJobs.length} rows.`,
      variant: 'success',
    });
  };

  const SortIcon = ({ field }) => {
    if (sortField !== field) {
      return <ArrowUpDown className="h-3 w-3 opacity-50" />;
    }
    return sortDir === 'asc' ? (
      <ArrowUp className="h-3 w-3 text-primary" />
    ) : (
      <ArrowDown className="h-3 w-3 text-primary" />
    );
  };

  const getAriaSort = (field) => {
    if (sortField !== field) return 'none';
    return sortDir === 'asc' ? 'ascending' : 'descending';
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Applications
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Group by company to manage multiple roles and career pages, or inspect all roles in one table.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* View Mode Segmented Switch */}
          <div
            className="inline-flex rounded-md border bg-background p-0.5 shadow-sm"
            role="group"
            aria-label="View mode"
          >
            <button
              type="button"
              onClick={() => setViewMode('grouped')}
              className={`inline-flex items-center gap-1.5 rounded-[4px] px-2.5 py-1 text-xs font-medium transition-colors ${
                viewMode === 'grouped'
                  ? 'bg-zinc-100 text-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              By Company
            </button>
            <button
              type="button"
              onClick={() => setViewMode('flat')}
              className={`inline-flex items-center gap-1.5 rounded-[4px] px-2.5 py-1 text-xs font-medium transition-colors ${
                viewMode === 'flat'
                  ? 'bg-zinc-100 text-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              All Roles
            </button>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={handleExportCSV}
            disabled={filteredJobs.length === 0}
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </Button>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="outline"
                size="icon-sm"
                onClick={fetchJobsData}
                disabled={refreshing}
                aria-label="Refresh applications"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`}
                />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Refresh</TooltipContent>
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
            onClick={fetchJobsData}
            className="border-red-200 bg-white hover:bg-red-100/50 shrink-0"
          >
            Retry
          </Button>
        </div>
      )}

      {/* Unified Surface */}
      <div className="rounded-lg border bg-card shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        {/* Status Tabs */}
        <div className="px-4 pt-2">
          <Tabs value={statusFilter} onValueChange={handleStatusTabChange}>
            <TabsList>
              <TabsTrigger value="ALL">
                <span>All Statuses</span>
                <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] font-semibold text-zinc-700 tabular-nums">
                  {statusCounts.ALL || 0}
                </span>
              </TabsTrigger>
              {STATUS_LIST.map((status) => {
                const count = statusCounts[status] || 0;
                const isActive = statusFilter === status;
                return (
                  <TabsTrigger key={status} value={status}>
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{
                        backgroundColor: STATUS_HEX_COLORS[status] || '#71717a',
                      }}
                    />
                    <span>{status}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                        isActive
                          ? 'bg-primary/10 text-primary'
                          : 'bg-zinc-100 text-zinc-700'
                      }`}
                    >
                      {count}
                    </span>
                  </TabsTrigger>
                );
              })}
            </TabsList>
          </Tabs>
        </div>

        {/* Streamlined Filter Toolbar */}
        <div className="flex flex-col gap-3 border-b bg-zinc-50/50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                ref={searchInputRef}
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Search company, role, notes... (/)"
                className="pl-8 pr-8 h-9 bg-background"
              />
              {searchText && (
                <button
                  type="button"
                  onClick={() => setSearchText('')}
                  className="absolute right-2 top-2 rounded p-0.5 text-muted-foreground hover:text-foreground"
                  aria-label="Clear search"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <Select value={priorityFilter} onValueChange={setPriorityFilter}>
              <SelectTrigger className="h-9 w-[140px] bg-background">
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

            <Select value={cityFilter} onValueChange={handleCityChange}>
              <SelectTrigger className="h-9 w-[150px] bg-background">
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

            {hasActiveFilters && (
              <Button
                variant="ghost"
                size="sm"
                onClick={handleResetFilters}
                className="text-muted-foreground hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
                Reset
              </Button>
            )}
          </div>

          <span className="text-xs text-muted-foreground tabular-nums">
            {filteredJobs.length} {filteredJobs.length === 1 ? 'role' : 'roles'}{' '}
            across {groupedCompanies.length}{' '}
            {groupedCompanies.length === 1 ? 'company' : 'companies'}
          </span>
        </div>

        {/* Content Area */}
        <div>
          {loading ? (
            <div className="p-4 space-y-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="flex items-center gap-4">
                  <Skeleton className="h-5 w-40" />
                  <Skeleton className="h-5 w-48" />
                  <Skeleton className="h-6 w-24 rounded-full" />
                  <Skeleton className="h-5 w-20" />
                  <Skeleton className="h-5 flex-1" />
                </div>
              ))}
            </div>
          ) : activeCollection.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 px-4 text-center">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-zinc-100 text-zinc-600 mb-3">
                <Briefcase className="h-5 w-5" />
              </div>
              <h3 className="text-sm font-semibold text-foreground">
                {hasActiveFilters
                  ? 'No applications match these filters'
                  : 'No applications tracked yet'}
              </h3>
              <p className="mt-1 max-w-sm text-xs text-muted-foreground">
                {hasActiveFilters
                  ? 'Clear active filters or switch tabs to see all saved roles.'
                  : 'Use "Add Application" in the top bar to start tracking your pipeline.'}
              </p>
              {hasActiveFilters && (
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-4"
                  onClick={handleResetFilters}
                >
                  Clear Filters
                </Button>
              )}
            </div>
          ) : viewMode === 'grouped' ? (
            /* Grouped by Company View — breathable color-coded company cards & distinct role rows */
            <div className="p-4 space-y-3.5 bg-zinc-50/45">
              {(() => {
                const companyThemes = assignCompanyThemes(paginatedCompanies);
                return paginatedCompanies.map((group, groupIdx) => {
                  const careerUrl = safeExternalUrl(group.career_page_url);
                  const companyTheme = companyThemes[groupIdx];
                  const initials = getCompanyInitials(group.company);
                  const roleThemes = assignRoleThemes(group.roles);

                  return (
                  <div
                    key={group.key}
                    className={`rounded-xl border ${companyTheme.border} bg-card shadow-[0_1px_2px_rgba(0,0,0,0.03)] overflow-hidden`}
                  >
                    {/* Company Group Header */}
                    <div
                      className={`flex flex-wrap items-center justify-between gap-3 ${companyTheme.headerBg} px-4 py-3 border-b ${companyTheme.border}`}
                    >
                      <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                        <div
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-semibold tracking-tight ${companyTheme.avatarBg} ${companyTheme.avatarText}`}
                          aria-hidden="true"
                        >
                          {initials}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-foreground">
                              {group.company}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${companyTheme.avatarBg} ${companyTheme.avatarText}`}
                            >
                              {group.roles.length}{' '}
                              {group.roles.length === 1 ? 'role' : 'roles'}
                            </span>
                          </div>
                          {(group.company_type || group.city) && (
                            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                              {group.company_type && (
                                <span>{group.company_type}</span>
                              )}
                              {group.company_type && group.city && (
                                <span aria-hidden="true">·</span>
                              )}
                              {group.city && (
                                <span className="inline-flex items-center gap-1">
                                  <MapPin className="h-3 w-3 shrink-0" />
                                  {group.city}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {careerUrl ? (
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8 px-2.5 text-xs bg-background"
                            asChild
                          >
                            <a
                              href={careerUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              <Building2 className="h-3.5 w-3.5 text-muted-foreground" />
                              Career Page
                              <ExternalLink className="h-3 w-3 opacity-60" />
                            </a>
                          </Button>
                        ) : (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 px-2.5 text-xs text-foreground/75 hover:bg-background/80 hover:text-foreground"
                            onClick={() => handleEdit(group.roles[0])}
                          >
                            <Building2 className="h-3.5 w-3.5" />
                            Add Career Link
                          </Button>
                        )}

                        <Button
                          variant="outline"
                          size="sm"
                          className="h-8 px-2.5 text-xs bg-background"
                          onClick={() => handleAddRoleForCompany(group)}
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Add Role
                        </Button>
                      </div>
                    </div>

                    {/* Roles within this Company */}
                    <div className="divide-y divide-zinc-100">
                      {group.roles.map((job, roleIdx) => {
                        const id = job.id || job._id;
                        const status = job.status || 'To Apply';
                        const priority = job.priority || 'Medium';
                        const jobUrl = safeExternalUrl(job.job_url);
                        const roleTheme = roleThemes[roleIdx];
                        const reqs = Array.isArray(job.key_requirements)
                          ? job.key_requirements
                          : [];
                        const isReqExpanded = expandedReqIds.has(String(id));
                        const reqPanelId = `grouped-req-panel-${id}`;
                        const deadlineMeta =
                          job.application_deadline &&
                          ['To Apply', 'Looking for a Referral'].includes(status)
                            ? getDeadlineMeta(job.application_deadline)
                            : null;

                        return (
                          <div key={id} className={roleTheme.rowBg}>
                            <div className="flex flex-col gap-3 px-4 py-3 transition-colors sm:grid sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto] sm:items-center sm:gap-4">
                              <button
                                type="button"
                                onClick={() => handleEdit(job)}
                                className="min-w-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
                              >
                                <div className="flex flex-wrap items-center gap-2">
                                  <span
                                    className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-0.5 text-xs font-semibold ${roleTheme.pill}`}
                                  >
                                    <span
                                      className={`h-1.5 w-1.5 rounded-full shrink-0 ${roleTheme.dot}`}
                                    />
                                    <span className="truncate max-w-[260px]">
                                      {job.role || 'Role unspecified'}
                                    </span>
                                  </span>
                                  {job.job_id && (
                                    <span className="rounded border border-border/80 bg-background/80 px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
                                      #{job.job_id}
                                    </span>
                                  )}
                                  {job.city && job.city !== group.city && (
                                    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                                      <MapPin className="h-3 w-3" />
                                      {job.city}
                                    </span>
                                  )}
                                </div>
                              </button>

                              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground tabular-nums">
                                <span className="font-medium text-foreground/80">
                                  {job.current_stage || 'Not Started'}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>
                                  {job.application_date
                                    ? `Applied ${formatDisplayDate(
                                        job.application_date
                                      )}`
                                    : `Added ${
                                        formatDisplayDate(job.created_at) || '—'
                                      }`}
                                </span>
                                {deadlineMeta && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <Badge
                                      variant={deadlineMeta.variant}
                                      className="px-1.5 py-0 text-[10px]"
                                    >
                                      Apply by {formatDisplayDate(job.application_deadline)} ({deadlineMeta.label})
                                    </Badge>
                                  </>
                                )}
                                {job.follow_up_date && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>
                                      Follow-up{' '}
                                      {formatDisplayDate(job.follow_up_date)}
                                    </span>
                                  </>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
                                <RoleRequirementsTrigger
                                  count={reqs.length}
                                  expanded={isReqExpanded}
                                  controlsId={reqPanelId}
                                  onToggle={() => toggleRequirements(id)}
                                />

                                <StatusDropdown
                                  status={status}
                                  onSelect={(s) =>
                                    handleQuickStatusChange(job, s)
                                  }
                                />

                                <Badge
                                  variant={
                                    PRIORITY_BADGE_VARIANT[priority] || 'neutral'
                                  }
                                >
                                  {priority}
                                </Badge>

                                {jobUrl && (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    className="h-7 px-2 text-xs bg-background"
                                    asChild
                                  >
                                    <a
                                      href={jobUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                    >
                                      <ExternalLink className="h-3 w-3 text-primary" />
                                      Job Link
                                    </a>
                                  </Button>
                                )}

                                <RowActionsMenu
                                  job={job}
                                  onEdit={() => handleEdit(job)}
                                  onEmail={() => handleOpenEmail(job)}
                                  onAddRole={() => handleAddRoleForCompany(job)}
                                  onDelete={() => setDeleteTarget(job)}
                                />
                              </div>
                            </div>

                            {isReqExpanded && (
                              <RoleRequirementsPanel
                                id={reqPanelId}
                                requirements={reqs}
                                dotClass={roleTheme.dot}
                                onEdit={() => handleEdit(job, 'requirements')}
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                  );
                });
              })()}
            </div>
          ) : (
            /* Flat All-Roles Table (Desktop) + Cards (Mobile) */
            <>
              {/* Mobile Cards (< md) */}
              <div className="p-3 space-y-2.5 bg-zinc-50/45 md:hidden">
                {paginatedJobs.map((job, idx) => {
                  const id = job.id || job._id;
                  const status = job.status || 'To Apply';
                  const priority = job.priority || 'Medium';
                  const careerUrl = safeExternalUrl(job.career_page_url);
                  const jobUrl = safeExternalUrl(job.job_url);
                  const companyTheme = getCompanyTheme(job.company, idx);
                  const roleTheme = getRoleTheme(job.role, idx);
                  const reqs = Array.isArray(job.key_requirements)
                    ? job.key_requirements
                    : [];
                  const isReqExpanded = expandedReqIds.has(String(id));
                  const reqPanelId = `mobile-req-panel-${id}`;

                  return (
                    <div
                      key={id}
                      className={`rounded-xl border ${companyTheme.border} bg-card overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.03)]`}
                    >
                      <div className="p-3.5 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => handleEdit(job)}
                          className="min-w-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded space-y-1"
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[10px] font-semibold ${companyTheme.avatarBg} ${companyTheme.avatarText}`}
                            >
                              {getCompanyInitials(job.company)}
                            </span>
                            <span className="font-semibold text-sm text-foreground">
                              {job.company}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium ${roleTheme.pill}`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${roleTheme.dot}`}
                              />
                              {job.role || 'Role unspecified'}
                            </span>
                            {job.job_id && (
                              <span className="rounded border bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                                #{job.job_id}
                              </span>
                            )}
                          </div>
                        </button>
                        <RowActionsMenu
                          job={job}
                          onEdit={() => handleEdit(job)}
                          onEmail={() => handleOpenEmail(job)}
                          onAddRole={() => handleAddRoleForCompany(job)}
                          onDelete={() => setDeleteTarget(job)}
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <StatusDropdown
                          status={status}
                          onSelect={(s) => handleQuickStatusChange(job, s)}
                        />
                        <Badge
                          variant={PRIORITY_BADGE_VARIANT[priority] || 'neutral'}
                        >
                          {priority}
                        </Badge>
                        <RoleRequirementsTrigger
                          count={reqs.length}
                          expanded={isReqExpanded}
                          controlsId={reqPanelId}
                          onToggle={() => toggleRequirements(id)}
                        />
                        {job.city && (
                          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                            <MapPin className="h-3 w-3" />
                            {job.city}
                          </span>
                        )}
                      </div>

                      {(careerUrl || jobUrl) && (
                        <div className="flex items-center gap-2 pt-1">
                          {careerUrl && (
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-7 px-2 text-xs"
                              asChild
                            >
                              <a
                                href={careerUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                <Building2 className="h-3 w-3" />
                                Career Page
                              </a>
                            </Button>
                          )}
                          {jobUrl && (
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-7 px-2 text-xs"
                              asChild
                            >
                              <a
                                href={jobUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                <ExternalLink className="h-3 w-3 text-primary" />
                                Application Link
                              </a>
                            </Button>
                          )}
                        </div>
                      )}
                      </div>

                      {isReqExpanded && (
                        <RoleRequirementsPanel
                          id={reqPanelId}
                          requirements={reqs}
                          dotClass={roleTheme.dot}
                          onEdit={() => handleEdit(job, 'requirements')}
                        />
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table (md+) */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b bg-zinc-50/70 text-xs font-medium text-muted-foreground">
                      <th
                        className="py-2.5 pl-4 pr-3"
                        aria-sort={getAriaSort('company')}
                      >
                        <button
                          type="button"
                          onClick={() => toggleSort('company')}
                          className="inline-flex items-center gap-1 hover:text-foreground"
                        >
                          Company
                          <SortIcon field="company" />
                        </button>
                      </th>
                      <th
                        className="px-3 py-2.5"
                        aria-sort={getAriaSort('role')}
                      >
                        <button
                          type="button"
                          onClick={() => toggleSort('role')}
                          className="inline-flex items-center gap-1 hover:text-foreground"
                        >
                          Role & Location
                          <SortIcon field="role" />
                        </button>
                      </th>
                      <th className="px-3 py-2.5">Status</th>
                      <th
                        className="px-3 py-2.5"
                        aria-sort={getAriaSort('priority')}
                      >
                        <button
                          type="button"
                          onClick={() => toggleSort('priority')}
                          className="inline-flex items-center gap-1 hover:text-foreground"
                        >
                          Priority
                          <SortIcon field="priority" />
                        </button>
                      </th>
                      <th
                        className="px-3 py-2.5"
                        aria-sort={getAriaSort('created_at')}
                      >
                        <button
                          type="button"
                          onClick={() => toggleSort('created_at')}
                          className="inline-flex items-center gap-1 hover:text-foreground"
                        >
                          Stage & Timeline
                          <SortIcon field="created_at" />
                        </button>
                      </th>
                      <th className="py-2.5 pl-3 pr-4 text-right">
                        Links & Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {paginatedJobs.map((job, idx) => {
                      const id = job.id || job._id;
                      const status = job.status || 'To Apply';
                      const priority = job.priority || 'Medium';
                      const careerUrl = safeExternalUrl(job.career_page_url);
                      const jobUrl = safeExternalUrl(job.job_url);
                      const companyTheme = getCompanyTheme(job.company, idx);
                      const roleTheme = getRoleTheme(job.role, idx);
                      const reqs = Array.isArray(job.key_requirements)
                        ? job.key_requirements
                        : [];
                      const isReqExpanded = expandedReqIds.has(String(id));
                      const reqPanelId = `flat-req-panel-${id}`;

                      return (
                        <React.Fragment key={id}>
                        <tr
                          tabIndex={0}
                          onClick={() => handleEdit(job)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              handleEdit(job);
                            }
                          }}
                          className={`group cursor-pointer transition-colors focus-visible:outline-none ${
                            idx % 2 === 1 ? 'bg-zinc-50/45' : 'bg-background'
                          } hover:bg-zinc-100/70 focus-visible:bg-zinc-100/70`}
                        >
                          <td className="py-3 pl-4 pr-3 align-top">
                            <div className="flex items-center gap-2.5">
                              <span
                                className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[11px] font-semibold ${companyTheme.avatarBg} ${companyTheme.avatarText}`}
                                aria-hidden="true"
                              >
                                {getCompanyInitials(job.company)}
                              </span>
                              <div>
                                <div className="font-medium text-foreground">
                                  {job.company}
                                </div>
                                {job.company_type && (
                                  <div className="text-xs text-muted-foreground">
                                    {job.company_type}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>

                          <td className="px-3 py-3 align-top max-w-[280px]">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium ${roleTheme.pill}`}
                              >
                                <span
                                  className={`h-1.5 w-1.5 rounded-full shrink-0 ${roleTheme.dot}`}
                                />
                                <span className="truncate max-w-[200px]">
                                  {job.role || 'Role unspecified'}
                                </span>
                              </span>
                              {job.job_id && (
                                <span className="rounded border bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                                  #{job.job_id}
                                </span>
                              )}
                            </div>
                            {job.city && (
                              <div className="mt-1 flex items-center gap-1 text-xs text-muted-foreground truncate">
                                <MapPin className="h-3 w-3 shrink-0" />
                                <span className="truncate">{job.city}</span>
                              </div>
                            )}
                          </td>

                          <td
                            className="px-3 py-3 align-top"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <StatusDropdown
                              status={status}
                              onSelect={(s) => handleQuickStatusChange(job, s)}
                            />
                          </td>

                          <td className="px-3 py-3 align-top">
                            <Badge
                              variant={
                                PRIORITY_BADGE_VARIANT[priority] || 'neutral'
                              }
                            >
                              {priority}
                            </Badge>
                          </td>

                          <td className="px-3 py-3 align-top text-xs">
                            <div className="text-foreground">
                              {job.current_stage || 'Not Started'}
                            </div>
                            <div className="mt-0.5 text-muted-foreground tabular-nums">
                              {job.application_date
                                ? `Applied ${formatDisplayDate(
                                    job.application_date
                                  )}`
                                : `Added ${
                                    formatDisplayDate(job.created_at) || '—'
                                  }`}
                            </div>
                            {job.application_deadline && (
                              <div className="mt-0.5 text-[11px] text-amber-700 tabular-nums">
                                Due {formatDisplayDate(job.application_deadline)}
                              </div>
                            )}
                          </td>

                          <td
                            className="py-3 pl-3 pr-4 align-top text-right whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center justify-end gap-1">
                              <RoleRequirementsTrigger
                                count={reqs.length}
                                expanded={isReqExpanded}
                                controlsId={reqPanelId}
                                onToggle={() => toggleRequirements(id)}
                              />

                              {careerUrl && (
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <Button
                                      variant="ghost"
                                      size="icon-sm"
                                      asChild
                                      aria-label="Open company career page"
                                    >
                                      <a
                                        href={careerUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                      >
                                        <Building2 className="h-3.5 w-3.5 text-muted-foreground" />
                                      </a>
                                    </Button>
                                  </TooltipTrigger>
                                  <TooltipContent>
                                    Open career page
                                  </TooltipContent>
                                </Tooltip>
                              )}

                              {jobUrl && (
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <Button
                                      variant="ghost"
                                      size="icon-sm"
                                      asChild
                                      aria-label="Open role application link"
                                    >
                                      <a
                                        href={jobUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                      >
                                        <ExternalLink className="h-3.5 w-3.5 text-primary" />
                                      </a>
                                    </Button>
                                  </TooltipTrigger>
                                  <TooltipContent>
                                    Open application link
                                  </TooltipContent>
                                </Tooltip>
                              )}

                              <RowActionsMenu
                                job={job}
                                onEdit={() => handleEdit(job)}
                                onEmail={() => handleOpenEmail(job)}
                                onAddRole={() => handleAddRoleForCompany(job)}
                                onDelete={() => setDeleteTarget(job)}
                              />
                            </div>
                          </td>
                        </tr>
                        {isReqExpanded && (
                          <tr className="bg-zinc-50/50">
                            <td colSpan={6} className="p-0">
                              <RoleRequirementsPanel
                                id={reqPanelId}
                                requirements={reqs}
                                dotClass={roleTheme.dot}
                                onEdit={() => handleEdit(job, 'requirements')}
                              />
                            </td>
                          </tr>
                        )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        {/* Pagination Footer */}
        {!loading && activeCollection.length > 0 && (
          <div className="flex flex-col gap-3 border-t px-4 py-3 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2 tabular-nums">
              <span>
                Showing {(currentPage - 1) * pageSize + 1}–
                {Math.min(currentPage * pageSize, activeCollection.length)} of{' '}
                {activeCollection.length}{' '}
                {viewMode === 'grouped' ? 'companies' : 'applications'}
              </span>
              <span className="text-border">|</span>
              <Select
                value={String(pageSize)}
                onValueChange={(v) => setPageSize(Number(v))}
              >
                <SelectTrigger className="h-7 w-[112px] text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[15, 30, 50, 100].map((size) => (
                    <SelectItem key={size} value={String(size)}>
                      {size} / page
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center gap-1.5 tabular-nums">
              <Button
                variant="outline"
                size="sm"
                className="h-7 px-2.5 text-xs"
                onClick={() => setPage(Math.max(1, currentPage - 1))}
                disabled={currentPage <= 1}
              >
                Previous
              </Button>
              <span className="px-2 text-foreground font-medium">
                Page {currentPage} of {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                className="h-7 px-2.5 text-xs"
                onClick={() => setPage(Math.min(totalPages, currentPage + 1))}
                disabled={currentPage >= totalPages}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </div>

      <JobSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        jobToEdit={selectedJob}
        prefillCompany={prefillCompany}
        initialFocus={sheetInitialFocus}
        allJobs={jobs}
        onSuccess={fetchJobsData}
      />

      <EmailComposeModal
        open={composeOpen}
        onOpenChange={setComposeOpen}
        job={composeJob}
        allJobs={jobs}
        onSent={fetchJobsData}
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

function StatusDropdown({ status, onSelect }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="inline-flex items-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Badge
            variant={STATUS_BADGE_VARIANT[status] || 'neutral'}
            className="cursor-pointer pr-1.5"
          >
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{
                backgroundColor: STATUS_HEX_COLORS[status] || '#71717a',
              }}
            />
            {status}
            <ChevronDown className="h-3 w-3 opacity-60" />
          </Badge>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuLabel>Move to status</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {STATUS_LIST.map((s) => (
          <DropdownMenuItem
            key={s}
            onClick={() => onSelect(s)}
            className={s === status ? 'font-semibold bg-accent/60' : ''}
          >
            <span
              className="h-2 w-2 rounded-full"
              style={{
                backgroundColor: STATUS_HEX_COLORS[s] || '#71717a',
              }}
            />
            {s}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function RowActionsMenu({ job, onEdit, onEmail, onAddRole, onDelete }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label="Row actions">
          <MoreHorizontal className="h-4 w-4 text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={onEdit}>
          <Pencil className="h-3.5 w-3.5" />
          Inspect & Edit
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onEmail}>
          <Mail className="h-3.5 w-3.5 text-purple-700" />
          Compose Email (AI + Gmail)
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onAddRole}>
          <Plus className="h-3.5 w-3.5" />
          Add Role at {job.company}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={onDelete}
          className="text-destructive focus:text-destructive"
        >
          <Trash2 className="h-3.5 w-3.5" />
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function RoleRequirementsTrigger({ count, expanded, controlsId, onToggle }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={expanded}
      aria-controls={controlsId}
      className={`inline-flex h-7 items-center gap-1.5 rounded-md border px-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
        expanded
          ? 'border-primary/40 bg-primary/10 text-primary'
          : count > 0
          ? 'border-border bg-background text-foreground hover:bg-zinc-100'
          : 'border-dashed border-border/90 bg-background/70 text-muted-foreground hover:bg-background hover:text-foreground'
      }`}
    >
      <ListChecks className="h-3.5 w-3.5 shrink-0" />
      <span>Reqs</span>
      {count > 0 && (
        <span
          className={`rounded-full px-1.5 py-0 text-[10px] font-semibold tabular-nums ${
            expanded
              ? 'bg-primary/15 text-primary'
              : 'bg-zinc-100 text-zinc-700'
          }`}
        >
          {count}
        </span>
      )}
      {expanded ? (
        <ChevronDown className="h-3 w-3 opacity-70" />
      ) : (
        <ChevronRight className="h-3 w-3 opacity-70" />
      )}
    </button>
  );
}

function RoleRequirementsPanel({ id, requirements = [], dotClass = 'bg-primary', onEdit }) {
  return (
    <div
      id={id}
      className="border-t border-border/60 bg-background/90 px-4 py-3 space-y-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-foreground min-w-0">
          <ListChecks className="h-3.5 w-3.5 text-primary shrink-0" />
          <span className="whitespace-nowrap">Key Requirements</span>
          <span className="whitespace-nowrap shrink-0 rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-700 tabular-nums">
            {requirements.length} {requirements.length === 1 ? 'point' : 'points'}
          </span>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 px-2 text-xs text-primary hover:bg-primary/5 shrink-0 whitespace-nowrap"
          onClick={onEdit}
        >
          <Pencil className="h-3 w-3" />
          {requirements.length > 0 ? 'Edit requirements' : 'Add requirements'}
        </Button>
      </div>

      {requirements.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          No key requirements saved from the job portal yet. Add bullet points to review them quickly here.
        </p>
      ) : (
        <ul
          className={`grid grid-cols-1 gap-x-6 gap-y-1.5 ${
            requirements.length >= 4 ? 'md:grid-cols-2' : ''
          }`}
        >
          {requirements.map((item, idx) => (
            <li
              key={idx}
              className="flex items-start gap-2 text-xs sm:text-[13px] leading-relaxed text-foreground"
            >
              <span
                className={`mt-1.5 h-1.5 w-1.5 rounded-full shrink-0 ${dotClass}`}
                aria-hidden="true"
              />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default JobsTable;
