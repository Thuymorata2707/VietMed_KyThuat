import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import type { ChangeEvent, ReactNode } from 'react';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';

export function SearchField({
  ariaLabel,
  className,
  inputClassName,
  onChange,
  onClear,
  placeholder,
  value,
}: {
  ariaLabel: string;
  className?: string;
  inputClassName?: string;
  onChange: (value: string) => void;
  onClear?: () => void;
  placeholder: string;
  value: string;
}) {
  return (
    <label className={`data-search-field ${className || ''}`}>
      <Search aria-hidden="true" className="shrink-0" size={17} />
      <Input
        aria-label={ariaLabel}
        className={`data-search-input ${inputClassName || ''}`}
        onChange={(event: ChangeEvent<HTMLInputElement>) => onChange(event.target.value)}
        placeholder={placeholder}
        type="text"
        value={value}
      />
      {value && onClear ? (
        <button aria-label="Xóa nội dung tìm kiếm" className="data-search-clear" onClick={onClear} type="button">
          <X aria-hidden="true" size={15} />
        </button>
      ) : null}
    </label>
  );
}

export function PaginationBar({
  count,
  extraControls,
  itemLabel = 'bản ghi',
  loading = false,
  onPageChange,
  onPageSizeChange,
  page,
  pageSize,
  pageSizeOptions,
  summary,
  totalPages,
}: {
  count: number;
  extraControls?: ReactNode;
  itemLabel?: string;
  loading?: boolean;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (pageSize: number) => void;
  page: number;
  pageSize: number;
  pageSizeOptions?: number[];
  summary?: string;
  totalPages: number;
}) {
  const safeTotalPages = Math.max(1, totalPages);
  const safePage = Math.min(Math.max(1, page), safeTotalPages);
  const first = count ? (safePage - 1) * pageSize + 1 : 0;
  const last = Math.min(count, safePage * pageSize);

  return (
    <nav aria-label="Phân trang" className="data-pagination">
      <span aria-live="polite" className="data-pagination-summary">
        {summary || `Hiển thị ${first}–${last} / ${count} ${itemLabel}`}
      </span>
      <div className="data-pagination-actions">
        {extraControls}
        {onPageSizeChange && pageSizeOptions?.length ? (
          <label className="data-pagination-size">
            <span>Số dòng</span>
            <NativeSelect onChange={(event) => onPageSizeChange(Number(event.target.value))} value={pageSize}>
              {pageSizeOptions.map((size) => <option key={size} value={size}>{size}</option>)}
            </NativeSelect>
          </label>
        ) : null}
        <button aria-label="Trang trước" className="data-pagination-button" disabled={loading || safePage <= 1} onClick={() => onPageChange(safePage - 1)} type="button">
          <ChevronLeft aria-hidden="true" size={16} /> <span>Trước</span>
        </button>
        <span className="data-pagination-current">{safePage} / {safeTotalPages}</span>
        <button aria-label="Trang sau" className="data-pagination-button" disabled={loading || safePage >= safeTotalPages} onClick={() => onPageChange(safePage + 1)} type="button">
          <span>Sau</span> <ChevronRight aria-hidden="true" size={16} />
        </button>
      </div>
    </nav>
  );
}
