import React, { useEffect, useState, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  RefreshCw,
  ArrowRight,
  CalendarClock,
  BellRing,
  Sparkles,
  MapPin,
  Clock,
  Building2,
  ExternalLink,
  Plus,
  Search,
  AlertCircle,
  Info,
  X,
} from 'lucide-react';
import {
  getJobs,
  getStats,
  computeActionRadar,
  groupJobsByCompany,
  assignCompanyThemes,
  getCompanyInitials,
  assignRoleThemes,
  formatDisplayDate,
  getDeadlineMeta,
  safeExternalUrl,
  STATUS_BADGE_VARIANT,
  STATUS_HEX_COLORS,
  PRIORITY_BADGE_VARIANT,
} from '../api/jobs';
import { Button } from './ui/button';
import { Badge } from './ui/badge';
import { Input } from './ui/input';
import { Skeleton } from './ui/skeleton';
import { Tooltip, TooltipContent, TooltipTrigger } from './ui/tooltip';
import { useToast } from './ui/toast';
import { JobSheet } from './JobSheet';

const Dashboard = ({ refreshKey = 0 }) => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [jobs, setJobs] = useState([]);
  const [companyQuery, setCompanyQuery] = useState('');
  const [stats, setStats] = useState({
    totalJobs: 0,
    totalCompanies: 0,
    applied: 0,
    inProgress: 0,
    offers: 0,
    rejected: 0,
    toApply: 0,
    lookingForReferral: 0,
    withdrawn: 0,
    statusDistribution: [],
    jobsByCity: [],
    recentActivity: [],
  });

  const [sheetOpen, setSheetOpen] = useState(false);
  const [selectedJob, setSelectedJob] = useState(null);
  const [prefillCompany, setPrefillCompany] = useState(null);
  const loadSeqRef = useRef(0);

  const loadDashboard = async () => {
    const reqId = ++loadSeqRef.current;
    const isInitial = jobs.length === 0;
    try {
      if (isInitial) setLoading(true);
      else setRefreshing(true);
      setLoadError(null);

      const [statsData, allJobs] = await Promise.all([getStats(), getJobs()]);
      if (reqId !== loadSeqRef.current) return;
      setStats(statsData);
      setJobs(allJobs);
    } catch {
      if (reqId !== loadSeqRef.current) return;
      setLoadError('Unable to reach the job tracker server. Verify the backend is running.');
      toast({
        title: 'Could not load dashboard',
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
    loadDashboard();
  }, [refreshKey]);

  const radar = useMemo(() => computeActionRadar(jobs), [jobs]);

  const companyGroups = useMemo(() => {
    const grouped = groupJobsByCompany(jobs);
    return grouped.sort((a, b) => {
      if (b.roles.length !== a.roles.length) {
        return b.roles.length - a.roles.length;
      }
      return a.company.localeCompare(b.company);
    });
  }, [jobs]);

  const filteredCompanyGroups = useMemo(() => {
    const q = companyQuery.trim().toLowerCase();
    const list = !q
      ? companyGroups
      : companyGroups.filter(
          (g) =>
            g.company.toLowerCase().includes(q) ||
            (g.city && g.city.toLowerCase().includes(q)) ||
            (g.company_type && g.company_type.toLowerCase().includes(q)) ||
            g.roles.some(
              (r) =>
                (r.role && r.role.toLowerCase().includes(q)) ||
                (r.job_id && r.job_id.toLowerCase().includes(q))
            )
        );
    return q ? list.slice(0, 12) : list.slice(0, 8);
  }, [companyGroups, companyQuery]);

  const totalCompanies = useMemo(
    () => stats.totalCompanies || companyGroups.length,
    [stats.totalCompanies, companyGroups.length]
  );

  const responseRate = useMemo(() => {
    const responded = stats.inProgress + stats.offers + stats.rejected;
    const submitted = stats.applied + responded;
    if (submitted === 0) return '0%';
    return `${Math.round((responded / submitted) * 100)}%`;
  }, [stats]);

  const targetQueue = useMemo(() => {
    const rank = { High: 3, Medium: 2, Low: 1 };
    return jobs
      .filter(
        (j) => j.status === 'To Apply' || j.status === 'Looking for a Referral'
      )
      .sort((a, b) => (rank[b.priority] || 0) - (rank[a.priority] || 0))
      .slice(0, 6);
  }, [jobs]);

  const recentJobs = useMemo(() => {
    return [...jobs]
      .sort((a, b) => {
        const diff =
          new Date(b.updated_at || b.created_at || 0).getTime() -
          new Date(a.updated_at || a.created_at || 0).getTime();
        if (diff !== 0) return diff;
        return (Number(b.id) || 0) - (Number(a.id) || 0);
      })
      .slice(0, 6);
  }, [jobs]);

  const maxCityCount = useMemo(() => {
    if (!stats.jobsByCity.length) return 1;
    return Math.max(...stats.jobsByCity.map((c) => c.count), 1);
  }, [stats.jobsByCity]);

  const openJob = (job) => {
    setPrefillCompany(null);
    setSelectedJob(job);
    setSheetOpen(true);
  };

  const openAddRoleForCompany = (group) => {
    setSelectedJob(null);
    setPrefillCompany({
      company: group.company,
      city: group.city,
      company_type: group.company_type,
      career_page_url: group.career_page_url,
    });
    setSheetOpen(true);
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <Skeleton className="h-7 w-40" />
          <Skeleton className="h-8 w-24" />
        </div>
        <Skeleton className="h-20 w-full rounded-lg" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <Skeleton className="h-72 rounded-lg lg:col-span-7" />
          <Skeleton className="h-72 rounded-lg lg:col-span-5" />
        </div>
        <Skeleton className="h-64 w-full rounded-lg" />
      </div>
    );
  }

  const hasRadarItems =
    radar.upcomingInterviews.length > 0 ||
    radar.followUpsDue.length > 0 ||
    radar.deadlinesApproaching.length > 0 ||
    radar.staleApplications.length > 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Overview
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Pipeline health, follow-up radar, and multi-role company coverage.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={loadDashboard}
          disabled={refreshing}
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`}
          />
          Refresh
        </Button>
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
            onClick={loadDashboard}
            className="border-red-200 bg-white hover:bg-red-100/50 shrink-0"
          >
            Retry
          </Button>
        </div>
      )}

      {/* Unified Tabular Pipeline Strip */}
      <div className="grid grid-cols-2 divide-y sm:grid-cols-3 lg:grid-cols-6 lg:divide-y-0 lg:divide-x rounded-lg border bg-card shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        {[
          {
            label: 'Total Roles',
            value: stats.totalJobs,
            sub: `${totalCompanies} ${totalCompanies === 1 ? 'company' : 'companies'}`,
            tone: 'text-foreground',
            to: '/applications',
          },
          {
            label: 'To Apply',
            value: stats.toApply,
            sub:
              stats.lookingForReferral > 0
                ? `+${stats.lookingForReferral} referral`
                : undefined,
            tone: 'text-zinc-700',
            to: '/applications?status=To+Apply',
          },
          {
            label: 'Applied',
            value: stats.applied,
            tone: 'text-blue-700',
            to: '/applications?status=Applied',
          },
          {
            label: 'In Progress',
            value: stats.inProgress,
            tone: 'text-amber-700',
            to: '/applications?status=In+Progress',
          },
          {
            label: 'Offers',
            value: stats.offers,
            tone: 'text-emerald-700',
            to: '/applications?status=Offer',
          },
          {
            label: 'Response Rate',
            value: responseRate,
            tooltip: 'Responded (In Progress + Offer + Rejected) out of all submitted roles',
            tone: 'text-foreground',
            to: '/applications',
          },
        ].map((metric) => (
          <button
            key={metric.label}
            type="button"
            onClick={() => navigate(metric.to)}
            className="px-4 py-3.5 text-left transition-colors hover:bg-zinc-50/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          >
            <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <span>{metric.label}</span>
              {metric.tooltip && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span
                      className="inline-flex text-muted-foreground/70 hover:text-foreground"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Info className="h-3 w-3" />
                    </span>
                  </TooltipTrigger>
                  <TooltipContent className="max-w-xs">
                    {metric.tooltip}
                  </TooltipContent>
                </Tooltip>
              )}
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span
                className={`text-2xl font-semibold tracking-tight tabular-nums ${metric.tone}`}
              >
                {metric.value}
              </span>
              {metric.sub && (
                <span className="text-[11px] text-muted-foreground tabular-nums">
                  {metric.sub}
                </span>
              )}
            </div>
          </button>
        ))}
      </div>

      {/* Primary Workspace Split: Action Radar + Stage Breakdown */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="lg:col-span-7 rounded-lg border bg-card shadow-[0_1px_2px_rgba(0,0,0,0.03)] flex flex-col">
          <div className="flex items-center justify-between border-b px-5 py-3">
            <div className="flex items-center gap-2">
              {hasRadarItems ? (
                <BellRing className="h-4 w-4 text-amber-600" />
              ) : (
                <Sparkles className="h-4 w-4 text-primary" />
              )}
              <h2 className="text-sm font-semibold text-foreground">
                {hasRadarItems ? 'Action Radar' : 'Ready to Apply'}
              </h2>
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs text-primary"
              onClick={() => navigate('/applications')}
            >
              All applications
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>

          <div className="divide-y flex-1">
            {hasRadarItems ? (
              <>
                {radar.upcomingInterviews.slice(0, 3).map((job) => (
                  <RadarRow
                    key={`int-${job.id}`}
                    job={job}
                    badge={
                      <Badge variant="warning">
                        <CalendarClock className="h-3 w-3" />
                        {job.daysUntil === 0 ? 'Today' : `In ${job.daysUntil}d`}
                      </Badge>
                    }
                    subtitle={
                      [job.role, job.interview_round || job.current_stage]
                        .filter(Boolean)
                        .join(' · ') || 'Interview scheduled'
                    }
                    trailing={formatDisplayDate(job.interview_date)}
                    onOpen={() => openJob(job)}
                  />
                ))}

                {radar.followUpsDue.slice(0, 3).map((job) => (
                  <RadarRow
                    key={`fup-${job.id}`}
                    job={job}
                    badge={
                      <Badge variant={job.daysDiff < 0 ? 'destructive' : 'info'}>
                        {job.daysDiff < 0
                          ? `${Math.abs(job.daysDiff)}d overdue`
                          : job.daysDiff === 0
                          ? 'Follow-up today'
                          : `In ${job.daysDiff}d`}
                      </Badge>
                    }
                    subtitle={job.role || 'Follow-up check-in'}
                    trailing={formatDisplayDate(job.follow_up_date)}
                    onOpen={() => openJob(job)}
                  />
                ))}

                {radar.deadlinesApproaching.slice(0, 3).map((job) => {
                  const dl = getDeadlineMeta(job.application_deadline);
                  return (
                    <RadarRow
                      key={`dl-${job.id}`}
                      job={job}
                      badge={
                        <Badge variant={dl?.variant || 'warning'}>
                          <CalendarClock className="h-3 w-3" />
                          {dl?.label || 'Deadline'}
                        </Badge>
                      }
                      subtitle={
                        [job.role, job.job_id ? `#${job.job_id}` : null]
                          .filter(Boolean)
                          .join(' · ') || 'Application deadline'
                      }
                      trailing={formatDisplayDate(job.application_deadline)}
                      onOpen={() => openJob(job)}
                    />
                  );
                })}

                {radar.staleApplications.slice(0, 2).map((job) => (
                  <RadarRow
                    key={`stale-${job.id}`}
                    job={job}
                    badge={
                      <Badge variant="neutral">
                        <Clock className="h-3 w-3" />
                        {job.ageDays}d waiting
                      </Badge>
                    }
                    subtitle={`${
                      job.role || 'Application'
                    } — no response yet, consider following up`}
                    onOpen={() => openJob(job)}
                  />
                ))}
              </>
            ) : targetQueue.length > 0 ? (
              targetQueue.map((job) => {
                const careerUrl = safeExternalUrl(job.career_page_url);
                const jobUrl = safeExternalUrl(job.job_url);
                return (
                  <div
                    key={job.id}
                    className="flex w-full items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-zinc-50/90"
                  >
                    <button
                      type="button"
                      onClick={() => openJob(job)}
                      className="min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-sm text-foreground truncate">
                          {job.company}
                        </span>
                        {job.company_type && (
                          <span className="text-xs text-muted-foreground shrink-0">
                            · {job.company_type}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                        <span className="truncate">
                          {job.role || 'Set target role & links'}
                        </span>
                        {job.city && (
                          <span className="inline-flex items-center gap-1 shrink-0">
                            <MapPin className="h-3 w-3" />
                            {job.city}
                          </span>
                        )}
                      </div>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {careerUrl && (
                        <QuickLinkButton
                          href={careerUrl}
                          label="Open career page"
                          icon="career"
                        />
                      )}
                      {jobUrl && (
                        <QuickLinkButton
                          href={jobUrl}
                          label="Open application link"
                          icon="job"
                        />
                      )}
                      <Badge
                        variant={PRIORITY_BADGE_VARIANT[job.priority] || 'neutral'}
                      >
                        {job.priority || 'Medium'}
                      </Badge>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="p-8 text-center text-sm text-muted-foreground">
                No queued targets or pending follow-ups.
              </div>
            )}
          </div>
        </section>

        {/* Stage Distribution */}
        <section className="lg:col-span-5 rounded-lg border bg-card shadow-[0_1px_2px_rgba(0,0,0,0.03)] flex flex-col">
          <div className="flex items-center justify-between border-b px-5 py-3">
            <h2 className="text-sm font-semibold text-foreground">
              Stage Distribution
            </h2>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs text-primary"
              onClick={() => navigate('/kanban')}
            >
              Open board
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>

          <div className="p-5 space-y-3 flex-1">
            {stats.statusDistribution.map((item) => {
              const pct =
                stats.totalJobs > 0
                  ? Math.round((item.value / stats.totalJobs) * 100)
                  : 0;
              return (
                <button
                  key={item.name}
                  type="button"
                  onClick={() =>
                    navigate(
                      `/applications?status=${encodeURIComponent(item.name)}`
                    )
                  }
                  className="block w-full text-left space-y-1.5 rounded-md p-1 -m-1 transition-colors hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 font-medium text-foreground">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{
                          backgroundColor:
                            STATUS_HEX_COLORS[item.name] || '#71717a',
                        }}
                      />
                      {item.name}
                    </span>
                    <span className="text-muted-foreground tabular-nums">
                      {item.value}{' '}
                      <span className="text-[11px]">({pct}%)</span>
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-100">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${pct}%`,
                        backgroundColor:
                          STATUS_HEX_COLORS[item.name] || '#71717a',
                      }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Companies & Applied Roles Directory */}
      <section className="rounded-lg border bg-card shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="flex flex-col gap-3 border-b px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Companies & Applied Roles
            </h2>
            <p className="text-xs text-muted-foreground">
              Track multiple roles per company with direct career page and role application links.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative w-full sm:w-56">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                value={companyQuery}
                onChange={(e) => setCompanyQuery(e.target.value)}
                placeholder="Filter company or role..."
                className="h-8 pl-8 pr-7 text-xs"
              />
              {companyQuery && (
                <button
                  type="button"
                  onClick={() => setCompanyQuery('')}
                  className="absolute right-2 top-2 rounded p-0.5 text-muted-foreground hover:text-foreground"
                  aria-label="Clear company filter"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="h-8 px-2 text-xs text-primary shrink-0"
              onClick={() => navigate('/applications')}
            >
              Manage all
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>

        {filteredCompanyGroups.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">
            {companyQuery
              ? 'No companies or roles match that search.'
              : 'No companies tracked yet. Click "Add Application" to start.'}
          </div>
        ) : (
          <div className="p-4 space-y-3 bg-zinc-50/45">
            {(() => {
              const companyThemes = assignCompanyThemes(filteredCompanyGroups);
              return filteredCompanyGroups.map((group, groupIdx) => {
                const careerUrl = safeExternalUrl(group.career_page_url);
                const companyTheme = companyThemes[groupIdx];
                const initials = getCompanyInitials(group.company);
                const roleThemes = assignRoleThemes(group.roles);

                return (
                <div
                  key={group.key}
                  className={`rounded-lg border ${companyTheme.border} bg-card overflow-hidden`}
                >
                  <div
                    className={`flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b ${companyTheme.border} ${companyTheme.headerBg}`}
                  >
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <span
                        className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[10px] font-semibold ${companyTheme.avatarBg} ${companyTheme.avatarText}`}
                        aria-hidden="true"
                      >
                        {initials}
                      </span>
                      <span className="text-sm font-semibold text-foreground">
                        {group.company}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${companyTheme.avatarBg} ${companyTheme.avatarText}`}
                      >
                        {group.roles.length}{' '}
                        {group.roles.length === 1 ? 'role' : 'roles'}
                      </span>
                      {group.company_type && (
                        <span className="text-xs text-muted-foreground">
                          · {group.company_type}
                        </span>
                      )}
                      {group.city && (
                        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                          <MapPin className="h-3 w-3" />
                          {group.city}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {careerUrl ? (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 px-2.5 text-xs bg-background"
                          asChild
                        >
                          <a
                            href={careerUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <Building2 className="h-3 w-3" />
                            Career Page
                            <ExternalLink className="h-3 w-3 opacity-60" />
                          </a>
                        </Button>
                      ) : (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-xs text-foreground/75 hover:bg-background/80 hover:text-foreground"
                          onClick={() => openJob(group.roles[0])}
                        >
                          <Building2 className="h-3 w-3" />
                          Add career link
                        </Button>
                      )}
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 px-2.5 text-xs bg-background"
                        onClick={() => openAddRoleForCompany(group)}
                      >
                        <Plus className="h-3 w-3" />
                        Add Role
                      </Button>
                    </div>
                  </div>

                  {/* Role items under this company */}
                  <div className="p-3 flex flex-wrap gap-2 bg-card">
                    {group.roles.map((roleJob, roleIdx) => {
                      const status = roleJob.status || 'To Apply';
                      const jobUrl = safeExternalUrl(roleJob.job_url);
                      const roleTheme = roleThemes[roleIdx];
                      return (
                        <div
                          key={roleJob.id}
                          className={`inline-flex items-center rounded-md border transition-colors ${roleTheme.pill}`}
                        >
                          <button
                            type="button"
                            onClick={() => openJob(roleJob)}
                            className="inline-flex items-center gap-2 px-2.5 py-1.5 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-l-md"
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full shrink-0 ${roleTheme.dot}`}
                            />
                            <span className="font-semibold">
                              {roleJob.role || 'Role unspecified'}
                            </span>
                            {roleJob.job_id && (
                              <span className="font-mono text-[10px] opacity-75">
                                #{roleJob.job_id}
                              </span>
                            )}
                            <Badge
                              variant={STATUS_BADGE_VARIANT[status] || 'neutral'}
                              className="px-1.5 py-0 text-[10px]"
                            >
                              {status}
                            </Badge>
                          </button>
                          {jobUrl && (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <a
                                  href={jobUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  aria-label={`Open application link for ${
                                    roleJob.role || roleJob.company
                                  }`}
                                  className="inline-flex items-center justify-center border-l border-current/15 px-2 py-1.5 hover:bg-background/60 rounded-r-md"
                                >
                                  <ExternalLink className="h-3 w-3" />
                                </a>
                              </TooltipTrigger>
                              <TooltipContent>
                                Open application link
                              </TooltipContent>
                            </Tooltip>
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
        )}
      </section>

      {/* Bottom Split: Top Target Cities + Recent Updates */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="lg:col-span-7 rounded-lg border bg-card shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="flex items-center justify-between border-b px-5 py-3">
            <h2 className="text-sm font-semibold text-foreground">
              Target Cities
            </h2>
            <span className="text-xs text-muted-foreground">
              Multi-location companies counted per city
            </span>
          </div>
          <div className="p-5 space-y-3">
            {stats.jobsByCity.length === 0 ? (
              <div className="py-8 text-center text-sm text-muted-foreground">
                No city data recorded yet.
              </div>
            ) : (
              stats.jobsByCity.map((row) => {
                const widthPct = Math.round((row.count / maxCityCount) * 100);
                return (
                  <button
                    key={row.city}
                    type="button"
                    onClick={() =>
                      navigate(
                        `/applications?city=${encodeURIComponent(row.city)}`
                      )
                    }
                    className="block w-full text-left space-y-1 rounded-md p-1 -m-1 transition-colors hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-foreground">
                        {row.city}
                      </span>
                      <span className="text-muted-foreground tabular-nums">
                        {row.count}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-100">
                      <div
                        className="h-full rounded-full bg-primary transition-all duration-300"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>

        <section className="lg:col-span-5 rounded-lg border bg-card shadow-[0_1px_2px_rgba(0,0,0,0.03)] flex flex-col">
          <div className="flex items-center justify-between border-b px-5 py-3">
            <h2 className="text-sm font-semibold text-foreground">
              Recently Updated
            </h2>
            <span className="text-xs text-muted-foreground">
              Click to inspect
            </span>
          </div>

          <div className="divide-y flex-1">
            {recentJobs.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted-foreground">
                No applications added yet.
              </div>
            ) : (
              recentJobs.map((job) => {
                const status = job.status || 'To Apply';
                const careerUrl = safeExternalUrl(job.career_page_url);
                const jobUrl = safeExternalUrl(job.job_url);
                return (
                  <div
                    key={job.id}
                    className="flex w-full items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-zinc-50/90"
                  >
                    <button
                      type="button"
                      onClick={() => openJob(job)}
                      className="min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
                    >
                      <div className="text-sm font-medium text-foreground truncate">
                        {job.company}
                      </div>
                      <div className="mt-0.5 text-xs text-muted-foreground truncate">
                        {job.role || job.city || 'No role specified'}
                      </div>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {careerUrl && (
                        <QuickLinkButton
                          href={careerUrl}
                          label="Open career page"
                          icon="career"
                        />
                      )}
                      {jobUrl && (
                        <QuickLinkButton
                          href={jobUrl}
                          label="Open application link"
                          icon="job"
                        />
                      )}
                      <Badge
                        variant={STATUS_BADGE_VARIANT[status] || 'neutral'}
                      >
                        {status}
                      </Badge>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>

      <JobSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        jobToEdit={selectedJob}
        prefillCompany={prefillCompany}
        allJobs={jobs}
        onSuccess={loadDashboard}
      />
    </div>
  );
};

function QuickLinkButton({ href, label, icon }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon-sm" asChild aria-label={label}>
          <a href={href} target="_blank" rel="noopener noreferrer">
            {icon === 'career' ? (
              <Building2 className="h-3.5 w-3.5 text-muted-foreground" />
            ) : (
              <ExternalLink className="h-3.5 w-3.5 text-primary" />
            )}
          </a>
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

function RadarRow({ job, badge, subtitle, trailing, onOpen }) {
  const careerUrl = safeExternalUrl(job.career_page_url);
  const jobUrl = safeExternalUrl(job.job_url);

  return (
    <div className="flex w-full items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-zinc-50/90">
      <button
        type="button"
        onClick={onOpen}
        className="min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
      >
        <div className="flex items-center gap-2">
          <span className="font-medium text-sm text-foreground truncate">
            {job.company}
          </span>
          {badge}
        </div>
        <p className="mt-0.5 truncate text-xs text-muted-foreground">
          {subtitle}
        </p>
      </button>

      <div className="flex items-center gap-1.5 shrink-0">
        {careerUrl && (
          <QuickLinkButton
            href={careerUrl}
            label="Open career page"
            icon="career"
          />
        )}
        {jobUrl && (
          <QuickLinkButton
            href={jobUrl}
            label="Open application link"
            icon="job"
          />
        )}
        {trailing ? (
          <span className="text-xs text-muted-foreground tabular-nums pl-1">
            {trailing}
          </span>
        ) : (
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={onOpen}
            aria-label={`Inspect ${job.company}`}
          >
            <ArrowRight className="h-4 w-4 text-muted-foreground" />
          </Button>
        )}
      </div>
    </div>
  );
}

export default Dashboard;
