import React from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from './ui/dialog';
import { OutreachSplitComposer } from './OutreachSplitComposer';

export function EmailComposeModal({
  open,
  onOpenChange,
  job = null,
  allJobs = null,
  onSent,
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[1060px] max-h-[92vh] flex flex-col p-0 overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-2xl">
        {open && (
          <OutreachSplitComposer
            job={job}
            allJobs={allJobs}
            mode="modal"
            activeKey={open ? `${job?.id || '__none__'}` : ''}
            onSent={() => onSent?.()}
            onClose={() => onOpenChange(false)}
            TitleComponent={DialogTitle}
            DescriptionNode={
              <DialogDescription className="sr-only">
                Draft outreach emails iteratively with Gemini AI using selected key requirements and send directly via Gmail SMTP.
              </DialogDescription>
            }
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

export default EmailComposeModal;
