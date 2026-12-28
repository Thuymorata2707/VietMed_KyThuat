import { useId, useLayoutEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { Button } from './ui/button';

export function TicketDialog({ title, kind, status, children, action, onClose }: {
  title: string;
  kind: string;
  status: ReactNode;
  children: ReactNode;
  action?: ReactNode;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const heading = useId();
  useLayoutEffect(() => {
    const dialog = ref.current!;
    const overflow = document.body.style.overflow;
    dialog.showModal();
    document.body.style.overflow = 'hidden';
    return () => {
      dialog.close();
      document.body.style.overflow = overflow;
    };
  }, []);

  return (
    <dialog ref={ref} aria-labelledby={heading}
      className="m-auto w-[min(960px,calc(100%-24px))] max-w-none overflow-hidden rounded-xl border border-border bg-card p-0 text-foreground shadow-xl backdrop:bg-black/40"
      onCancel={event => { event.preventDefault(); onClose(); }}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="flex max-h-[min(92dvh,1000px)] min-w-0 flex-col [overflow-wrap:anywhere]">
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-border px-4 py-3 sm:px-6 sm:py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-sm font-medium text-muted-foreground">{kind}{status}</div>
            <h2 id={heading} className="mt-1 max-h-[15dvh] overflow-y-auto text-lg font-semibold leading-snug">{title}</h2>
          </div>
          <Button aria-label="Đóng chi tiết" className="size-9 shrink-0 p-0" variant="outline" onClick={onClose} type="button"><X size={18} /></Button>
        </header>
        <div className="ticket-detail-body min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6">{children}</div>
        {action && <footer className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-border px-4 py-3 sm:px-6">
          <Button variant="outline" onClick={onClose} type="button">Đóng</Button>
          {action}
        </footer>}
      </div>
    </dialog>
  );
}

export function TicketField({ label, value, wide = false }: { label: string; value?: string | null; wide?: boolean }) {
  if (!value?.trim() || ['-', '—'].includes(value.trim())) return null;
  return (
    <dl className={`grid min-w-0 content-start gap-1 border-b border-border pb-2 text-sm leading-5 md:grid-cols-[148px_minmax(0,1fr)] md:gap-3 ${wide ? 'md:col-span-2' : ''}`}>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="whitespace-pre-wrap font-medium">{value}</dd>
    </dl>
  );
}
