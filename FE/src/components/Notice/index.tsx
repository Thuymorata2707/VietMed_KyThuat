import { AlertTriangle } from 'lucide-react';

export function Notice({ message }: { message: string }) {
  return (
    <div role="alert" className="flex min-h-11 items-center gap-2.5 rounded-md border border-[var(--color-warning-border)] bg-[var(--color-warning-bg)] px-4 py-2 text-sm text-[var(--color-warning)]">
      <AlertTriangle aria-hidden="true" className="shrink-0" size={18} />
      <span className="min-w-0 [overflow-wrap:anywhere]">{message}</span>
    </div>
  );
}
