import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, X, Mail } from 'lucide-react';
import { Input } from './ui/input';
import { Skeleton } from './ui/skeleton';
import { useToast } from './ui/toast';
import { OutreachSplitComposer } from './OutreachSplitComposer';
import {
  getJobs,
  getCompanyInitials,
  assignCompanyThemes,
  assignRoleThemes,
} from '../api/jobs';
import { getEmailHistory } from '../api/email';

/**
 * Full-page Outreach workspace pairing the Companies & Roles directory
 * on the left with the Elevated Split Studio composer + AI copilot on the right.
 */
export function OutreachWorkspace({ refreshKey = 0, onRefresh }) {
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [jobs, setJobs] = useState([]);
  const [allHistory, setAllHistory] = useState([]);
  const [loadingJobs, setLoadingJobs] = useState(true);
  const [roleSearch, setRoleSearch] = useState('');
  const [selectedJobId, setSelectedJobId] = useState('');
  const didInitSelectionRef = useRef(false);

  const loadWorkspaceData = useCallback(async () => {
    try {
      const [jobRows, hist] = await Promise.all([
        getJobs(),
        getEmailHistory(null).catch(() => []),
      ]);
      setJobs(Array.isArray(jobRows) ? jobRows : []);
      setAllHistory(Array.isArray(hist) ? hist : []);
    } catch {
      toast({
        title: 'Could not load outreach workspace',
        description: 'Verify the backend server is running and try again.',
        variant: 'destructive',
      });
    } finally {
      setLoadingJobs(false);
    }
  }, [toast]);

  useEffect(() => {
    loadWorkspaceData();
  }, [loadWorkspaceData, refreshKey]);

  const activeJob = useMemo(() => {
    if (!selectedJobId || selectedJobId === '__none__') return null;
    return jobs.find((j) => String(j.id) === String(selectedJobId)) || null;
  }, [jobs, selectedJobId]);

  const selectRole = useCallback(
    (jobObj) => {
      if (!jobObj) {
        setSelectedJobId('__none__');
        setSearchParams({}, { replace: true });
        return;
      }
      const nextId = String(jobObj.id);
      setSelectedJobId(nextId);
      setSearchParams({ jobId: nextId }, { replace: true });
    },
    [setSearchParams]
  );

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

  const sentCountByJob = useMemo(() => {
    const counts = {};
    allHistory.forEach((item) => {
      if (item.job_ref_id) {
        counts[item.job_ref_id] = (counts[item.job_ref_id] || 0) + 1;
      }
    });
    return counts;
  }, [allHistory]);

  return (
    <div className="flex flex-col lg:flex-row gap-4 items-start">
      {/* LEFT RAIL: Companies & Their Roles List */}
      <aside className="w-full lg:w-[248px] xl:w-[260px] shrink-0 rounded-2xl border border-slate-200/90 bg-white shadow-sm overflow-hidden">
        <div className="p-3 border-b border-slate-100">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <Input
              value={roleSearch}
              onChange={(e) => setRoleSearch(e.target.value)}
              placeholder="Search companies or roles..."
              aria-label="Search companies or roles"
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

        <div className="max-h-[300px] lg:max-h-[calc(100vh-170px)] overflow-y-auto p-2.5 space-y-3">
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
                <div className="flex items-center justify-between gap-2 px-1.5 py-1">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded text-[10px] font-bold ${group.theme.avatarBg} ${group.theme.avatarText}`}
                    >
                      {getCompanyInitials(group.company)}
                    </span>
                    <span className="text-xs font-semibold text-slate-800 truncate">
                      {group.company}
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-400 tabular-nums shrink-0">
                    {group.roles.length}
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

      {/* RIGHT STUDIO: Elevated Split Studio Composer */}
      <div className="flex-1 w-full min-w-0">
        <OutreachSplitComposer
          job={activeJob}
          allJobs={jobs}
          mode="workspace"
          activeKey={selectedJobId || '__none__'}
          onSent={(res) => {
            if (res?.sentEmail) {
              setAllHistory((prev) => [res.sentEmail, ...prev]);
            }
            onRefresh?.();
          }}
          TitleComponent="h1"
        />
      </div>
    </div>
  );
}

export default OutreachWorkspace;
