export type WarrantyStatus = {
  label: string;
  className: string;
};

export function getWarrantyStatus(value?: string | null): WarrantyStatus {
  if (!value) {
    return { label: 'Chưa có hạn bảo hành', className: 'text-[#667085]' };
  }

  const match = value.slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const expiry = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date(value);
  if (Number.isNaN(expiry.getTime())) {
    return { label: 'Chưa xác định hạn bảo hành', className: 'text-[#667085]' };
  }

  expiry.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.ceil((expiry.getTime() - today.getTime()) / 86_400_000);

  if (days < 0) {
    return { label: `Hết hạn ${Math.abs(days)} ngày`, className: 'text-[#b42318]' };
  }
  if (days === 0) {
    return { label: 'Hết hạn hôm nay', className: 'text-[#b54708]' };
  }
  if (days <= 30) {
    return { label: `Còn ${days} ngày`, className: 'text-[#b54708]' };
  }
  return { label: `Còn ${days} ngày`, className: 'text-[#18794e]' };
}
