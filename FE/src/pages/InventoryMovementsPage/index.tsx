import { fetchOptions } from '../../lib/compatibleLists';
import { useLatestRequest } from '../../lib/useLatestRequest';
import { DataTable } from '@/components/DataTable';
import { PaginationBar } from '@/components/DataListControls';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { Boxes, ClipboardCheck, Grid2X2, History, List, Loader2, PackageCheck, RotateCcw, Search, ShoppingCart, Split, Wrench, X } from 'lucide-react';
import { FormEvent, Fragment, ReactNode, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { apiFetch } from '../../api';
import { Notice } from '../../components/Notice';
import { PageFrame } from '../../components/PageFrame';
import { EquipmentAreaNav } from '../../components/EquipmentAreaNav';
import { RoleName } from '../../auth/roles';
import { displayLabel } from '../../utils/displayLabels';
import { formatValue } from '../../utils/format';
import { getWarrantyStatus } from '../../utils/warrantyStatus';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { Input } from '../../components/ui/input';

type InventoryTab = 'stock' | 'installed' | 'history';
type InventoryStatus = 'IN_STOCK' | 'ACCESSORY_SPLIT' | 'INSTALLED' | 'RESERVED' | 'RETURNED' | 'SOLD';
type MovementType = 'IMPORT' | 'SPLIT_ACCESSORY' | 'RESERVE' | 'INSTALL' | 'RETURN' | 'SELL' | 'ADJUST_STATUS';
type StatusFilter = 'ALL' | InventoryStatus;

type Customer = {
  id: string;
  customerCode?: string | null;
  name: string;
  phone?: string | null;
  province?: string | null;
};

type Machine = {
  id: string;
  machineCode?: string | null;
  serialNumber?: string | null;
  modelName?: string | null;
  name?: string | null;
  inventoryStatus: InventoryStatus;
  status?: string | null;
  installDate?: string | null;
  warrantyEndDate?: string | null;
  customer?: Customer | null;
  primaryEngineer?: { fullName?: string | null; email?: string | null } | null;
  machineModel?: { code?: string | null; name?: string | null } | null;
  accessories?: unknown[];
};

type MachineInstallDateGroup = { key: string; date: string; machines: Machine[] };

type InventoryMovement = {
  id: string;
  code?: string | null;
  type: MovementType;
  fromStatus?: InventoryStatus | null;
  toStatus: InventoryStatus;
  occurredAt: string;
  note?: string | null;
  machine?: Machine | null;
  customer?: Customer | null;
  createdBy?: { fullName?: string | null; email?: string | null } | null;
};

type MovementAction = {
  label: string;
  type: MovementType;
  toStatus: InventoryStatus;
  note: string;
  requiresCustomer?: boolean;
};

type PaginatedData<T> = {
  data: T[];
  meta: { page: number; limit: number; total: number; totalPages: number };
};

type InventorySummary = {
  total: number;
  byInventoryStatus: Partial<Record<InventoryStatus, number>>;
  returnedRepairing: number;
};

const stockStatuses: InventoryStatus[] = ['IN_STOCK', 'RESERVED', 'RETURNED', 'ACCESSORY_SPLIT'];

export function InventoryMovementsPage({ currentRole }: { currentRole: RoleName }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [tab, setTab] = useState<InventoryTab>(() => normalizeInventoryTab(searchParams.get('tab')));
  const [query, setQuery] = useState(searchParams.get('q') || '');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(() => normalizeStatusFilter(searchParams.get('status')));
  const [machines, setMachines] = useState<Machine[]>([]);
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [machineTotal, setMachineTotal] = useState(0);
  const [movementTotal, setMovementTotal] = useState(0);
  const [machineTotalPages, setMachineTotalPages] = useState(1);
  const [movementTotalPages, setMovementTotalPages] = useState(1);
  const [machinePage, setMachinePage] = useState(1);
  const [machinePageSize, setMachinePageSize] = useState(10);
  const [movementPage, setMovementPage] = useState(1);
  const [machineSummary, setMachineSummary] = useState({
    byInventoryStatus: {} as Partial<Record<InventoryStatus, number>>,
    returnedRepairing: 0,
    total: 0,
  });
  const [inventoryMetaLoaded, setInventoryMetaLoaded] = useState(false);
  const [splitAccessoryMachineIds, setSplitAccessoryMachineIds] = useState<Set<string>>(() => new Set());
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [customersLoaded, setCustomersLoaded] = useState(false);
  const [debouncedQuery, setDebouncedQuery] = useState(query.trim());
  const listRequest = useLatestRequest();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [activeMove, setActiveMove] = useState<{ action: MovementAction; machine: Machine } | null>(null);
  const [selectedMachine, setSelectedMachine] = useState<Machine | null>(null);
  const [movementCustomerId, setMovementCustomerId] = useState('');
  const [movementNote, setMovementNote] = useState('');

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    void loadData();
  }, [tab, debouncedQuery, statusFilter, machinePage, machinePageSize, movementPage]);

  useEffect(() => {
    if (!selectedMachine) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setSelectedMachine(null);
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedMachine]);

  const filteredMachines = machines;
  const filteredMovements = movements;
  const stats = {
    available: machineSummary.byInventoryStatus.IN_STOCK ?? 0,
    installed: machineSummary.byInventoryStatus.INSTALLED ?? 0,
    accessorySplit: machineSummary.byInventoryStatus.ACCESSORY_SPLIT ?? 0,
    history: movementTotal,
    reserved: machineSummary.byInventoryStatus.RESERVED ?? 0,
    returned: machineSummary.byInventoryStatus.RETURNED ?? 0,
    returnedRepairing: machineSummary.returnedRepairing,
  };
  const inventorySearch = buildInventorySearch(tab, query);
  const returnToInventory = encodeURIComponent(`/inventory-movements${inventorySearch}`);
  async function loadData(refreshInventoryMeta = false) {
    const signal = listRequest.start();
    setLoading(true);
    setError('');

    try {
      const machineParams = new URLSearchParams({ page: String(machinePage), limit: String(machinePageSize) });
      const movementParams = new URLSearchParams({ page: String(movementPage), limit: '10' });
      if (debouncedQuery) {
        machineParams.set('search', debouncedQuery);
        movementParams.set('search', debouncedQuery);
      }
      if (tab === 'installed') {
        machineParams.set('inventoryStatus', 'INSTALLED');
      } else if (tab === 'stock') {
        if (statusFilter !== 'ALL') machineParams.set('inventoryStatus', statusFilter);
        else machineParams.set('inventoryStatuses', stockStatuses.join(','));
      }
      const [machinesResult, movementsResult, inventoryMeta] = await Promise.all([
        tab === 'history' ? Promise.resolve(null) : apiFetch<PaginatedData<Machine>>(`/machines?${machineParams}`, { signal }),
        tab === 'history' ? apiFetch<PaginatedData<InventoryMovement>>(`/inventory-movements?${movementParams}`, { signal }) : Promise.resolve(null),
        inventoryMetaLoaded && !refreshInventoryMeta
          ? Promise.resolve(null)
          : Promise.all([
              apiFetch<InventorySummary>('/machines/inventory-summary', { signal }),
              apiFetch<string[]>('/inventory-movements/split-accessory-machine-ids', { signal }),
            ]),
      ]);

      if (signal.aborted) return;
      if (machinesResult) {
        setMachines(machinesResult.data);
        setMachineTotal(machinesResult.meta.total);
        setMachineTotalPages(Math.max(1, machinesResult.meta.totalPages));
      }
      if (movementsResult) {
        setMovements(movementsResult.data);
        setMovementTotal(movementsResult.meta.total);
        setMovementTotalPages(Math.max(1, movementsResult.meta.totalPages));
      }
      if (inventoryMeta) {
        const [summary, splitIds] = inventoryMeta;
        setMachineSummary(summary);
        setSplitAccessoryMachineIds(new Set(splitIds));
        setInventoryMetaLoaded(true);
      }
    } catch (err) {
      if (!signal.aborted) setError(err instanceof Error ? err.message : 'Không tải được dữ liệu kho máy.');
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }

  function openMovement(machine: Machine, action: MovementAction) {
    if (action.requiresCustomer && !customersLoaded) {
      void fetchOptions<Customer>('/customers').then((rows) => {
        setCustomers(rows);
        setCustomersLoaded(true);
      }).catch((err) => {
        setError(err instanceof Error ? err.message : 'Không tải được danh sách khách hàng.');
      });
    }
    setActiveMove({ action, machine });
    setMovementCustomerId(machine.customer?.id ?? '');
    setMovementNote(action.note);
    setError('');
    setSuccess('');
  }

  function updateInventoryState(nextTab: InventoryTab, nextQuery: string, nextStatus: StatusFilter = statusFilter) {
    setTab(nextTab);
    setQuery(nextQuery);
    const normalizedStatus = nextTab === 'history' || nextTab === 'installed' ? 'ALL' : nextStatus;
    setStatusFilter(normalizedStatus);
    setMachinePage(1);
    setMovementPage(1);

    const nextParams = new URLSearchParams();
    if (nextTab !== 'stock') nextParams.set('tab', nextTab);
    if (nextQuery.trim()) nextParams.set('q', nextQuery.trim());
    if (normalizedStatus !== 'ALL') nextParams.set('status', normalizedStatus);
    setSearchParams(nextParams, { replace: true });
  }

  async function submitMovement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeMove) return;

    setSaving(true);
    setError('');
    setSuccess('');

    try {
      await apiFetch('/inventory-movements', {
        method: 'POST',
        body: JSON.stringify({
          machineId: activeMove.machine.id,
          type: activeMove.action.type,
          toStatus: activeMove.action.toStatus,
          customerId: movementCustomerId || undefined,
          note: movementNote.trim() || undefined,
        }),
      });

      setSuccess('Đã ghi nhận phiếu kho và cập nhật trạng thái máy.');
      setActiveMove(null);
      setInventoryMetaLoaded(false);
      await loadData(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tạo được phiếu kho.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <PageFrame>
      <EquipmentAreaNav active="inventory" />
      {error ? <Notice message={error} /> : null}
      {success ? <div className="success-notice">{success}</div> : null}

      <section className="grid gap-4 font-sans">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold tracking-[-0.03em] text-[#30383c]">Kho máy</h1>
            <span className="rounded-full bg-[#f2f0ed] px-3 py-1 text-sm font-semibold text-[#68645f]">
              {loading ? 'Đang tải…' : `${tab === 'history' ? movementTotal : machineTotal} ${tab === 'history' ? 'phiếu' : 'máy'}`}
            </span>
          </div>
          <Button variant="outline" disabled={loading} onClick={() => { setInventoryMetaLoaded(false); void loadData(true); }} type="button">
            {loading ? <Loader2 className="spin-icon" size={17} /> : <History size={17} />}
            {loading ? 'Đang tải' : 'Làm mới'}
          </Button>
        </div>

        <div className="grid gap-3 rounded-xl border border-[#e4e1dc] bg-white p-3 shadow-sm sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <nav aria-label="Khu vực kho máy" className="flex flex-wrap items-center gap-1">
              <TabButton active={tab === 'stock'} icon={<Boxes size={16} />} label="Tồn kho" onClick={() => updateInventoryState('stock', query, 'ALL')} />
              <TabButton active={tab === 'installed'} icon={<PackageCheck size={16} />} label="Đã lắp" onClick={() => updateInventoryState('installed', query, 'ALL')} />
              <TabButton active={tab === 'history'} icon={<History size={16} />} label="Lịch sử" onClick={() => updateInventoryState('history', query, 'ALL')} />
            </nav>
          </div>
          {tab === 'stock' ? (
            <StockFilterRail
              activeStatus={statusFilter}
              loading={loading}
              stats={stats}
              onChange={(nextStatus) => updateInventoryState('stock', query, nextStatus)}
            />
          ) : null}
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-[#e4e1dc] bg-white shadow-sm">
        <InventoryResultToolbar
          count={tab === 'history' ? movementTotal : machineTotal}
          loading={loading}
          query={query}
          searchPlaceholder={tab === 'history' ? 'Tìm phiếu, máy, khách hàng' : 'Tìm mã máy, serial, model'}
          subtitle={tab === 'history' ? 'Lịch sử kho' : tab === 'installed' ? 'Máy đã lắp' : 'Danh sách kho'}
          title={tab === 'history' ? 'Lịch sử điều chuyển' : tab === 'installed' ? 'Máy đang ở khách hàng' : statusFilter === 'ALL' ? 'Tất cả máy trong kho' : displayLabel(statusFilter)}
          onQueryChange={(nextQuery) => updateInventoryState(tab, nextQuery, statusFilter)}
        />

        {tab === 'history' ? (
          <HistoryTable
            loading={loading}
            movements={filteredMovements}
            page={movementPage}
            pageSize={10}
            total={movementTotal}
            totalPages={movementTotalPages}
            onPageChange={setMovementPage}
          />
        ) : (
          <MachineTable
            loading={loading}
            machines={filteredMachines}
            mode={tab}
            page={machinePage}
            pageSize={machinePageSize}
            total={machineTotal}
            totalPages={machineTotalPages}
            onPageChange={setMachinePage}
            onPageSizeChange={(size) => { setMachinePageSize(size); setMachinePage(1); }}
            canManageInventory={currentRole === 'admin'}
            returnTo={returnToInventory}
            splitAccessoryMachineIds={splitAccessoryMachineIds}
            onMove={openMovement}
            onView={setSelectedMachine}
          />
        )}
      </section>

      {selectedMachine ? (
        <MachinePreviewModal machine={selectedMachine} onClose={() => setSelectedMachine(null)} returnTo={returnToInventory} />
      ) : null}

      {activeMove ? (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/40 p-5" role="presentation">
          <form className="grid w-full max-w-[520px] gap-4 rounded-lg border border-[#e5e5e5] bg-white p-5 font-sans shadow-[0_24px_70px_rgba(24,24,27,0.2)]" onSubmit={submitMovement}>
            <div>
              <span className="text-xs font-medium text-[#18181b]">Phiếu kho</span>
              <h2 className="mt-1 text-xl font-medium text-[#1f1f1f]">{activeMove.action.label}</h2>
              <p className="mt-1 text-sm text-[#666666]">{machineLabel(activeMove.machine)}</p>
            </div>

            {activeMove.action.requiresCustomer ? (
              <label className="grid gap-2 text-sm font-semibold text-[#333333]">
                Khách hàng
                <NativeSelect className={fieldClass} disabled={!customersLoaded} onChange={(event) => setMovementCustomerId(event.target.value)} required value={movementCustomerId}>
                  <option value="">Chọn khách hàng</option>
                  {customers.map((customer) => (
                    <option key={customer.id} value={customer.id}>
                      {customerLabel(customer)}
                    </option>
                  ))}
                </NativeSelect>
                {!customersLoaded ? <span className="text-xs font-medium text-[#667085]">Đang tải danh sách khách hàng…</span> : null}
              </label>
            ) : null}

            <label className="grid gap-2 text-sm font-semibold text-[#333333]">
              Ghi chú
              <Textarea className={`${fieldClass} min-h-24 py-2.5`} onChange={(event) => setMovementNote(event.target.value)} value={movementNote} />
            </label>

            <div className="flex justify-end gap-2 border-t border-[#eeeeee] pt-4">
              <button className="secondary-button" disabled={saving} onClick={() => setActiveMove(null)} type="button">
                Hủy
              </button>
              <button className="primary-button" disabled={saving} type="submit">
                {saving ? <Loader2 className="spin-icon" size={17} /> : <ClipboardCheck size={17} />}
                {saving ? 'Đang lưu' : 'Lưu'}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </PageFrame>
  );
}

function SummaryCard({
  detail,
  icon,
  label,
  tone,
  value,
}: {
  detail?: string;
  icon: ReactNode;
  label: string;
  tone: 'good' | 'warn' | 'danger' | 'neutral';
  value: number;
}) {
  return (
    <div className="grid gap-2 rounded-xl border border-[#e4e4e7] bg-white p-4 font-sans shadow-[0_10px_26px_rgba(24,24,27,0.05)]">
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm text-[#666666]">{label}</span>
        <span className={`inline-flex h-9 w-9 items-center justify-center rounded-lg ${summaryIconTone[tone]}`}>{icon}</span>
      </div>
      <strong className="text-3xl leading-none text-[#1f1f1f]">{value}</strong>
      {detail ? <span className="text-xs text-[#666666]">{detail}</span> : null}
    </div>
  );
}

function InventoryMetric({
  icon,
  label,
  tone,
  value,
}: {
  icon: ReactNode;
  label: string;
  tone: 'good' | 'warn' | 'danger' | 'neutral';
  value: number | string;
}) {
  return (
    <Card className="grid min-h-[72px] grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-3 py-2.5 shadow-none">
      <span className="min-w-0">
        <span className="block truncate text-xs font-bold text-[#667085]">{label}</span>
        <strong className="mt-1 block text-2xl leading-none tracking-[-0.04em] text-[#18181b]">{value}</strong>
      </span>
      <span className={`inline-flex h-9 w-9 items-center justify-center rounded-lg ${summaryIconTone[tone]}`}>{icon}</span>
    </Card>
  );
}

function InventoryResultToolbar({
  count,
  loading,
  onQueryChange,
  query,
  searchPlaceholder,
  subtitle,
  title,
}: {
  count: number;
  loading: boolean;
  onQueryChange: (value: string) => void;
  query: string;
  searchPlaceholder: string;
  subtitle: string;
  title: string;
}) {
  return (
      <div className="grid gap-4 border-b border-[#e9e5df] bg-white p-4 sm:grid-cols-[minmax(220px,0.72fr)_minmax(320px,1fr)] sm:items-center sm:px-5 sm:py-4">
        <div className="min-w-0">
          <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#8b8178]">{subtitle}</span>
          <h2 className="mt-1 truncate text-lg font-semibold tracking-[-0.02em] text-[#30383c]">{title}</h2>
        </div>
        <div className="flex h-12 min-w-0 items-center gap-3 rounded-lg border border-[#d9d3cb] bg-white px-3.5 transition focus-within:border-[#9b1724] focus-within:ring-4 focus-within:ring-[#9b1724]/10">
          <Search aria-hidden="true" className="shrink-0 text-[#817970]" size={19} />
          <Input
            aria-label={searchPlaceholder}
            className="h-full min-w-0 flex-1 border-0 bg-transparent px-0 font-sans text-sm shadow-none placeholder:text-[#8c8985] focus-visible:ring-0"
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder={searchPlaceholder}
            value={query}
          />
          {query ? (
            <button aria-label="Xóa nội dung tìm kiếm" className="rounded p-1 text-[#817970] hover:bg-[#eeeae4] hover:text-[#252525]" onClick={() => onQueryChange('')} type="button">
              <X aria-hidden="true" size={16} />
            </button>
          ) : null}
          <span aria-live="polite" className="shrink-0 border-l border-[#ded8d0] pl-3 text-xs font-semibold text-[#706a64]">
            {loading ? 'Đang tải' : `${count} kết quả`}
          </span>
        </div>
      </div>
  );
}

function StockFilterRail({
  activeStatus,
  loading,
  onChange,
  stats,
}: {
  activeStatus: StatusFilter;
  loading: boolean;
  onChange: (status: StatusFilter) => void;
  stats: {
    accessorySplit: number;
    available: number;
    reserved: number;
    returned: number;
  };
}) {
  const items: Array<{ count: number | string; label: string; value: StatusFilter }> = [
    { count: loading ? '—' : stats.available + stats.reserved + stats.returned + stats.accessorySplit, label: 'Tất cả', value: 'ALL' },
    { count: loading ? '—' : stats.available, label: 'Sẵn sàng', value: 'IN_STOCK' },
    { count: loading ? '—' : stats.reserved, label: 'Đã giữ', value: 'RESERVED' },
    { count: loading ? '—' : stats.returned, label: 'Thu hồi', value: 'RETURNED' },
    { count: loading ? '—' : stats.accessorySplit, label: 'Tách phụ kiện', value: 'ACCESSORY_SPLIT' },
  ];

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="mr-1 text-xs font-black text-[#667085]">Lọc kho</span>
      {items.map((item) => {
        const active = activeStatus === item.value;

        return (
          <Button
            aria-pressed={active}
            className={active ? 'border-primary bg-primary text-primary-foreground hover:bg-primary/90' : ''}
            key={item.value}
            onClick={() => onChange(item.value)}
            size="sm"
            type="button"
            variant={active ? 'default' : 'outline'}
          >
            <span>{item.label}</span>
            <strong className={active ? 'text-white' : 'text-[#18181b]'}>{item.count}</strong>
          </Button>
        );
      })}
    </div>
  );
}

function TabButton({ active, icon, label, onClick }: { active: boolean; icon: ReactNode; label: string; onClick: () => void }) {
  return (
    <Button
      aria-pressed={active}
      className={active ? 'border-primary bg-primary text-primary-foreground hover:bg-primary/90' : ''}
      onClick={onClick}
      type="button"
      variant={active ? 'default' : 'outline'}
    >
      {icon}
      {label}
    </Button>
  );
}

function MachineTable({
  loading,
  machines,
  mode,
  page,
  pageSize,
  total,
  totalPages,
  onPageChange,
  onPageSizeChange,
  canManageInventory,
  returnTo,
  splitAccessoryMachineIds,
  onMove,
  onView,
}: {
  loading: boolean;
  machines: Machine[];
  mode: 'stock' | 'installed';
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  canManageInventory: boolean;
  returnTo: string;
  splitAccessoryMachineIds: Set<string>;
  onMove: (machine: Machine, action: MovementAction) => void;
  onView: (machine: Machine) => void;
}) {
  const pagination = { page, pageSize, total, totalPages, onPageChange, onPageSizeChange };
  const [installedLayout, setInstalledLayout] = useState<'cards' | 'table'>('cards');
  const isInstalledMode: boolean = mode === 'installed';
  const machineGroups = mode === 'installed'
    ? groupMachinesByInstallDate(machines)
    : [{ key: 'all', date: '', machines }];

  if (mode === 'installed') {
    return (
      <>
        <div className="grid gap-5 p-4 sm:p-5">
          <div className="flex justify-end">
            <div aria-label="Kiểu hiển thị danh sách máy đã lắp" className="inline-flex rounded-lg border border-[#e7e3de] bg-[#f8f7f5] p-1" role="group">
              <button aria-pressed={installedLayout === 'cards'} className={`inline-flex min-h-9 items-center gap-2 rounded-md px-3 text-xs font-semibold transition-colors ${installedLayout === 'cards' ? 'bg-white text-[#8f1d2c] shadow-sm' : 'text-[#625c58] hover:bg-white/70'}`} onClick={() => setInstalledLayout('cards')} type="button"><Grid2X2 aria-hidden="true" size={15} />Dạng thẻ</button>
              <button aria-pressed={installedLayout === 'table'} className={`inline-flex min-h-9 items-center gap-2 rounded-md px-3 text-xs font-semibold transition-colors ${installedLayout === 'table' ? 'bg-white text-[#8f1d2c] shadow-sm' : 'text-[#625c58] hover:bg-white/70'}`} onClick={() => setInstalledLayout('table')} type="button"><List aria-hidden="true" size={15} />Dạng bảng</button>
            </div>
          </div>
          {loading ? <div className="grid min-h-36 place-items-center text-sm text-[#77716b]">Đang tải danh sách máy đã lắp…</div> : null}
          {!loading && installedLayout === 'cards' ? machineGroups.map((group) => (
            <section aria-label={`Máy lắp ngày ${group.date ? formatMachineInstallDate(group.date) : 'chưa rõ'}`} className="grid min-w-0 gap-3" key={group.key}>
              <InstalledMachineGroupHeader group={group} />
              <div className="grid min-w-0 gap-3 md:grid-cols-2 2xl:grid-cols-3">
                {group.machines.map((machine) => (
                  <article className="grid min-w-0 content-start gap-3 rounded-xl border border-[#e7e3de] bg-white p-4 transition-colors hover:border-[#d7c4c3] hover:bg-[#fffdfc]" key={machine.id}>
                    <div className="flex min-w-0 items-start justify-between gap-3">
                      <button className="min-w-0 text-left" onClick={() => onView(machine)} type="button">
                        <span className="block truncate text-sm font-semibold text-[#262522]">{machine.machineCode || 'Chưa có mã máy'}</span>
                        <span className="mt-1 block line-clamp-2 text-xs leading-5 text-[#77716b]">{machine.name || machine.modelName || 'Thiết bị'}</span>
                      </button>
                      <StatusBadge value={machine.inventoryStatus} />
                    </div>
                    <dl className="grid min-w-0 grid-cols-2 gap-x-4 gap-y-3 border-y border-[#f0eeeb] py-3 text-xs">
                      <div className="min-w-0"><dt className="text-[#8b8178]">Serial</dt><dd className="mt-1 truncate font-semibold text-[#3f3b37]" title={machine.serialNumber || undefined}>{machine.serialNumber || 'Chưa có serial'}</dd></div>
                      <div className="min-w-0"><dt className="text-[#8b8178]">Model</dt><dd className="mt-1 truncate font-medium text-[#3f3b37]" title={machine.machineModel?.name || machine.modelName || undefined}>{machine.machineModel?.code || machine.machineModel?.name || machine.modelName || '—'}</dd></div>
                      <div className="col-span-2 min-w-0"><dt className="text-[#8b8178]">Khách hàng</dt><dd className="mt-1 truncate font-medium text-[#3f3b37]" title={machine.customer?.name || undefined}>{machine.customer?.name || 'Chưa có khách hàng'}{machine.customer?.province ? <span className="font-normal text-[#77716b]"> · {machine.customer.province}</span> : null}</dd></div>
                      <div className="min-w-0"><dt className="text-[#8b8178]">Kỹ sư</dt><dd className="mt-1 truncate font-medium text-[#3f3b37]">{machine.primaryEngineer?.fullName || machine.primaryEngineer?.email || 'Chưa phân công'}</dd></div>
                      <div className="min-w-0"><dt className="text-[#8b8178]">Bảo hành đến</dt><dd className="mt-1 truncate font-medium text-[#3f3b37]">{machine.warrantyEndDate ? formatValue(machine.warrantyEndDate) : 'Chưa có hạn'}</dd><dd className={`mt-1 text-xs font-semibold ${getWarrantyStatus(machine.warrantyEndDate).className}`}>{getWarrantyStatus(machine.warrantyEndDate).label}</dd></div>
                    </dl>
                    <div className="flex flex-wrap gap-2" onClick={(event) => event.stopPropagation()}>
                      {canManageInventory ? <button className="secondary-button min-h-9 flex-1 gap-1.5 px-3 text-xs" onClick={() => onMove(machine, movementActions.return)} type="button"><RotateCcw size={14} />Thu hồi</button> : null}
                      <Link className="secondary-button min-h-9 flex-1 gap-1.5 px-3 text-xs" to={`/service-tickets/create?kind=repair&machineId=${machine.id}&returnTo=${returnTo}`}><Wrench size={14} />Sửa chữa</Link>
                      <Link className="secondary-button min-h-9 flex-1 gap-1.5 px-3 text-xs" to={`/service-tickets/create?kind=maintenance&machineId=${machine.id}&returnTo=${returnTo}`}><ClipboardCheck size={14} />Bảo trì</Link>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )) : null}
          {!loading && installedLayout === 'table' ? <InstalledMachinesTable canManageInventory={canManageInventory} groups={machineGroups} onMove={onMove} onView={onView} returnTo={returnTo} /> : null}
          {!loading && !machines.length ? <div className="grid min-h-40 place-items-center rounded-xl border border-dashed border-[#e4e1dc] text-sm text-[#77716b]">Chưa có máy đã lắp phù hợp.</div> : null}
        </div>
        <InventoryTablePager {...pagination} disabled={loading} label="máy" pageSizeOptions={[10, 20, 50]} />
      </>
    );
  }

  return (
    <>
      <div className="responsive-table-wrap overflow-x-auto font-sans">
        <DataTable className="inventory-table-heading responsive-data-table w-full min-w-[1120px] !table-fixed border-collapse">
          <colgroup>
            <col className="w-[18%]" />
            <col className="w-[18%]" />
            <col className="w-[17%]" />
            <col className="w-[11%]" />
            <col className="w-[15%]" />
            <col className="w-[21%]" />
          </colgroup>
          <thead>
            <tr>
              {['Máy', 'Serial / Model', 'Khách hàng', 'Trạng thái', isInstalledMode ? 'Bảo hành / Kỹ sư' : 'Phụ kiện', 'Thao tác'].map((header) => (
                <th className="border-b border-[#e9e5df] bg-white px-4 py-3.5 text-left text-[11px] font-bold uppercase tracking-[0.08em] text-[#766f68]" key={header}>
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? <LoadingRows columns={6} /> : null}
            {!loading && machineGroups.map((group) => (
              <Fragment key={group.key}>
                {isInstalledMode ? (
                  <tr className="bg-[#f8f7f5]">
                    <th className="border-b border-[#e9e5df] px-4 py-2.5 text-left text-xs font-semibold text-[#55514c]" colSpan={6} scope="rowgroup">
                      <span>Ngày lắp: {group.date ? formatMachineInstallDate(group.date) : 'Chưa có ngày lắp'}</span>
                      <span className="ml-2 font-normal text-[#77716b]">{group.machines.length} máy</span>
                    </th>
                  </tr>
                ) : null}
                {group.machines.map((machine) => <tr
                className="group cursor-pointer transition-colors hover:bg-[#fbf8f4] focus:bg-[#fbf8f4] focus:outline-none focus-visible:shadow-[inset_3px_0_0_#9b1724]"
                key={machine.id}
                onClick={() => onView(machine)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    onView(machine);
                  }
                }}
                tabIndex={0}
              >
                <td className={cellClass}>
                  <strong className="block text-sm font-semibold tracking-[-0.01em] text-[#242321]">{machine.machineCode || 'Chưa có mã máy'}</strong>
                  <span className="mt-1 block max-w-[280px] text-xs leading-5 text-[#77716b]">{machine.name || machine.modelName || 'Thiết bị'}</span>
                </td>
                <td className={cellClass}>
                  <MachineSerialLink machine={machine} />
                  <span className="mt-1 block text-xs text-[#77716b]">{machine.machineModel?.code || machine.modelName || machine.machineModel?.name || '-'}</span>
                </td>
                <td className={cellClass}>
                  <span className="block max-w-[220px] truncate" title={machine.customer?.name || undefined}>{machine.customer?.name || '-'}</span>
                  {machine.customer?.province ? <span className="mt-1 block text-xs text-[#666666]">{machine.customer.province}</span> : null}
                </td>
                <td className={cellClass}>
                  <StatusBadge value={machine.inventoryStatus} />
                  {machine.status && machine.status !== 'ACTIVE' ? <span className="ml-2 text-xs font-medium text-[#9b5a17]">{displayLabel(machine.status)}</span> : null}
                </td>
                <td className={cellClass}>
                  {isInstalledMode ? (
                    <>
                      <span className="block whitespace-nowrap">{machine.warrantyEndDate ? formatValue(machine.warrantyEndDate) : 'Chưa có hạn BH'}</span>
                      <span className="text-xs text-[#666666]">{machine.primaryEngineer?.fullName || machine.primaryEngineer?.email || 'Chưa có kỹ sư'}</span>
                    </>
                  ) : (
                    `${machine.accessories?.length ?? 0} phụ kiện`
                  )}
                </td>
                <td className={`${cellClass} min-w-[310px]`}>
                  <div className="grid max-w-[440px] grid-cols-2 gap-1.5" onClick={(event) => event.stopPropagation()}>
                    {isInstalledMode ? (
                      <>
                        {canManageInventory ? (
                          <button className="secondary-button min-h-8 w-full gap-1 px-2 text-xs" onClick={() => onMove(machine, movementActions.return)} type="button">
                            <RotateCcw size={15} />
                            Thu hồi
                          </button>
                        ) : null}
                        <Link className="secondary-button min-h-8 w-full gap-1 px-2 text-xs" to={`/service-tickets/create?kind=repair&machineId=${machine.id}&returnTo=${returnTo}`}>
                          <Wrench size={15} />
                          Sửa chữa
                        </Link>
                        <Link className="secondary-button min-h-8 w-full gap-1 px-2 text-xs" to={`/service-tickets/create?kind=maintenance&machineId=${machine.id}&returnTo=${returnTo}`}>
                          <ClipboardCheck size={15} />
                          Bảo trì
                        </Link>
                      </>
                    ) : (
                      <>
                        {canManageInventory && machine.inventoryStatus === 'IN_STOCK' ? (
                          <button className="secondary-button min-h-8 w-full gap-1 px-2 text-xs" onClick={() => onMove(machine, movementActions.reserve)} type="button">
                            <ClipboardCheck size={15} />
                            Giữ máy
                          </button>
                        ) : null}
                        {canInstallFromInventory(machine) ? (
                          <Link className="primary-button min-h-8 w-full gap-1 px-2 text-xs" to={`/installations/create?machineId=${machine.id}&returnTo=${returnTo}`}>
                            <PackageCheck size={15} />
                            Lắp đặt
                          </Link>
                        ) : null}
                        {machine.inventoryStatus === 'RETURNED' ? (
                          <>
                            <Link className="secondary-button min-h-8 w-full gap-1 px-2 text-xs" to={`/service-tickets/create?kind=repair&machineId=${machine.id}&returnTo=${returnTo}`}>
                              <Wrench size={15} />
                              Sửa/kiểm tra
                            </Link>
                            {canManageInventory ? (
                              <button className="primary-button min-h-8 w-full gap-1 px-2 text-xs" onClick={() => onMove(machine, movementActions.returnToCustomer)} type="button">
                                <PackageCheck size={15} />
                                Trả khách
                              </button>
                            ) : null}
                          </>
                        ) : null}
                        {canManageInventory && (machine.inventoryStatus === 'RETURNED' || machine.inventoryStatus === 'ACCESSORY_SPLIT') ? (
                          <button className="primary-button min-h-8 w-full gap-1 px-2 text-xs" onClick={() => onMove(machine, movementActions.import)} type="button">
                            <PackageCheck size={15} />
                            Nhập lại kho
                          </button>
                        ) : null}
                        {canManageInventory && (machine.inventoryStatus === 'IN_STOCK' || (machine.inventoryStatus === 'RETURNED' && machine.status !== 'REPAIRING')) ? (
                          <button className="secondary-button min-h-8 w-full gap-1 px-2 text-xs" onClick={() => onMove(machine, movementActions.splitAccessory)} type="button">
                            <Split size={15} />
                            Tách phụ kiện
                          </button>
                        ) : null}
                        {canManageInventory && (machine.inventoryStatus === 'IN_STOCK' || machine.inventoryStatus === 'RESERVED') && !splitAccessoryMachineIds.has(machine.id) ? (
                          <Link className="secondary-button min-h-8 w-full gap-1 px-2 text-xs" to={`/installations/create?machineId=${machine.id}&returnTo=${returnTo}`}>
                            <ShoppingCart size={15} />
                            Bán máy
                          </Link>
                        ) : null}
                        {splitAccessoryMachineIds.has(machine.id) ? (
                          <span className="rounded-lg border border-[#efd8a8] bg-[#fff8ed] px-2.5 py-2 text-xs font-bold text-[#9b5a17]">
                            Đã tách phụ kiện, không xuất bán
                          </span>
                        ) : null}
                      </>
                    )}
                  </div>
                </td>
              </tr>)}
              </Fragment>
            ))}
            {!loading && machines.length === 0 ? <EmptyRow columns={6} /> : null}
          </tbody>
        </DataTable>
      </div>
      <InventoryTablePager {...pagination} disabled={loading} label="máy" pageSizeOptions={[10, 20, 50]} />
    </>
  );
}

function InstalledMachineGroupHeader({ group }: { group: MachineInstallDateGroup }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#e9e5df] border-l-4 border-l-[#8f1d2c] bg-[#f8f7f5] px-4 py-3">
      <div className="min-w-0">
        <span className="block text-[10px] font-bold uppercase tracking-[0.1em] text-[#8b8178]">Ngày lắp</span>
        <h3 className="mt-0.5 text-sm font-semibold text-[#30383c]">{group.date ? formatMachineInstallDate(group.date) : 'Chưa có ngày lắp'}</h3>
      </div>
      <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold tabular-nums text-[#625c58]">{group.machines.length} máy</span>
    </header>
  );
}

function InstalledMachinesTable({
  canManageInventory,
  groups,
  onMove,
  onView,
  returnTo,
}: {
  canManageInventory: boolean;
  groups: MachineInstallDateGroup[];
  onMove: (machine: Machine, action: MovementAction) => void;
  onView: (machine: Machine) => void;
  returnTo: string;
}) {
  return (
    <div className="responsive-table-wrap overflow-x-auto font-sans">
      <DataTable className="responsive-data-table w-full min-w-[1040px] border-collapse">
        <thead>
          <tr>{['Máy', 'Serial / Model', 'Khách hàng', 'Trạng thái', 'Bảo hành / Kỹ sư', 'Thao tác'].map((label) => <th className="border-b border-[#e9e5df] bg-white px-4 py-3 text-left text-[11px] font-bold uppercase tracking-[0.07em] text-[#766f68]" key={label}>{label}</th>)}</tr>
        </thead>
        <tbody>
          {groups.map((group) => (
            <Fragment key={group.key}>
              <tr className="bg-[#f8f7f5]">
                <th className="border-b border-[#e9e5df] px-4 py-2.5 text-left text-xs font-semibold text-[#55514c]" colSpan={6} scope="rowgroup">
                  Ngày lắp: {group.date ? formatMachineInstallDate(group.date) : 'Chưa có ngày lắp'} <span className="ml-1 font-normal text-[#77716b]">· {group.machines.length} máy</span>
                </th>
              </tr>
              {group.machines.map((machine) => (
                <tr className="group cursor-pointer transition-colors hover:bg-[#fbf8f4]" key={machine.id} onClick={() => onView(machine)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onView(machine); } }} tabIndex={0}>
                  <td className={cellClass}><strong className="block text-sm font-semibold text-[#242321]">{machine.machineCode || 'Chưa có mã máy'}</strong><span className="mt-1 block max-w-[260px] text-xs leading-5 text-[#77716b]">{machine.name || machine.modelName || 'Thiết bị'}</span></td>
                  <td className={cellClass}><MachineSerialLink machine={machine} /><span className="mt-1 block text-xs text-[#77716b]">{machine.machineModel?.code || machine.machineModel?.name || machine.modelName || '—'}</span></td>
                  <td className={cellClass}><span className="block max-w-[220px] truncate" title={machine.customer?.name || undefined}>{machine.customer?.name || '—'}</span>{machine.customer?.province ? <span className="mt-1 block text-xs text-[#666]">{machine.customer.province}</span> : null}</td>
                  <td className={cellClass}><StatusBadge value={machine.inventoryStatus} /></td>
                  <td className={cellClass}><span className="block whitespace-nowrap">{machine.warrantyEndDate ? formatValue(machine.warrantyEndDate) : 'Chưa có hạn'}</span><span className={`block text-xs font-semibold ${getWarrantyStatus(machine.warrantyEndDate).className}`}>{getWarrantyStatus(machine.warrantyEndDate).label}</span><span className="mt-1 block text-xs text-[#666]">{machine.primaryEngineer?.fullName || machine.primaryEngineer?.email || 'Chưa phân công'}</span></td>
                  <td className={`${cellClass} min-w-[300px]`}><div className="flex flex-wrap gap-1.5" onClick={(event) => event.stopPropagation()}>
                    {canManageInventory ? <button className="secondary-button min-h-8 gap-1 px-2 text-xs" onClick={() => onMove(machine, movementActions.return)} type="button"><RotateCcw size={14} />Thu hồi</button> : null}
                    <Link className="secondary-button min-h-8 gap-1 px-2 text-xs" to={`/service-tickets/create?kind=repair&machineId=${machine.id}&returnTo=${returnTo}`}><Wrench size={14} />Sửa chữa</Link>
                    <Link className="secondary-button min-h-8 gap-1 px-2 text-xs" to={`/service-tickets/create?kind=maintenance&machineId=${machine.id}&returnTo=${returnTo}`}><ClipboardCheck size={14} />Bảo trì</Link>
                  </div></td>
                </tr>
              ))}
            </Fragment>
          ))}
        </tbody>
      </DataTable>
    </div>
  );
}

function MachinePreviewModal({ machine, onClose, returnTo }: { machine: Machine; onClose: () => void; returnTo: string }) {
  const canInstall = canInstallFromInventory(machine);
  const canCreateService = machine.inventoryStatus === 'INSTALLED' || machine.inventoryStatus === 'RETURNED';
  const title = machine.machineCode || machine.serialNumber || machine.modelName || 'Thiết bị';

  return (
    <div
      className="fixed inset-0 z-40 grid place-items-center bg-[#182033]/45 p-4 backdrop-blur-sm"
      onClick={onClose}
      role="presentation"
    >
      <section
        aria-modal="true"
        className="grid max-h-[92vh] w-full max-w-[880px] grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden rounded-xl border border-[#e4e4e7] bg-white font-sans shadow-[0_34px_90px_rgba(24,24,27,0.24)]"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <header className="flex items-start justify-between gap-4 border-b border-[#e4e4e7] bg-gradient-to-br from-[#f4f4f5] via-white to-[#f4f4f5] px-5 py-4">
          <div className="min-w-0">
            <span className="text-xs font-semibold uppercase tracking-[0.16em] text-[#18181b]">Chi tiết máy</span>
            <h2 className="mt-1 truncate text-2xl font-semibold text-[#182033]">{title}</h2>
            <p className="mt-1 text-sm text-[#667085]">{machine.name || machine.machineModel?.name || machine.modelName || 'Chưa có tên thiết bị'}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <StatusBadge value={machine.inventoryStatus} />
            <button
              aria-label="Đóng xem chi tiết máy"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#e4e4e7] bg-white text-[#344054] transition hover:-translate-y-0.5 hover:border-[#18181b] hover:text-[#18181b]"
              onClick={onClose}
              type="button"
            >
              <X size={18} />
            </button>
          </div>
        </header>

        <div className="overflow-y-auto px-5 py-5">
          <div className="grid gap-4 lg:grid-cols-[1.25fr_0.75fr]">
            <div className="grid gap-4">
              <section className="rounded-xl border border-[#e4e4e7] bg-[#ffffff] p-4">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <h3 className="font-semibold text-[#182033]">Thông tin máy</h3>
                  {machine.status && machine.status !== 'ACTIVE' ? (
                    <span className="rounded-full bg-[#fff8ed] px-2.5 py-1 text-xs font-semibold text-[#9b5a17]">{displayLabel(machine.status)}</span>
                  ) : null}
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <PreviewField label="Mã máy" value={machine.machineCode || 'Chưa có mã'} />
                  <PreviewField label="Serial" value={<MachineSerialLink machine={machine} />} />
                  <PreviewField label="Model" value={machine.machineModel?.code || machine.modelName || machine.machineModel?.name || 'Chưa có model'} />
                  <PreviewField label="Tên thiết bị" value={machine.name || machine.machineModel?.name || 'Chưa có tên'} />
                </div>
              </section>

              <section className="rounded-xl border border-[#e6edf5] bg-[#fafafa] p-4">
                <h3 className="mb-3 font-semibold text-[#182033]">Khách hàng & bảo hành</h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <PreviewField label="Khách hàng" value={machine.customer?.name || 'Chưa gắn khách hàng'} />
                  <PreviewField label="Khu vực" value={machine.customer?.province || 'Chưa có khu vực'} />
                  <PreviewField label="Ngày lắp" value={machine.installDate ? formatValue(machine.installDate) : 'Chưa lắp'} />
                  <PreviewField label="Bảo hành đến" value={<span>{machine.warrantyEndDate ? formatValue(machine.warrantyEndDate) : 'Chưa có hạn BH'}<span className={`mt-1 block text-xs font-semibold ${getWarrantyStatus(machine.warrantyEndDate).className}`}>{getWarrantyStatus(machine.warrantyEndDate).label}</span></span>} />
                </div>
              </section>
            </div>

            <aside className="grid content-start gap-4">
              <section className="rounded-xl border border-[#e4e4e7] bg-white p-4 shadow-[0_12px_30px_rgba(24,24,27,0.05)]">
                <h3 className="font-semibold text-[#182033]">Phụ trách</h3>
                <div className="mt-3 grid gap-3">
                  <PreviewField label="Kỹ sư chính" value={machine.primaryEngineer?.fullName || machine.primaryEngineer?.email || 'Chưa phân kỹ sư'} />
                  <PreviewField label="Phụ kiện" value={`${machine.accessories?.length ?? 0} phụ kiện`} />
                </div>
              </section>

            </aside>
          </div>
        </div>

        <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-[#e4e4e7] bg-white px-5 py-4">
          <button className="secondary-button" onClick={onClose} type="button">
            Đóng
          </button>
          {canInstall ? (
            <Link className="primary-button" to={`/installations/create?machineId=${machine.id}&returnTo=${returnTo}`}>
              <PackageCheck size={15} />
              Tạo phiếu lắp đặt
            </Link>
          ) : null}
          {canCreateService ? (
            <Link className="secondary-button" to={`/service-tickets/create?kind=repair&machineId=${machine.id}&returnTo=${returnTo}`}>
              <Wrench size={15} />
              Sửa chữa
            </Link>
          ) : null}
          {machine.inventoryStatus === 'INSTALLED' ? (
            <Link className="secondary-button" to={`/service-tickets/create?kind=maintenance&machineId=${machine.id}&returnTo=${returnTo}`}>
              <ClipboardCheck size={15} />
              Bảo trì
            </Link>
          ) : null}
        </footer>
      </section>
    </div>
  );
}

function MachineSerialLink({ machine }: { machine: Machine }) {
  if (!machine.serialNumber) {
    return <span className="block font-semibold text-[#18181b]">-</span>;
  }

  return (
    <Link
      className="block min-w-0 max-w-full truncate font-semibold text-foreground underline decoration-border underline-offset-4 transition hover:text-[#8d1825] hover:decoration-[#8d1825]"
      onClick={(event) => event.stopPropagation()}
      to={`/technical-machines/${machine.id}`}
      title={machine.serialNumber}
    >
      {machine.serialNumber}
    </Link>
  );
}

function PreviewField({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="rounded-lg border border-white/70 bg-white px-3 py-2.5 shadow-[0_8px_20px_rgba(24,24,27,0.04)]">
      <span className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#98a2b3]">{label}</span>
      <strong className="mt-1 block break-words text-sm font-semibold text-[#202939]">{value}</strong>
    </div>
  );
}

function HistoryTable({
  loading,
  movements,
  page,
  pageSize,
  total,
  totalPages,
  onPageChange,
}: {
  loading: boolean;
  movements: InventoryMovement[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}) {
  const pagination = { page, pageSize, total, totalPages, onPageChange };

  return (
    <>
      <div className="responsive-table-wrap overflow-x-auto font-sans">
        <DataTable className="inventory-table-heading responsive-data-table w-full min-w-[980px] border-collapse">
          <thead>
            <tr>
              {['Mã phiếu', 'Loại', 'Máy', 'Chuyển trạng thái', 'Khách hàng', 'Người tạo', 'Ngày'].map((header) => (
                <th className="border-b border-[#e9e5df] bg-white px-4 py-3.5 text-left text-[11px] font-bold uppercase tracking-[0.08em] text-[#766f68]" key={header}>
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? <LoadingRows columns={7} /> : null}
            {!loading && movements.map((movement) => (
              <tr className="transition-colors hover:bg-[#fbf8f4]" key={movement.id}>
                <td className={cellClass}>{movement.code || '-'}</td>
                <td className={cellClass}>{displayLabel(movement.type)}</td>
                <td className={cellClass}>{movement.machine ? machineLabel(movement.machine) : '-'}</td>
                <td className={cellClass}>
                  <span>{movement.fromStatus ? displayLabel(movement.fromStatus) : '-'}</span>
                  <span className="px-2 text-[#8a8a8a]">→</span>
                  <StatusBadge value={movement.toStatus} />
                </td>
                <td className={cellClass}>{movement.customer?.name || '-'}</td>
                <td className={cellClass}>{movement.createdBy?.fullName || movement.createdBy?.email || '-'}</td>
                <td className={cellClass}>{formatValue(movement.occurredAt)}</td>
              </tr>
            ))}
            {!loading && movements.length === 0 ? <EmptyRow columns={7} /> : null}
          </tbody>
        </DataTable>
      </div>
      <InventoryTablePager {...pagination} disabled={loading} label="phiếu" />
    </>
  );
}

function InventoryTablePager({
  disabled,
  label,
  page,
  pageSize,
  pageSizeOptions,
  total,
  totalPages,
  onPageChange,
  onPageSizeChange,
}: {
  disabled: boolean;
  label: string;
  page: number;
  pageSize: number;
  pageSizeOptions?: number[];
  total: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (size: number) => void;
}) {
  return <PaginationBar count={total} itemLabel={label} loading={disabled} onPageChange={onPageChange} onPageSizeChange={onPageSizeChange} page={page} pageSize={pageSize} pageSizeOptions={pageSizeOptions} totalPages={totalPages} />;
}

function groupMachinesByInstallDate(machines: Machine[]): MachineInstallDateGroup[] {
  const groups = new Map<string, Machine[]>();
  for (const machine of machines) {
    const date = machine.installDate?.slice(0, 10) ?? '';
    const groupMachines = groups.get(date) ?? [];
    groupMachines.push(machine);
    groups.set(date, groupMachines);
  }

  return [...groups.entries()]
    .sort(([first], [second]) => first ? second ? second.localeCompare(first) : -1 : 1)
    .map(([date, groupedMachines]) => ({ key: date || 'unknown', date, machines: groupedMachines }));
}

function formatMachineInstallDate(value: string) {
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat('vi-VN').format(date);
}

function StatusBadge({ value }: { value: InventoryStatus }) {
  const tone = value === 'INSTALLED' ? 'good' : value === 'RESERVED' ? 'warn' : value === 'SOLD' ? 'danger' : 'neutral';
  return <span className={`inline-flex min-h-7 items-center whitespace-nowrap rounded-full border px-2.5 text-xs font-medium ${statusToneClass[tone]}`}>{displayLabel(value)}</span>;
}

function LoadingRows({ columns }: { columns: number }) {
  return (
    <>
      {Array.from({ length: 5 }).map((_, rowIndex) => (
        <tr key={`loading-${rowIndex}`}>
          {Array.from({ length: columns }).map((__, columnIndex) => (
            <td className={cellClass} key={columnIndex}>
              <span className="skeleton-line" style={{ width: `${columnIndex % 2 === 0 ? 74 : 52}%` }} />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

function EmptyRow({ columns }: { columns: number }) {
  return (
    <tr>
      <td colSpan={columns}>
        <div className="grid min-h-[180px] place-items-center content-center justify-center gap-2.5 text-center text-[#666666]">
          <Boxes className="rounded-lg border border-[#e4e4e7] bg-[#f4f4f5] p-2.5 text-[#18181b]" size={42} />
          <strong className="text-[15px] text-[#1f1f1f]">Chưa có dữ liệu phù hợp</strong>
        </div>
      </td>
    </tr>
  );
}

function canInstallFromInventory(machine: Machine) {
  if (machine.status === 'REPAIRING') return false;
  return ['IN_STOCK', 'RESERVED'].includes(machine.inventoryStatus);
}

function machineLabel(machine: Machine) {
  return [machine.machineCode, machine.serialNumber, machine.modelName || machine.machineModel?.name || machine.name].filter(Boolean).join(' - ');
}

function customerLabel(customer: Customer) {
  return [customer.customerCode, customer.name, customer.province, customer.phone].filter(Boolean).join(' - ');
}

function normalizeInventoryTab(value: string | null): InventoryTab {
  if (value === 'installed' || value === 'history') return value;
  return 'stock';
}

function normalizeStatusFilter(value: string | null): StatusFilter {
  if (value === 'IN_STOCK' || value === 'RESERVED' || value === 'RETURNED' || value === 'ACCESSORY_SPLIT') return value;
  return 'ALL';
}

function buildInventorySearch(tab: InventoryTab, query: string) {
  const params = new URLSearchParams();
  if (tab !== 'stock') params.set('tab', tab);
  if (query.trim()) params.set('q', query.trim());
  const value = params.toString();
  return value ? `?${value}` : '';
}

const movementActions = {
  import: { label: 'Nhập lại kho sẵn sàng', type: 'IMPORT', toStatus: 'IN_STOCK', note: 'Đã kiểm tra và nhập lại kho sẵn sàng.' },
  reserve: { label: 'Giữ máy cho khách/dự án', type: 'RESERVE', toStatus: 'RESERVED', note: 'Giữ máy từ kho cho khách hàng/dự án.', requiresCustomer: true },
  return: { label: 'Thu hồi máy chờ kiểm tra', type: 'RETURN', toStatus: 'RETURNED', note: 'Thu hồi máy từ khách hàng, chờ kiểm tra tình trạng.', requiresCustomer: true },
  returnToCustomer: { label: 'Trả lại máy cho khách', type: 'INSTALL', toStatus: 'INSTALLED', note: 'Đã sửa/kiểm tra xong và trả lại máy cho khách hàng.', requiresCustomer: true },
  splitAccessory: { label: 'Tách phụ kiện khỏi máy', type: 'SPLIT_ACCESSORY', toStatus: 'ACCESSORY_SPLIT', note: 'Tách phụ kiện khỏi máy để quản lý riêng.' },
} satisfies Record<string, MovementAction>;

const cellClass = 'border-b border-[#eeeeee] px-4 py-3.5 text-left align-middle text-[#202939]';
const fieldClass = 'h-10 w-full rounded-md border border-input bg-background px-3 font-sans text-foreground outline-none transition focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:ring-offset-1';
const statusToneClass = {
  good: 'border-[#b9e8ca] bg-[#eefaf3] text-[#177245]',
  warn: 'border-[#efd8a8] bg-[#fff8ed] text-[#9b5a17]',
  danger: 'border-[#fecdd3] bg-[#fff1f3] text-[#b5121b]',
  neutral: 'border-[#e5e5e5] bg-[#f4f4f5] text-[#333333]',
};

const summaryIconTone = {
  good: 'bg-[#eefaf3] text-[#177245]',
  warn: 'bg-[#fff8ed] text-[#9b5a17]',
  danger: 'bg-[#fff1f3] text-[#b5121b]',
  neutral: 'bg-[#fafafa] text-[#18181b]',
};
