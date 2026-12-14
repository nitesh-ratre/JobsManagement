import React, { useRef, useState } from 'react';
import { Paperclip, X, FileText, Loader2 } from 'lucide-react';
import { Button } from './ui/button';
import { useToast } from './ui/toast';
import {
  MAX_ATTACHMENT_FILES,
  MAX_TOTAL_ATTACHMENT_BYTES,
  formatAttachmentSize,
  readFileAsAttachment,
} from '../api/email';

/**
 * Shared file attachment picker and removable pill strip for email composers.
 */
export function AttachmentPicker({
  attachments = [],
  onChange,
  disabled = false,
  compact = false,
}) {
  const { toast } = useToast();
  const fileInputRef = useRef(null);
  const [reading, setReading] = useState(false);

  const totalBytes = attachments.reduce((sum, item) => sum + (item.size || 0), 0);

  const handleFilesSelected = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    if (attachments.length + files.length > MAX_ATTACHMENT_FILES) {
      toast({
        title: 'Too many attachments',
        description: `You can attach up to ${MAX_ATTACHMENT_FILES} files per email.`,
        variant: 'destructive',
      });
      return;
    }

    const incomingBytes = files.reduce((sum, f) => sum + (f.size || 0), 0);
    if (totalBytes + incomingBytes > MAX_TOTAL_ATTACHMENT_BYTES) {
      toast({
        title: 'Attachments exceed 15 MB limit',
        description: 'Total attachment size must stay under 15 MB for Gmail SMTP delivery.',
        variant: 'destructive',
      });
      return;
    }

    try {
      setReading(true);
      const parsed = await Promise.all(files.map(readFileAsAttachment));
      onChange([...attachments, ...parsed]);
    } catch (err) {
      toast({
        title: 'Could not read attachment',
        description: err.message || 'One of the selected files could not be attached.',
        variant: 'destructive',
      });
    } finally {
      setReading(false);
    }
  };

  const removeAttachment = (id) => {
    onChange(attachments.filter((item) => item.id !== id));
  };

  return (
    <div className="space-y-2">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        onChange={handleFilesSelected}
        aria-label="Attach files to email"
        className="hidden"
      />

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled || reading}
          onClick={() => fileInputRef.current?.click()}
          className={`${
            compact ? 'h-8 text-xs' : 'h-8 text-xs'
          } border-slate-200 bg-white text-slate-700 hover:bg-slate-50`}
        >
          {reading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Paperclip className="h-3.5 w-3.5 text-slate-500" />
          )}
          {reading ? 'Attaching...' : 'Attach Files'}
        </Button>

        {attachments.length > 0 ? (
          <span className="text-[11px] text-slate-500 tabular-nums">
            {attachments.length} {attachments.length === 1 ? 'file' : 'files'} ·{' '}
            {formatAttachmentSize(totalBytes)} / 15 MB
          </span>
        ) : (
          <span className="text-[11px] text-slate-500">
            Any file type · up to 10 files (15 MB max)
          </span>
        )}
      </div>

      {attachments.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {attachments.map((file) => (
            <div
              key={file.id}
              className="inline-flex items-center gap-1.5 rounded-md border border-indigo-200/80 bg-indigo-50/70 px-2.5 py-1 text-xs text-slate-800 max-w-full"
            >
              <FileText className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
              <span className="truncate max-w-[180px] font-medium">
                {file.filename}
              </span>
              <span className="shrink-0 text-[11px] text-slate-500 tabular-nums">
                ({formatAttachmentSize(file.size)})
              </span>
              <button
                type="button"
                disabled={disabled}
                onClick={() => removeAttachment(file.id)}
                aria-label={`Remove attachment ${file.filename}`}
                className="ml-0.5 rounded p-0.5 text-slate-500 hover:bg-indigo-100 hover:text-slate-900"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default AttachmentPicker;
