import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Copy,
  Check,
  RotateCcw,
  Paperclip,
} from 'lucide-react';
import { formatDisplayDate } from '../api/jobs';
import {
  formatRelativeEmailDate,
  formatAttachmentSize,
} from '../api/email';
import { useToast } from './ui/toast';

/**
 * Collapsible timeline list of previously sent Gmail outreach emails with body preview and reuse.
 */
export function SentHistoryList({
  items = [],
  loading = false,
  onReuseItem,
  showCompanyMeta = false,
  emptyText = 'No sent emails recorded yet.',
  maxHeightClass = 'max-h-60',
}) {
  const { toast } = useToast();
  const [expandedId, setExpandedId] = useState(null);
  const [copiedId, setCopiedId] = useState(null);

  const handleCopy = async (e, item) => {
    e.stopPropagation();
    const text = `Subject: ${item.subject}\n\n${item.body}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(item.id);
      setTimeout(() => setCopiedId((prev) => (prev === item.id ? null : prev)), 1600);
    } catch {
      toast({
        title: 'Copy failed',
        description: 'Could not copy email to clipboard.',
        variant: 'destructive',
      });
    }
  };

  if (loading) {
    return (
      <p className="py-3 text-xs text-slate-500">Loading sent history...</p>
    );
  }

  if (!items || items.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50/60 px-3 py-3 text-xs text-slate-500">
        {emptyText}
      </p>
    );
  }

  return (
    <div className={`${maxHeightClass} overflow-y-auto space-y-2 pr-0.5`}>
      {items.map((item) => {
        const isExpanded = expandedId === item.id;
        return (
          <div
            key={item.id}
            className="rounded-lg border border-slate-200 bg-slate-50/60 transition-colors hover:border-slate-300"
          >
            <button
              type="button"
              onClick={() =>
                setExpandedId((prev) => (prev === item.id ? null : item.id))
              }
              aria-expanded={isExpanded}
              className="flex w-full items-start gap-2.5 px-3 py-2 text-left"
            >
              <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-indigo-500/70" />
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-900 truncate">
                    {item.subject}
                  </span>
                  {isExpanded ? (
                    <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                  <span className="tabular-nums">
                    {formatRelativeEmailDate(item.sent_at)}
                  </span>
                  <span>·</span>
                  <span className="truncate max-w-[160px]">
                    {item.recipient_email}
                  </span>
                </div>
                {showCompanyMeta && (item.company || item.role_title) && (
                  <div className="text-[11px] font-medium text-indigo-700 truncate">
                    {[item.company, item.role_title].filter(Boolean).join(' · ')}
                  </div>
                )}
              </div>
            </button>

            {isExpanded && (
              <div className="border-t border-slate-200/80 px-3 py-2.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-slate-600">
                  <span className="truncate">To: {item.recipient_email}</span>
                  <span className="tabular-nums text-slate-500">
                    {formatDisplayDate(item.sent_at)}
                  </span>
                </div>
                <div className="max-h-36 overflow-y-auto rounded-md border border-slate-200 bg-white p-2.5 text-xs leading-relaxed text-slate-700 whitespace-pre-wrap">
                  {item.body}
                </div>
                {Array.isArray(item.attachments) && item.attachments.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {item.attachments.map((att, aIdx) => (
                      <span
                        key={`${aIdx}-${att.filename}`}
                        className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-slate-700"
                      >
                        <Paperclip className="h-3 w-3 text-slate-400" />
                        <span className="truncate max-w-[140px]">{att.filename}</span>
                        {att.size ? (
                          <span className="text-slate-400 tabular-nums">
                            ({formatAttachmentSize(att.size)})
                          </span>
                        ) : null}
                      </span>
                    ))}
                  </div>
                )}
                <div className="flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={(e) => handleCopy(e, item)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                  >
                    {copiedId === item.id ? (
                      <Check className="h-3 w-3 text-emerald-600" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    {copiedId === item.id ? 'Copied' : 'Copy'}
                  </button>
                  {onReuseItem && (
                    <button
                      type="button"
                      onClick={() => onReuseItem(item)}
                      className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2 py-1 text-[11px] font-medium text-indigo-700 hover:bg-indigo-100/80"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Load into Editor
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export default SentHistoryList;
