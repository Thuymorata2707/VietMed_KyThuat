import { TaskKindDetails } from '@/pages/EngineerTasksPage/components/TaskKindDetails';
import type { EngineerTask, RepairTask, MaintenanceTask, InstallationTask } from '@/pages/EngineerTasksPage/types';
import { TicketDialog, TicketField } from '@/components/TicketDialog';
import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { apiFetch } from '@/api';
import { Button } from './ui/button';
import { displayLabel } from '@/utils/displayLabels';
import { isDeleteRequest, deleteRequestReason } from '@/utils/workDeleteRequests';
import { formatDate } from '@/pages/EngineerTasksPage/utils';

type BoardItem = {
  id: string;
  code: string;
  title: string;
  kind: EngineerTask['kind'];
  status: string;
  reviewStatus?: string | null;
  reviewNote?: string | null;
  urgency?: string | null;
  productIndustry?: string | null;
  warrantyEndDate?: string | null;
  customer?: { name?: string | null; hospitalName?: string | null; province?: string | null } | null;
  machine?: { machineCode?: string | null; customer?: { name?: string | null; province?: string | null } | null } | null;
};

export function TicketPreviewModal({ item, onClose, action }: { item: BoardItem; action?: ReactNode; onClose: () => void }) {
  const detail = useQuery({
    queryKey: ['service-tickets', 'detail', item.kind, item.id],
    queryFn: async ({ signal }): Promise<EngineerTask> => {
      if (item.kind === 'installation') {
        return { ...await apiFetch<InstallationTask>(`/installations/${item.id}`, { signal }), kind: 'installation' };
      }
      if (item.kind === 'maintenance') {
        return { ...await apiFetch<MaintenanceTask>(`/maintenance/${item.id}`, { signal }), kind: 'maintenance' };
      }
      return { ...await apiFetch<RepairTask>(`/repairs/${item.id}`, { signal }), kind: 'repair' };
    },
    retry: false,
    gcTime: 0,
  });
  const task = detail.data;
  const status = task?.status ?? item.status;
  const review = task ? task.reviewStatus : item.reviewStatus;
  const customer = task?.customer?.name || item.customer?.name || item.customer?.hospitalName;
  const title = task && task.kind !== 'installation' ? task.title : item.title;
  const reviewData = task || item;
  const deletion = isDeleteRequest(reviewData);
  const priority = task?.kind === 'repair' ? task.priority : item.urgency;
  return (
    <TicketDialog kind={kindLabel(item.kind)} title={item.code} onClose={onClose}
      status={<>
        <Badge tone={statusTone(status)}>{displayLabel(status)}</Badge>
        {deletion ? <Badge tone="danger">Chờ duyệt yêu cầu xóa</Badge> : review && review !== 'NOT_REQUIRED' && <Badge tone={reviewTone(review)}>{reviewLabel(review)}</Badge>}
        {priority === 'URGENT' && <Badge tone="danger">Khẩn cấp</Badge>}
        {priority === 'HIGH' && <Badge tone="warn">Ưu tiên cao</Badge>}
      </>}
      action={action}>
      <div className="grid min-w-0 gap-5">
        <section className="grid gap-3">
          {title && title !== item.code && <h3>{title}</h3>}
          <div className="grid gap-x-6 gap-y-2 md:grid-cols-2">
            <TicketField label="Khách hàng" value={customer || item.machine?.customer?.name || 'Chưa có khách hàng'} />
            <TicketField label="Mã máy" value={task?.machine?.machineCode || item.machine?.machineCode} />
            <TicketField label="Ngành hàng" value={item.productIndustry} />
            {item.customer?.province !== (task?.kind === 'installation' ? task.receiverInstallAddress : task?.address) &&
              <TicketField label="Tỉnh, thành" value={item.customer?.province || item.machine?.customer?.province} />}
            {item.kind !== 'installation' && item.warrantyEndDate && <TicketField label="Hết bảo hành" value={formatDate(item.warrantyEndDate)} />}
          </div>
          <TicketField label={deletion ? 'Lý do yêu cầu xóa' : 'Ý kiến duyệt'} value={deleteRequestReason(reviewData)} />
        </section>
        {detail.isLoading && <div role="status" className="flex items-center gap-2 py-4 text-sm"><Loader2 className="spin-icon" size={16} />Đang tải chi tiết phiếu…</div>}
        {detail.isError && <div role="alert" className="flex flex-wrap items-center gap-3 text-sm">
          Không tải được chi tiết phiếu.
          <Button type="button" variant="outline" onClick={() => void detail.refetch()}>Thử lại</Button>
        </div>}
        {task && <TaskKindDetails task={task} />}
      </div>
    </TicketDialog>
  );
}

function kindLabel(kind: BoardItem['kind']) {
  if (kind === 'maintenance') return 'Bảo trì';
  if (kind === 'installation') return 'Lắp đặt';
  return 'Sửa chữa';
}

export function Badge({ children, tone, className = '' }: { children: ReactNode; tone: 'good' | 'warn' | 'danger' | 'neutral'; className?: string }) {
  const classes = {
    good: 'border-[#b9e8ca] bg-[#eefaf3] text-[#177245]',
    warn: 'border-[#efd8a8] bg-[#fff8ed] text-[#9b5a17]',
    danger: 'border-[#fecdd3] bg-[#fff1f3] text-[#b5121b]',
    neutral: 'border-[#e5e5e5] bg-[#f4f7fb] text-[#333333]',
  };
  return <span className={`inline-flex min-h-7 items-center rounded-full border px-2.5 py-1 text-xs font-semibold ${classes[tone]} ${className}`}>{children}</span>;
}

export function statusTone(status: string): 'good' | 'warn' | 'danger' | 'neutral' {
  if (['COMPLETED', 'INSTALLED', 'RETURNED'].includes(status)) return 'good';
  if (['CANCELLED', 'WAITING_PARTS', 'OVERDUE'].includes(status)) return 'danger';
  if (['PENDING', 'ASSIGNED', 'SCHEDULED', 'IN_PROGRESS', 'RECEIVED', 'HANDED_OVER', 'PLANNED'].includes(status)) return 'warn';
  return 'neutral';
}

export function reviewTone(status: string): 'good' | 'warn' | 'danger' | 'neutral' {
  if (status === 'APPROVED') return 'good';
  if (status === 'NEEDS_REVISION') return 'danger';
  if (status === 'PENDING') return 'warn';
  return 'neutral';
}

export function reviewLabel(status: string) {
  if (status === 'PENDING') return 'Chờ phê duyệt';
  if (status === 'APPROVED') return 'Đã phê duyệt';
  if (status === 'NEEDS_REVISION') return 'Cần bổ sung';
  return displayLabel(status);
}
