import { Database } from 'lucide-react';

interface MigrationNoticeProps {
  message?: string;
}

export function MigrationNotice({ message }: MigrationNoticeProps) {
  return (
    <div className="rounded-3xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/90 dark:bg-amber-950/30 p-5 flex items-start gap-3.5 text-sm">
      <Database className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
      <div className="space-y-1 text-amber-900 dark:text-amber-200">
        <p className="font-semibold">This feature is temporarily unavailable</p>
        <p className="text-amber-800/90 dark:text-amber-200/80 leading-relaxed">
          {message ||
            'Online saving, voting, scores, and daily challenges are still being turned on. Check back soon!'}
        </p>
      </div>
    </div>
  );
}
