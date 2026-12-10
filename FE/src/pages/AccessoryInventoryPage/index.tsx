import { DataTable } from '@/components/DataTable';
import { PaginationBar, SearchField } from '@/components/DataListControls';
import { NativeSelect } from '@/components/ui/native-select';
import { ChevronLeft, ChevronRight, Download, Eye, Loader2, PenLine, Plus, RefreshCw, Search, Trash2, Waves, X } from 'lucide-react';
import { QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Dispatch, FormEvent, SetStateAction, useEffect, useId, useMemo, useState } from 'react';
import { ApiUser, Paginated, apiFetch, apiFetchAllPages } from '../../api';
import { getRoleName } from '../../auth/roles';
import { DateInput } from '../../components/DateInput';
import { Notice } from '../../components/Notice';
import { PageFrame } from '../../components/PageFrame';
import { PageTitle } from '../../components/PageTitle';
import { EquipmentAreaNav } from '../../components/EquipmentAreaNav';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { queryKeys } from '../../lib/queryKeys';
import { useDebouncedValue } from '../../lib/useDebouncedValue';
import { isUltrasoundMachineModel } from '../../config/ultrasoundProbes';

type AccessoryStockRow = {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  unit?: string | null;
  unitCost?: number | string | null;
  salePrice?: number | string | null;
  quantity?: number | string | null;
  currentStock?: number;
  stockValue?: number;
  requiresSerial?: boolean;
  sortOrder?: number | string | null;
  status?: 'ACTIVE' | 'INACTIVE' | string | null;
  machineModel?: {
    id: string;
    code?: string | null;
    name?: string | null;
    displayName?: string | null;
    businessLine?: { name?: string | null } | null;
  } | null;
  component?: { id: string; code?: string | null; name?: string | null } | null;
};

type StockMovementType = 'IMPORT' | 'EXPORT' | 'ADJUSTMENT';
type StockMovementPurpose = 'PURCHASE' | 'SALE' | 'WARRANTY_REPLACEMENT' | 'SERVICE_USE' | 'OTHER';

type StockMovementRow = {
  id: string;
  code: string;
  type: StockMovementType;
  purpose: StockMovementPurpose;
  quantityDelta: number | string;
  unit?: string | null;
  serialNumber?: string | null;
  unitCost?: number | string | null;
  unitPrice?: number | string | null;
  totalCost?: number | string | null;
  totalPrice?: number | string | null;
  reason?: string | null;
  note?: string | null;
  supplierName?: string | null;
  externalReference?: string | null;
  occurredAt: string;
  componentAccessory?: AccessoryStockRow | null;
  machine?: {
    id: string;
    machineCode?: string | null;
    serialNumber?: string | null;
    modelName?: string | null;
  } | null;
  customer?: { id: string; name?: string | null; hospitalName?: string | null } | null;
  repair?: { id: string; code?: string | null; title?: string | null } | null;
  maintenance?: { id: string; code?: string | null; title?: string | null } | null;
  deviceServiceTicket?: { id: string; receiveCode?: string | null; returnCode?: string | null; deviceName?: string | null; modelName?: string | null } | null;
  createdBy?: { fullName?: string | null; email?: string | null } | null;
  assignedEngineer?: { id: string; fullName?: string | null; email?: string | null } | null;
};

type MachineOption = {
  id: string;
  machineCode?: string | null;
  serialNumber?: string | null;
  modelName?: string | null;
  customer?: { id: string; name?: string | null; hospitalName?: string | null } | null;
};

type CustomerOption = {
  id: string;
  name?: string | null;
  hospitalName?: string | null;
};

type MachineModelOption = {
  id: string;
  code?: string | null;
  name?: string | null;
  displayName?: string | null;
  productCategory?: string | null;
  businessLine?: { name?: string | null; productCategory?: string | null } | null;
};

type MachineComponentOption = { id: string; code: string; name: string };

type CatalogAccessoryForm = {
  id?: string;
  componentId?: string;
  machineModelId: string;
  code: string;
  name: string;
  description: string;
  quantity: number;
  unit: string;
  requiresSerial: boolean;
  unitCost: number;
  salePrice: number;
  sortOrder: number;
  status: 'ACTIVE' | 'INACTIVE';
};

type MovementForm = {
  componentAccessoryId: string;
  customerId: string;
  machineId: string;
  note: string;
  externalReference: string;
  assignedEngineerId: string;
  occurredAt: string;
  purpose: StockMovementPurpose;
  quantity: number;
  quantityDelta: number;
  reason: string;
  serialNumber: string;
  supplierName: string;
  type: StockMovementType;
  unit: string;
  unitCost: number;
  unitPrice: number;
};

type AccessoryMovementReport = {
  from: string;
  to: string;
  groupBy: 'day' | 'month' | 'year';
  summary: {
    movementCount: number;
    importedQuantity: number;
    importedCost: number;
    exportedQuantity: number;
    soldQuantity: number;
    salesRevenue: number;
    salesCost: number;
    grossProfit: number;
    warrantyQuantity: number;
    warrantyCost: number;
    serviceUseQuantity: number;
    serviceUseCost: number;
    otherExportQuantity: number;
    otherExportCost: number;
    adjustmentDelta: number;
  };
  timeline: Array<AccessoryMovementReport['summary'] & { period: string }>;
  byAccessory: Array<{
    id: string;
    code: string;
    name: string;
    unit: string;
    importedQuantity: number;
    exportedQuantity: number;
    salesRevenue: number;
    warrantyCost: number;
  }>;
};

type UsedPartsSummary = {
  totals: {
    parts: number;
    totalCost: number;
    totalRevenue: number;
    grossProfit: number;
    waiting: number;
    used: number;
  };
  byEngineer: Array<{
    engineerId: string;
    engineerName: string;
    quantity: number;
    totalCost: number;
    totalRevenue: number;
    grossProfit: number;
    waiting: number;
    used: number;
  }>;
};

const movementTypes: StockMovementType[] = ['IMPORT', 'EXPORT', 'ADJUSTMENT'];
const exportPurposes: StockMovementPurpose[] = ['SALE', 'WARRANTY_REPLACEMENT', 'SERVICE_USE', 'OTHER'];
const accessoryUnits = ['cái', 'bộ', 'chiếc', 'cặp', 'sợi', 'dây', 'ống', 'lọ', 'hộp', 'gói', 'kit', 'test', 'cuộn', 'mét'];

export function AccessoryInventoryPage({ user }: { user: ApiUser }) {
  const queryClient = useQueryClient();
  const role = getRoleName(user);
  const canManageAccessories = role === 'admin';
  const [activeTab, setActiveTab] = useState<'stock' | 'catalog' | 'probes' | 'history' | 'report'>('catalog');
  const [search, setSearch] = useState('');
  const [probeSearch, setProbeSearch] = useState('');
  const [probeError, setProbeError] = useState('');
  const [savingProbe, setSavingProbe] = useState(false);
  const [listPage, setListPage] = useState(1);
  const [detailAccessory, setDetailAccessory] = useState<AccessoryStockRow | null>(null);
  const [detailPage, setDetailPage] = useState(1);
  const [movementSearch, setMovementSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search);
  const debouncedMovementSearch = useDebouncedValue(movementSearch);
  const [revenueFrom, setRevenueFrom] = useState(() => toDateInput(startOfMonth(new Date())));
  const [revenueTo, setRevenueTo] = useState(() => toDateInput(new Date()));
  const [reportFrom, setReportFrom] = useState(() => toDateInput(startOfMonth(new Date())));
  const [reportTo, setReportTo] = useState(() => toDateInput(new Date()));
  const [reportGroupBy, setReportGroupBy] = useState<'day' | 'month' | 'year'>('day');
  const [movementPurposeFilter, setMovementPurposeFilter] = useState('');
  const [movementTypeFilter, setMovementTypeFilter] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [showSalesSummary, setShowSalesSummary] = useState(false);
  const [form, setForm] = useState<MovementForm>(() => emptyMovementForm());
  const [selectedAccessory, setSelectedAccessory] = useState<AccessoryStockRow | null>(null);
  const [selectedMachine, setSelectedMachine] = useState<MachineOption | null>(null);
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerOption | null>(null);
  const [selectedEngineer, setSelectedEngineer] = useState<ApiUser | null>(null);
  const [movementValidationError, setMovementValidationError] = useState('');
  const [catalogForm, setCatalogForm] = useState<CatalogAccessoryForm | null>(null);
  const params = new URLSearchParams({ limit: '20', page: String(listPage) });
  if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim());
  const movementParams = new URLSearchParams({ limit: '100' });
  if (debouncedMovementSearch.trim()) movementParams.set('search', debouncedMovementSearch.trim());
  if (movementPurposeFilter) movementParams.set('purpose', movementPurposeFilter);
  if (movementTypeFilter) movementParams.set('type', movementTypeFilter);
  const revenueParams = new URLSearchParams({ from: revenueFrom, to: revenueTo });
  const reportParams = new URLSearchParams({ from: reportFrom, to: reportTo, groupBy: reportGroupBy });

  const stockQuery = useQuery({
    queryKey: queryKeys.accessoryInventory.stock(params.toString()),
    queryFn: async () => apiFetch<Paginated<AccessoryStockRow>>(`/accessory-inventory?${params.toString()}`),
  });

  const movementsQuery = useQuery({
    queryKey: queryKeys.accessoryInventory.movements(movementParams.toString()),
    queryFn: async () => apiFetch<Paginated<StockMovementRow>>(`/accessory-inventory/movements?${movementParams.toString()}`),
  });

  const detailParams = new URLSearchParams({ componentAccessoryId: detailAccessory?.id || '', limit: '10', page: String(detailPage) });
  const accessoryDetailQuery = useQuery({
    enabled: Boolean(detailAccessory),
    queryKey: ['accessory-inventory', 'detail', detailAccessory?.id, detailPage],
    queryFn: () => apiFetch<Paginated<StockMovementRow>>(`/accessory-inventory/movements?${detailParams.toString()}`),
  });

  const optionsQuery = useQuery({
    queryKey: queryKeys.accessoryInventory.options,
    queryFn: () => apiFetchAllPages<MachineModelOption>('/machine-models'),
  });

  const probeCatalogQuery = useQuery({
    enabled: activeTab === 'probes',
    queryKey: ['component-accessories', 'ultrasound-probes'],
    queryFn: () => apiFetchAllPages<AccessoryStockRow>('/component-accessories'),
  });

  const usedPartsSummaryQuery = useQuery({
    enabled: canManageAccessories && activeTab === 'report' && showSalesSummary,
    queryKey: ['work-operations', 'used-parts-summary', revenueParams.toString()],
    queryFn: async () => apiFetch<UsedPartsSummary>(`/work-operations/used-parts/summary?${revenueParams.toString()}`),
  });

  const movementReportQuery = useQuery({
    enabled: canManageAccessories && activeTab === 'report',
    queryKey: ['accessory-inventory', 'report', reportParams.toString()],
    queryFn: async () => apiFetch<AccessoryMovementReport>(`/accessory-inventory/report?${reportParams.toString()}`),
  });

  const createMovementMutation = useMutation({
    mutationFn: () =>
      apiFetch('/accessory-inventory/movements', {
        method: 'POST',
        body: JSON.stringify(normalizeMovementPayload(form)),
      }),
    onSuccess: async () => {
      setForm(emptyMovementForm());
      setSelectedAccessory(null);
      setSelectedMachine(null);
      setSelectedCustomer(null);
      setSelectedEngineer(null);
      setMovementValidationError('');
      setShowForm(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['accessory-inventory'] }),
        queryClient.invalidateQueries({ queryKey: ['service-tickets'] }),
        queryClient.invalidateQueries({ queryKey: ['product-catalog'] }),
      ]);
    },
  });

  const createAccessoryMutation = useMutation({
    mutationFn: (payload: ReturnType<typeof normalizeCatalogPayload>) =>
      apiFetch('/component-accessories', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: async () => {
      setCatalogForm(null);
      await refreshAccessoryData(queryClient);
    },
  });

  const updateAccessoryMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: ReturnType<typeof normalizeCatalogPayload> }) =>
      apiFetch(`/component-accessories/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: async () => {
      setCatalogForm(null);
      await refreshAccessoryData(queryClient);
    },
  });

  const deleteAccessoryMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/component-accessories/${id}`, {
        method: 'DELETE',
      }),
    onSuccess: async () => {
      await refreshAccessoryData(queryClient);
    },
  });

  const stockRows = stockQuery.data?.data ?? [];
  const movementRows = movementsQuery.data?.data ?? [];
  const machineModels = optionsQuery.data ?? [];
  const ultrasoundModels = machineModels.filter(isUltrasoundMachineModel);
  const probeRows = (probeCatalogQuery.data ?? []).filter(isProbeCatalogRow).filter((row) => {
    const query = probeSearch.trim().toLocaleLowerCase('vi');
    return !query || [row.code, row.name, row.machineModel?.code, row.machineModel?.displayName, row.machineModel?.name]
      .some((value) => value?.toLocaleLowerCase('vi').includes(query));
  });
  const usedPartsSummary = usedPartsSummaryQuery.data ?? null;
  const catalogError =
    createAccessoryMutation.error ||
    updateAccessoryMutation.error ||
    deleteAccessoryMutation.error;
  const isSavingCatalog = createAccessoryMutation.isPending || updateAccessoryMutation.isPending;
  useEffect(() => {
    const totalPages = Math.max(1, stockQuery.data?.meta.totalPages ?? 1);
    if (listPage > totalPages) setListPage(totalPages);
  }, [listPage, stockQuery.data?.meta.totalPages]);
  const totals = useMemo(
    () => ({
      accessories: stockRows.length,
      stock: stockRows.reduce((sum, row) => sum + Number(row.currentStock || 0), 0),
      value: stockRows.reduce((sum, row) => sum + Number(row.stockValue || 0), 0),
      low: stockRows.filter((row) => Number(row.currentStock || 0) <= 0).length,
    }),
    [stockRows],
  );

  function selectAccessory(accessory: AccessoryStockRow | null) {
    setSelectedAccessory(accessory);
    setForm((current) => ({
      ...current,
      componentAccessoryId: accessory?.id || '',
      unit: accessory?.unit || current.unit || 'cái',
      unitCost: Number(accessory?.unitCost || 0),
      unitPrice: Number(accessory?.salePrice || 0),
    }));
  }

  function selectMachine(machine: MachineOption | null) {
    setSelectedMachine(machine);
    if (machine?.customer) setSelectedCustomer(machine.customer);
    setForm((current) => ({
      ...current,
      machineId: machine?.id || '',
      customerId: machine?.customer?.id || current.customerId,
    }));
  }

  function openMovementForm() {
    setForm(emptyMovementForm());
    setSelectedAccessory(null);
    setSelectedMachine(null);
    setSelectedCustomer(null);
    setSelectedEngineer(null);
    setMovementValidationError('');
    setShowForm(true);
  }

  function submitMovement(event: FormEvent) {
    event.preventDefault();
    if (!form.componentAccessoryId) {
      setMovementValidationError('Vui lòng chọn phụ kiện.');
      return;
    }
    if (form.type === 'EXPORT' && form.purpose !== 'OTHER' && !form.assignedEngineerId) {
      setMovementValidationError('Vui lòng chọn kỹ sư phụ trách.');
      return;
    }
    if (form.type === 'EXPORT' && form.purpose === 'WARRANTY_REPLACEMENT' && !form.machineId) {
      setMovementValidationError('Vui lòng chọn máy được thay thế.');
      return;
    }
    setMovementValidationError('');
    createMovementMutation.mutate();
  }

  async function exportAllMovements() {
    const rows = await apiFetchAllPages<StockMovementRow>(`/accessory-inventory/movements?${movementParams.toString()}`);
    exportMovementsCsv(rows);
  }

  function openCreateAccessory() {
    setCatalogForm(emptyCatalogForm());
    setActiveTab('catalog');
  }

  function openCreateProbe() {
    setProbeError('');
    setCatalogForm({ ...emptyCatalogForm(), requiresSerial: true });
    setActiveTab('probes');
  }

  function openAccessoryDetails(accessory: AccessoryStockRow) {
    setDetailPage(1);
    setDetailAccessory(accessory);
  }

  function openEditAccessory(row: AccessoryStockRow) {
    setCatalogForm(catalogFormFromRow(row));
    setActiveTab('catalog');
  }

  function openEditProbe(row: AccessoryStockRow) {
    setProbeError('');
    setCatalogForm(catalogFormFromRow(row));
    setActiveTab('probes');
  }

  async function submitAccessory(event: FormEvent) {
    event.preventDefault();
    if (!catalogForm) return;
    if (activeTab === 'probes') {
      setSavingProbe(true);
      setProbeError('');
      try {
        const componentId = await ensureProbeComponent(catalogForm.machineModelId);
        const payload = normalizeCatalogPayload({ ...catalogForm, componentId });
        if (catalogForm.id) {
          updateAccessoryMutation.mutate({ id: catalogForm.id, payload });
        } else {
          createAccessoryMutation.mutate(payload);
        }
      } catch (err) {
        setProbeError(err instanceof Error ? err.message : 'Không lưu được model đầu dò.');
      } finally {
        setSavingProbe(false);
      }
      return;
    }
    const payload = normalizeCatalogPayload(catalogForm);
    if (catalogForm.id) {
      updateAccessoryMutation.mutate({ id: catalogForm.id, payload });
    } else {
      createAccessoryMutation.mutate(payload);
    }
  }

  function deleteAccessory(row: AccessoryStockRow, label = 'phụ kiện') {
    const ok = window.confirm(`Xóa ${label} "${row.name}"? Chỉ xóa được khi chưa được gắn vào máy và chưa có lịch sử kho, sửa chữa hoặc bảo trì.`);
    if (!ok) return;
    deleteAccessoryMutation.mutate(row.id);
  }

  function deleteProbe(row: AccessoryStockRow) {
    deleteAccessory(row, 'model đầu dò');
  }

  return (
    <PageFrame>
      <EquipmentAreaNav active="accessories" />
      <section className="grid gap-4">
        <div className="grid gap-3 min-[720px]:grid-cols-[minmax(0,1fr)_auto] min-[720px]:items-end">
          <PageTitle eyebrow="Phụ kiện" title="Quản lý linh kiện thay thế" />
          <div className="flex flex-wrap gap-2 min-[720px]:justify-end">
            <Button disabled={stockQuery.isFetching || movementsQuery.isFetching} onClick={() => void Promise.all([stockQuery.refetch(), movementsQuery.refetch()])} type="button" variant="outline">
              {stockQuery.isFetching || movementsQuery.isFetching ? <Loader2 className="spin-icon" size={16} /> : <RefreshCw size={16} />}
              Làm mới
            </Button>
            {canManageAccessories && activeTab !== 'catalog' && activeTab !== 'probes' ? (
              <Button onClick={() => { setActiveTab('stock'); openMovementForm(); }} type="button">
                <Plus size={16} />
                Tạo phiếu kho
              </Button>
            ) : null}
            {activeTab === 'history' ? (
              <Button disabled={!movementRows.length} onClick={() => void exportAllMovements()} type="button" variant="outline">
                <Download size={16} />
                Xuất lịch sử
              </Button>
            ) : null}
          </div>
        </div>

        <Card className="p-1.5">
          <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-5">
            <TabButton active={activeTab === 'catalog'} label="Danh mục phụ kiện" onClick={() => setActiveTab('catalog')} />
            <TabButton active={activeTab === 'probes'} label="Đầu dò siêu âm" onClick={() => { setProbeError(''); setActiveTab('probes'); }} />
            <TabButton active={activeTab === 'stock'} label="Tồn kho" onClick={() => setActiveTab('stock')} />
            <TabButton active={activeTab === 'history'} label="Lịch sử phát sinh" onClick={() => setActiveTab('history')} />
            {canManageAccessories ? <TabButton active={activeTab === 'report'} label="Báo cáo" onClick={() => setActiveTab('report')} /> : null}
          </div>
        </Card>

        {!canManageAccessories && activeTab === 'catalog' ? (
          <Notice message="Tài khoản hiện tại chỉ có quyền xem danh mục phụ kiện. Quyền thêm, sửa và xóa dành cho quản trị viên." />
        ) : null}

        {activeTab === 'stock' ? (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <InventoryMetric label="Mặt hàng (trang)" value={totals.accessories} />
            <InventoryMetric label="Số lượng (trang)" value={formatQuantity(totals.stock)} />
            <InventoryMetric label="Giá trị tồn (trang)" value={formatMoney(totals.value)} />
            <InventoryMetric label="Hết hàng (trang)" tone="warn" value={totals.low} />
          </div>
        ) : null}

        {createMovementMutation.error instanceof Error ? <Notice message={createMovementMutation.error.message} /> : null}
        {catalogError instanceof Error ? <Notice message={catalogError.message} /> : null}
        {stockQuery.error instanceof Error ? <Notice message={stockQuery.error.message} /> : null}
        {movementsQuery.error instanceof Error ? <Notice message={movementsQuery.error.message} /> : null}
        {usedPartsSummaryQuery.error instanceof Error ? <Notice message={usedPartsSummaryQuery.error.message} /> : null}
        {movementReportQuery.error instanceof Error ? <Notice message={movementReportQuery.error.message} /> : null}

        {activeTab === 'stock' && showForm ? (
          <div className="fixed inset-0 z-[60] grid place-items-center bg-[#182033]/45 p-3 backdrop-blur-[2px] sm:p-6" onMouseDown={(event) => { if (event.target === event.currentTarget && !createMovementMutation.isPending) setShowForm(false); }} role="presentation">
            <form aria-labelledby="accessory-movement-title" aria-modal="true" className="flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-[#e4e7ec] bg-white shadow-[0_24px_80px_rgba(15,23,42,0.24)]" onKeyDown={(event) => { if (event.key === 'Escape' && !createMovementMutation.isPending) setShowForm(false); }} onSubmit={submitMovement} role="dialog">
              <header className="flex shrink-0 items-start justify-between gap-4 border-b border-[#e8ebef] px-5 py-4 sm:px-7">
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#8b1e2d]">Kho phụ kiện</p>
                  <h2 className="mt-1 text-xl font-semibold text-[#202124]" id="accessory-movement-title">{form.type === 'IMPORT' ? 'Tạo phiếu nhập' : form.type === 'EXPORT' && form.purpose === 'SALE' ? 'Tạo phiếu xuất bán' : form.type === 'EXPORT' ? 'Tạo phiếu xuất kho' : 'Điều chỉnh tồn kho'}</h2>
                </div>
                <Button aria-label="Đóng form" disabled={createMovementMutation.isPending} onClick={() => setShowForm(false)} type="button" variant="outline"><X size={16} />Đóng</Button>
              </header>

              <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-7">
                {createMovementMutation.error instanceof Error ? <Notice message={createMovementMutation.error.message} /> : null}
                {movementValidationError ? <Notice message={movementValidationError} /> : null}
                <section className="grid gap-3">
                  <div className="flex items-center gap-2"><span className="grid size-7 place-items-center rounded-full bg-[#f8eaec] text-sm font-bold text-[#8b1e2d]">1</span><h3 className="text-sm font-semibold text-[#344054]">Thông tin phiếu</h3></div>
                  <div className="grid gap-3 md:grid-cols-3">
                    <label className={fieldLabelClass}>Loại phiếu<NativeSelect className={fieldClass} onChange={(event) => { const type = event.target.value as StockMovementType; setSelectedEngineer(null); setForm((current) => ({ ...current, type, purpose: type === 'IMPORT' ? 'PURCHASE' : 'OTHER', assignedEngineerId: '' })); }} value={form.type}>{movementTypes.map((type) => <option key={type} value={type}>{movementTypeLabel(type)}</option>)}</NativeSelect></label>
                    {form.type === 'EXPORT' ? <label className={fieldLabelClass}>Mục đích xuất<NativeSelect className={fieldClass} onChange={(event) => { setSelectedEngineer(null); setForm((current) => ({ ...current, purpose: event.target.value as StockMovementPurpose, assignedEngineerId: '' })); }} value={form.purpose}>{exportPurposes.map((purpose) => <option key={purpose} value={purpose}>{movementPurposeLabel(purpose)}</option>)}</NativeSelect></label> : null}
                    <DateInput label="Ngày phát sinh" onChange={(value) => setForm((current) => ({ ...current, occurredAt: value }))} value={form.occurredAt} />
                  </div>
                </section>

                <section className="grid gap-3 border-t border-[#e8ebef] pt-5">
                  <div className="flex items-center gap-2"><span className="grid size-7 place-items-center rounded-full bg-[#f8eaec] text-sm font-bold text-[#8b1e2d]">2</span><h3 className="text-sm font-semibold text-[#344054]">Mặt hàng và giá trị</h3></div>
                  <div className="grid min-w-0 gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                    <SearchEntityPicker<AccessoryStockRow> endpoint="/component-accessories" label="Phụ kiện" onSelect={selectAccessory} optionLabel={(item) => [item.code, item.name, item.machineModel?.displayName || item.machineModel?.name].filter(Boolean).join(' · ')} selectedLabel={(item) => [item.code, item.name].filter(Boolean).join(' · ')} placeholder="Tìm theo mã, tên hoặc model" selected={selectedAccessory} required />
                    <div className="grid gap-3 sm:grid-cols-2">
                      {form.type === 'ADJUSTMENT' ? <NumberInput label="Tăng / giảm tồn" onChange={(value) => setForm((current) => ({ ...current, quantityDelta: value }))} value={form.quantityDelta} /> : <NumberInput label="Số lượng" min={0.01} onChange={(value) => setForm((current) => ({ ...current, quantity: value }))} value={form.quantity} />}
                      <TextInput label="Đơn vị tính" onChange={(value) => setForm((current) => ({ ...current, unit: value }))} required value={form.unit} />
                    </div>
                  </div>
                  {selectedAccessory ? <div className="flex flex-wrap items-center gap-x-5 gap-y-1 rounded-lg bg-[#f8f9fb] px-3 py-2 text-sm text-[#52606d]"><span>Mã: <strong className="text-[#202124]">{selectedAccessory.code}</strong></span><span>Đơn vị: <strong className="text-[#202124]">{form.unit}</strong></span>{selectedAccessory.machineModel?.displayName || selectedAccessory.machineModel?.name ? <span>Model: <strong className="text-[#202124]">{selectedAccessory.machineModel.displayName || selectedAccessory.machineModel.name}</strong></span> : null}{stockRows.find((row) => row.id === selectedAccessory.id) ? <span>Tồn hiện tại: <strong className="text-[#202124]">{formatQuantity(Number(stockRows.find((row) => row.id === selectedAccessory.id)?.currentStock || 0))}</strong></span> : null}</div> : null}
                  <div className="grid gap-3 md:grid-cols-3">
                    <TextInput label="S/N linh kiện (nếu có)" onChange={(value) => setForm((current) => ({ ...current, serialNumber: value }))} value={form.serialNumber} />
                    {form.type === 'IMPORT' ? <NumberInput label="Giá vốn đơn vị (lô nhập)" min={0} onChange={(value) => setForm((current) => ({ ...current, unitCost: value }))} value={form.unitCost} /> : null}
                    {form.type === 'EXPORT' && form.purpose === 'SALE' ? <NumberInput label="Giá bán mỗi đơn vị" min={0} onChange={(value) => setForm((current) => ({ ...current, unitPrice: value }))} value={form.unitPrice} /> : null}
                    {form.type === 'IMPORT' ? <TextInput label="Nhà cung cấp" onChange={(value) => setForm((current) => ({ ...current, supplierName: value }))} value={form.supplierName} /> : null}
                  </div>
                  {form.type === 'EXPORT' && form.purpose === 'SALE' ? <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#eadadd] bg-[#fff8f8] px-4 py-3"><span className="text-sm text-[#52606d]">Thành tiền dự kiến</span><strong className="text-lg text-[#8b1e2d]">{formatMoney(form.quantity * form.unitPrice)}</strong></div> : null}
                  {form.type === 'IMPORT' ? <TextInput label="Số hóa đơn / chứng từ" onChange={(value) => setForm((current) => ({ ...current, externalReference: value }))} value={form.externalReference} /> : null}
                </section>

                {form.type === 'EXPORT' && form.purpose !== 'OTHER' ? <section className="grid gap-3 border-t border-[#e8ebef] pt-5">
                  <div className="flex items-center gap-2"><span className="grid size-7 place-items-center rounded-full bg-[#f8eaec] text-sm font-bold text-[#8b1e2d]">3</span><h3 className="text-sm font-semibold text-[#344054]">Người nhận và đối tượng liên quan</h3></div>
                  <div className="grid gap-3 md:grid-cols-2">
                    <SearchEntityPicker<ApiUser> endpoint="/users" queryParams="roleName=engineer&status=ACTIVE" label="Kỹ sư phụ trách" onSelect={(engineer) => { setSelectedEngineer(engineer); setForm((current) => ({ ...current, assignedEngineerId: engineer?.id || '' })); }} optionLabel={(engineer) => engineer.fullName || engineer.email || 'Kỹ sư'} placeholder="Tìm theo tên, email hoặc số điện thoại" selected={selectedEngineer} required />
                    {form.purpose === 'WARRANTY_REPLACEMENT' ? <SearchEntityPicker<MachineOption> endpoint="/machines" label="Máy được thay thế" onSelect={selectMachine} optionLabel={machineLabel} placeholder="Tìm theo mã máy, model hoặc S/N" selected={selectedMachine} required /> : null}
                    <SearchEntityPicker<CustomerOption> endpoint="/customers" label="Khách hàng" onSelect={(customer) => { setSelectedCustomer(customer); setForm((current) => ({ ...current, customerId: customer?.id || '' })); }} optionLabel={(customer) => [customer.name || customer.hospitalName, customer.hospitalName && customer.name ? customer.hospitalName : null].filter(Boolean).join(' · ')} placeholder="Tìm theo mã, tên, điện thoại" selected={selectedCustomer} />
                  </div>
                </section> : null}

                <details className="border-t border-[#e8ebef] pt-4">
                  <summary className="w-fit cursor-pointer text-sm font-semibold text-[#52666f]">Thông tin bổ sung</summary>
                  <div className="mt-3 grid gap-3 md:grid-cols-2">
                    {form.type !== 'IMPORT' ? <TextInput label="Mã đơn hàng / chứng từ" onChange={(value) => setForm((current) => ({ ...current, externalReference: value }))} value={form.externalReference} /> : null}
                    <TextInput label="Lý do" onChange={(value) => setForm((current) => ({ ...current, reason: value }))} value={form.reason} />
                    <TextInput label="Ghi chú" onChange={(value) => setForm((current) => ({ ...current, note: value }))} value={form.note} />
                  </div>
                </details>
              </div>

              <footer className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-[#e8ebef] bg-white px-5 py-4 sm:px-7">
                <p className="text-sm text-[#667085]">{form.type === 'EXPORT' && form.purpose !== 'OTHER' ? 'Kỹ sư phụ trách là thông tin bắt buộc.' : 'Kiểm tra lại mặt hàng và số lượng trước khi lưu.'}</p>
                <div className="flex gap-2"><Button disabled={createMovementMutation.isPending} onClick={() => setShowForm(false)} type="button" variant="outline">Hủy</Button><Button disabled={createMovementMutation.isPending} type="submit">{createMovementMutation.isPending ? <Loader2 className="spin-icon" size={16} /> : null}Lưu phiếu</Button></div>
              </footer>
            </form>
          </div>
        ) : null}

        {activeTab === 'stock' ? (
        <section className="grid gap-3 rounded-xl bg-white p-4 shadow-[inset_0_0_0_1px_rgba(24,24,27,0.07),0_12px_30px_rgba(24,24,27,0.05)]">
          <div className="grid gap-3 min-[900px]:grid-cols-[minmax(0,1fr)_auto] min-[900px]:items-end">
            <label className="operation-filter-field">
              <span>Tìm tồn kho</span>
              <Input onChange={(event) => { setSearch(event.target.value); setListPage(1); }} placeholder="Mã phụ kiện, tên, model..." value={search} />
            </label>
            <Button disabled={!stockRows.length} onClick={() => exportStockCsv(stockRows)} type="button" variant="outline">
              <Download size={16} />
              Xuất CSV
            </Button>
          </div>
          <div className="overflow-hidden rounded-xl border border-[#eef0f3]">
            <div className="overflow-x-auto">
              <DataTable className="responsive-data-table w-full min-w-[980px] text-left text-sm">
                <thead className="bg-[#fafafa] text-xs uppercase text-[#667085]">
                  <tr>
                    <th className="border-b border-[#eef0f3] px-4 py-3">Phụ kiện</th>
                    <th className="border-b border-[#eef0f3] px-4 py-3">Model</th>
                    <th className="border-b border-[#eef0f3] px-4 py-3">Tồn</th>
                    <th className="border-b border-[#eef0f3] px-4 py-3">Giá vốn</th>
                    <th className="border-b border-[#eef0f3] px-4 py-3">Giá bán</th>
                    <th className="border-b border-[#eef0f3] px-4 py-3">Giá trị tồn</th>
                    <th className="border-b border-[#eef0f3] px-4 py-3">Chi tiết</th>
                  </tr>
                </thead>
                <tbody>
                  {stockQuery.isLoading ? <TableMessage colSpan={7} text="Đang tải tồn kho" /> : null}
                  {!stockQuery.isLoading && !stockRows.length ? <TableMessage colSpan={7} text="Chưa có phụ kiện phù hợp." /> : null}
                  {stockRows.map((row) => (
                    <tr className="hover:bg-[#fafafa]" key={row.id}>
                      <td className="border-b border-[#f1f2f4] px-4 py-3">
                        <button className="block max-w-full truncate text-left font-semibold text-[#202124] hover:text-[#8b1e2d] hover:underline" onClick={() => openAccessoryDetails(row)} title="Xem chi tiết phụ kiện và lịch sử giá" type="button">{row.name}</button>
                        <span className="text-xs font-semibold text-[#667085]">{row.code}</span>
                      </td>
                      <td className="border-b border-[#f1f2f4] px-4 py-3">{row.machineModel?.displayName || row.machineModel?.name || '-'}</td>
                      <td className="border-b border-[#f1f2f4] px-4 py-3">
                        <span className={`rounded-lg px-2.5 py-1 text-xs font-bold ${Number(row.currentStock || 0) > 0 ? 'bg-[#eefaf3] text-[#177245]' : 'bg-[#fff5f5] text-[#b5121b]'}`}>
                          {formatQuantity(row.currentStock || 0)} {row.unit || 'cái'}
                        </span>
                      </td>
                      <td className="border-b border-[#f1f2f4] px-4 py-3">{formatMoney(Number(row.unitCost || 0))}</td>
                      <td className="border-b border-[#f1f2f4] px-4 py-3">{formatMoney(Number(row.salePrice || 0))}</td>
                      <td className="border-b border-[#f1f2f4] px-4 py-3 font-semibold text-[#202124]">{formatMoney(Number(row.stockValue || 0))}</td>
                      <td className="border-b border-[#f1f2f4] px-4 py-3"><Button onClick={() => openAccessoryDetails(row)} size="sm" type="button" variant="outline"><Eye size={14} />Xem</Button></td>
                    </tr>
                  ))}
                </tbody>
              </DataTable>
            </div>
            <InventoryPager page={stockQuery.data?.meta.page ?? listPage} pageSize={stockQuery.data?.meta.limit ?? 20} total={stockQuery.data?.meta.total ?? 0} totalPages={stockQuery.data?.meta.totalPages ?? 1} disabled={stockQuery.isFetching} onPageChange={setListPage} />
          </div>
        </section>
        ) : null}

        {activeTab === 'catalog' ? (
        <CatalogSection
          canManageAccessories={canManageAccessories}
          onCreate={openCreateAccessory}
          onDelete={deleteAccessory}
          onEdit={openEditAccessory}
          onView={openAccessoryDetails}
          rows={stockRows}
          search={search}
          setSearch={(value) => { setSearch(value); setListPage(1); }}
          stockQueryLoading={stockQuery.isLoading}
        />
        ) : null}
        {activeTab === 'catalog' ? <InventoryPager page={stockQuery.data?.meta.page ?? listPage} pageSize={stockQuery.data?.meta.limit ?? 20} total={stockQuery.data?.meta.total ?? 0} totalPages={stockQuery.data?.meta.totalPages ?? 1} disabled={stockQuery.isFetching} onPageChange={setListPage} /> : null}

        {activeTab === 'probes' ? (
          <ProbeModelManager canManage={canManageAccessories} />
        ) : null}

        {activeTab === 'history' ? (
        <section className="grid gap-3 rounded-xl bg-white p-4 shadow-[inset_0_0_0_1px_rgba(24,24,27,0.07),0_12px_30px_rgba(24,24,27,0.05)]">
          <label className="operation-filter-field">
            <span>Tìm lịch sử phát sinh</span>
            <span className="relative block min-w-0">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#8a8f99]" size={16} />
              <Input className="pl-9" onChange={(event) => setMovementSearch(event.target.value)} placeholder="Mã phiếu, S/N, máy, khách..." value={movementSearch} />
            </span>
          </label>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className={fieldLabelClass}>Loại phát sinh<NativeSelect className={fieldClass} onChange={(event) => setMovementTypeFilter(event.target.value)} value={movementTypeFilter}><option value="">Tất cả</option>{movementTypes.map((type) => <option key={type} value={type}>{movementTypeLabel(type)}</option>)}</NativeSelect></label>
            <label className={fieldLabelClass}>Mục đích<NativeSelect className={fieldClass} onChange={(event) => setMovementPurposeFilter(event.target.value)} value={movementPurposeFilter}><option value="">Tất cả</option>{['PURCHASE', ...exportPurposes].map((purpose) => <option key={purpose} value={purpose}>{movementPurposeLabel(purpose as StockMovementPurpose)}</option>)}</NativeSelect></label>
          </div>
          <div className="grid gap-2">
            {movementsQuery.isLoading ? <div className="py-10 text-center text-sm font-semibold text-[#667085]">Đang tải lịch sử kho</div> : null}
            {!movementsQuery.isLoading && !movementRows.length ? <div className="py-10 text-center text-sm font-semibold text-[#667085]">Chưa có phát sinh kho.</div> : null}
            {movementRows.map((movement) => (
              <MovementCard movement={movement} key={movement.id} />
            ))}
          </div>
        </section>
        ) : null}

        {activeTab === 'report' && canManageAccessories ? (
          <AccessoryReportSection
            from={reportFrom}
            groupBy={reportGroupBy}
            isLoading={movementReportQuery.isLoading || movementReportQuery.isFetching}
            onFromChange={setReportFrom}
            onGroupByChange={setReportGroupBy}
            onToChange={setReportTo}
            report={movementReportQuery.data}
            showSalesSummary={showSalesSummary}
            to={reportTo}
            toggleSalesSummary={() => setShowSalesSummary((value) => !value)}
            usedPartsSummary={usedPartsSummary}
            usedPartsLoading={usedPartsSummaryQuery.isFetching}
            usedPartsFrom={revenueFrom}
            usedPartsTo={revenueTo}
            onUsedPartsFromChange={setRevenueFrom}
            onUsedPartsToChange={setRevenueTo}
            onRefreshUsedParts={() => void usedPartsSummaryQuery.refetch()}
          />
        ) : null}

        {catalogForm ? (
          <CatalogAccessoryModal
            form={catalogForm}
            isSaving={isSavingCatalog || savingProbe}
            machineModels={activeTab === 'probes' ? ultrasoundModels : machineModels}
            onClose={() => setCatalogForm(null)}
            onSubmit={submitAccessory}
            probeMode={activeTab === 'probes'}
            setForm={setCatalogForm}
          />
        ) : null}
        {detailAccessory ? (
          <AccessoryDetailsModal
            accessory={detailAccessory}
            isLoading={accessoryDetailQuery.isLoading || accessoryDetailQuery.isFetching}
            error={accessoryDetailQuery.error}
            movements={accessoryDetailQuery.data?.data ?? []}
            page={accessoryDetailQuery.data?.meta.page ?? detailPage}
            pageSize={accessoryDetailQuery.data?.meta.limit ?? 10}
            total={accessoryDetailQuery.data?.meta.total ?? 0}
            totalPages={accessoryDetailQuery.data?.meta.totalPages ?? 1}
            onClose={() => setDetailAccessory(null)}
            onPageChange={setDetailPage}
          />
        ) : null}
      </section>
    </PageFrame>
  );
}

function TabButton({ active, label, onClick }: { active: boolean; label: string; onClick: () => void }) {
  return (
    <button
      aria-pressed={active}
      className={`min-h-11 rounded-md px-4 py-3 text-center text-sm font-semibold outline-none transition focus-visible:ring-[3px] focus-visible:ring-ring/35 ${active ? 'bg-primary text-primary-foreground shadow-sm' : 'bg-transparent text-[#52666f] hover:bg-accent'}`}
      onClick={onClick}
      type="button"
    >
      {label}
    </button>
  );
}

function AccessoryReportSection({
  from, groupBy, isLoading, onFromChange, onGroupByChange, onToChange, report, to,
  showSalesSummary, toggleSalesSummary, usedPartsSummary, usedPartsLoading,
  usedPartsFrom, usedPartsTo, onUsedPartsFromChange, onUsedPartsToChange, onRefreshUsedParts,
}: {
  from: string; to: string; groupBy: 'day' | 'month' | 'year'; isLoading: boolean;
  onFromChange: (value: string) => void; onToChange: (value: string) => void;
  onGroupByChange: (value: 'day' | 'month' | 'year') => void; report?: AccessoryMovementReport;
  showSalesSummary: boolean; toggleSalesSummary: () => void; usedPartsSummary: UsedPartsSummary | null;
  usedPartsLoading: boolean; usedPartsFrom: string; usedPartsTo: string;
  onUsedPartsFromChange: (value: string) => void; onUsedPartsToChange: (value: string) => void;
  onRefreshUsedParts: () => void;
}) {
  const summary = report?.summary;
  const periodQuantity = (period: AccessoryMovementReport['timeline'][number]) =>
    period.importedQuantity + period.soldQuantity + period.warrantyQuantity + period.serviceUseQuantity + period.otherExportQuantity;
  const maxQuantity = Math.max(1, ...(report?.timeline.map(periodQuantity) || []));
  return (
    <section className="grid gap-4">
      <Card className="grid gap-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div><h2 className="text-lg font-semibold text-[#202124]">Báo cáo nhập xuất phụ kiện</h2><p className="mt-1 text-sm text-[#667085]">Theo dõi số lượng, giá vốn và doanh thu trong kỳ.</p></div>
          <div className="grid w-full gap-2 sm:w-auto sm:grid-cols-[160px_160px_130px]">
            <DateInput label="Từ ngày" onChange={onFromChange} value={from} />
            <DateInput label="Đến ngày" onChange={onToChange} value={to} />
            <label className={fieldLabelClass}>Gom theo<NativeSelect className={fieldClass} onChange={(event) => onGroupByChange(event.target.value as 'day' | 'month' | 'year')} value={groupBy}><option value="day">Ngày</option><option value="month">Tháng</option><option value="year">Năm</option></NativeSelect></label>
          </div>
        </div>
        <dl className="grid gap-3 border-t border-[#eef0f3] pt-3 sm:grid-cols-3">
          <div><dt className="text-xs text-[#667085]">Doanh thu bán</dt><dd className="mt-1 font-semibold text-[#202124]">{formatMoney(summary?.salesRevenue || 0)}</dd></div>
          <div><dt className="text-xs text-[#667085]">Lãi gộp</dt><dd className="mt-1 font-semibold text-[#202124]">{formatMoney(summary?.grossProfit || 0)}</dd></div>
          <div><dt className="text-xs text-[#667085]">Tổng giá vốn nhập</dt><dd className="mt-1 font-semibold text-[#202124]">{formatMoney(summary?.importedCost || 0)}</dd></div>
        </dl>
      </Card>
      <Card className="grid gap-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="font-semibold text-[#202124]">Diễn biến theo {groupBy === 'day' ? 'ngày' : groupBy === 'month' ? 'tháng' : 'năm'}</h3><Button disabled={!report?.timeline.length} onClick={() => report && exportAccessoryReportCsv(report)} type="button" variant="outline"><Download size={16} />Xuất báo cáo CSV</Button></div>
        <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-[#667085]">
          {[['Nhập', '#87949b'], ['Bán', '#951b2b'], ['Bảo hành', '#d58b37'], ['Sửa chữa / bảo trì', '#4e8b78'], ['Khác', '#8793b0']].map(([label, color]) => <span className="inline-flex items-center gap-1.5" key={label}><i className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: color }} />{label}</span>)}
        </div>
        {isLoading ? <div className="py-8 text-center text-sm text-[#667085]">Đang tổng hợp dữ liệu…</div> : !report?.timeline.length ? <div className="rounded-xl bg-[#fafafa] p-5 text-center text-sm text-[#667085]">Không có phát sinh trong khoảng thời gian này.</div> : (
          <div className="grid gap-3">{report.timeline.map((period) => { const total = periodQuantity(period); const width = (value: number) => `${total ? Math.max(value ? 1 : 0, value / maxQuantity * 100) : 0}%`; return <div className="grid gap-1.5 sm:grid-cols-[92px_minmax(0,1fr)_165px] sm:items-center" key={period.period}>
            <strong className="text-xs font-semibold text-[#344054]">{period.period}</strong>
            <div aria-label={`${period.period}: nhập ${period.importedQuantity}, bán ${period.soldQuantity}, bảo hành ${period.warrantyQuantity}, sửa chữa bảo trì ${period.serviceUseQuantity}`} className="flex h-5 overflow-hidden rounded bg-[#f1f2f4]" role="img">
              <span title={`Nhập ${formatQuantity(period.importedQuantity)}`} style={{ background: '#87949b', width: width(period.importedQuantity) }} />
              <span title={`Bán ${formatQuantity(period.soldQuantity)}`} style={{ background: '#951b2b', width: width(period.soldQuantity) }} />
              <span title={`Bảo hành ${formatQuantity(period.warrantyQuantity)}`} style={{ background: '#d58b37', width: width(period.warrantyQuantity) }} />
              <span title={`Sửa chữa / bảo trì ${formatQuantity(period.serviceUseQuantity)}`} style={{ background: '#4e8b78', width: width(period.serviceUseQuantity) }} />
              <span title={`Khác ${formatQuantity(period.otherExportQuantity)}`} style={{ background: '#8793b0', width: width(period.otherExportQuantity) }} />
            </div>
            <span className="text-xs text-[#667085] sm:text-right">Bán {formatMoney(period.salesRevenue)} · {formatQuantity(total)} đơn vị</span>
          </div>; })}</div>
        )}
        {report?.byAccessory.length ? <div className="overflow-x-auto rounded-xl border border-[#e8ebef]"><DataTable className="w-full min-w-[720px] text-left text-sm"><thead className="bg-[#f7f7f6] text-xs uppercase text-[#667085]"><tr><th className="px-3 py-3">Phụ kiện</th><th className="px-3 py-3">Đã nhập</th><th className="px-3 py-3">Đã xuất</th><th className="px-3 py-3">Doanh thu bán</th><th className="px-3 py-3">Chi phí bảo hành</th></tr></thead><tbody>{report.byAccessory.map((item) => <tr className="border-t border-[#eef0f3]" key={item.id}><td className="px-3 py-3"><strong className="block text-[#202124]">{item.name}</strong><span className="text-xs text-[#667085]">{item.code}</span></td><td className="px-3 py-3">{formatQuantity(item.importedQuantity)} {item.unit}</td><td className="px-3 py-3">{formatQuantity(item.exportedQuantity)} {item.unit}</td><td className="px-3 py-3">{formatMoney(item.salesRevenue)}</td><td className="px-3 py-3">{formatMoney(item.warrantyCost)}</td></tr>)}</tbody></DataTable></div> : null}
      </Card>
      <Card className="grid gap-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-semibold text-[#202124]">Linh kiện đã thay theo kỹ sư</h3></div><Button onClick={toggleSalesSummary} type="button" variant="outline">{showSalesSummary ? 'Ẩn chi tiết' : 'Xem chi tiết'}</Button></div>
        {showSalesSummary ? <><div className="grid gap-2 sm:grid-cols-[160px_160px_auto]"><DateInput label="Từ ngày" onChange={onUsedPartsFromChange} value={usedPartsFrom} /><DateInput label="Đến ngày" onChange={onUsedPartsToChange} value={usedPartsTo} /><Button className="self-end" disabled={usedPartsLoading} onClick={onRefreshUsedParts} type="button" variant="outline">{usedPartsLoading ? <Loader2 className="spin-icon" size={16} /> : <RefreshCw size={16} />}Cập nhật</Button></div><div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4"><InventoryMetric label="Linh kiện đã thay" value={formatQuantity(usedPartsSummary?.totals.parts ?? 0)} /><InventoryMetric label="Doanh thu" value={formatMoney(usedPartsSummary?.totals.totalRevenue ?? 0)} /><InventoryMetric label="Giá vốn" value={formatMoney(usedPartsSummary?.totals.totalCost ?? 0)} /><InventoryMetric label="Lãi gộp" value={formatMoney(usedPartsSummary?.totals.grossProfit ?? 0)} /></div>{usedPartsSummary?.byEngineer.length ? <div className="overflow-x-auto rounded-xl border border-[#e8ebef]"><DataTable className="w-full min-w-[620px] text-left text-sm"><thead className="bg-[#f7f7f6] text-xs uppercase text-[#667085]"><tr><th className="px-3 py-3">Kỹ sư</th><th className="px-3 py-3">Số lượng</th><th className="px-3 py-3">Doanh thu</th><th className="px-3 py-3">Giá vốn</th><th className="px-3 py-3">Lãi gộp</th></tr></thead><tbody>{usedPartsSummary.byEngineer.map((engineer) => <tr className="border-t border-[#eef0f3]" key={engineer.engineerId}><td className="px-3 py-3 font-semibold">{engineer.engineerName}</td><td className="px-3 py-3">{formatQuantity(engineer.quantity)}</td><td className="px-3 py-3">{formatMoney(engineer.totalRevenue)}</td><td className="px-3 py-3">{formatMoney(engineer.totalCost)}</td><td className="px-3 py-3">{formatMoney(engineer.grossProfit)}</td></tr>)}</tbody></DataTable></div> : <div className="text-sm text-[#667085]">Chưa có dữ liệu linh kiện thay trong kỳ.</div>}</> : null}
      </Card>
    </section>
  );
}

function InventoryPager({ page, pageSize, total, totalPages, disabled, onPageChange }: { page: number; pageSize: number; total: number; totalPages: number; disabled: boolean; onPageChange: (page: number) => void }) {
  return <PaginationBar count={total} itemLabel="phụ kiện" loading={disabled} onPageChange={onPageChange} page={page} pageSize={pageSize} totalPages={totalPages} />;
}

function AccessoryDetailsModal({ accessory, isLoading, error, movements, page, pageSize, total, totalPages, onClose, onPageChange }: {
  accessory: AccessoryStockRow;
  isLoading: boolean;
  error: unknown;
  movements: StockMovementRow[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  onClose: () => void;
  onPageChange: (page: number) => void;
}) {
  return (
    <div className="fixed inset-0 z-[70] grid place-items-center bg-[#182033]/45 p-3 backdrop-blur-[2px] sm:p-6" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }} role="presentation">
      <section aria-labelledby="accessory-details-title" aria-modal="true" className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-[#e4e7ec] bg-white shadow-[0_24px_80px_rgba(15,23,42,0.24)]" onKeyDown={(event) => { if (event.key === 'Escape') onClose(); }} role="dialog" tabIndex={-1}>
        <header className="flex items-start justify-between gap-4 border-b border-[#e8ebef] px-5 py-4 sm:px-6">
          <div className="min-w-0"><p className="text-xs font-semibold uppercase tracking-wide text-[#8b1e2d]">Chi tiết phụ kiện</p><h2 className="mt-1 truncate text-xl font-semibold text-[#202124]" id="accessory-details-title">{accessory.name}</h2><p className="mt-1 text-sm text-[#667085]">{accessory.code} · {accessory.machineModel?.displayName || accessory.machineModel?.name || 'Chưa gắn model'}</p></div>
          <Button aria-label="Đóng chi tiết" onClick={onClose} type="button" variant="outline"><X size={16} />Đóng</Button>
        </header>
        <div className="grid gap-3 overflow-y-auto p-5 sm:p-6">
          <dl className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg bg-[#f7f8fa] p-3"><dt className="text-xs text-[#667085]">Tồn hiện tại</dt><dd className="mt-1 font-semibold text-[#202124]">{formatQuantity(Number(accessory.currentStock || 0))} {accessory.unit || 'cái'}</dd></div>
            <div className="rounded-lg bg-[#f7f8fa] p-3"><dt className="text-xs text-[#667085]">Giá vốn bình quân hiện tại</dt><dd className="mt-1 font-semibold text-[#202124]">{formatMoney(Number(accessory.unitCost || 0))}</dd></div>
            <div className="rounded-lg bg-[#f7f8fa] p-3"><dt className="text-xs text-[#667085]">Giá trị tồn kho</dt><dd className="mt-1 font-semibold text-[#202124]">{formatMoney(Number(accessory.stockValue || 0))}</dd></div>
          </dl>
          <div className="flex flex-wrap items-end justify-between gap-2"><div><h3 className="font-semibold text-[#202124]">Lịch sử nhập xuất và giá theo từng phiếu</h3></div><span className="text-xs text-[#667085]">Đơn giá và thành tiền được lưu riêng cho mỗi lần phát sinh</span></div>
          {error instanceof Error ? <Notice message={error.message} /> : null}
          <div className="overflow-x-auto rounded-lg border border-[#e8ebef]">
            <DataTable className="w-full min-w-[860px] text-left text-sm">
              <thead className="bg-[#f7f8fa] text-xs uppercase text-[#667085]"><tr><th className="px-3 py-3">Ngày</th><th className="px-3 py-3">Loại phiếu</th><th className="px-3 py-3">Số lượng</th><th className="px-3 py-3">Đơn giá vốn</th><th className="px-3 py-3">Thành tiền vốn</th><th className="px-3 py-3">Nhà cung cấp</th><th className="px-3 py-3">Chứng từ</th></tr></thead>
              <tbody>
                {isLoading ? <TableMessage colSpan={7} text="Đang tải lịch sử giá" /> : null}
                {!isLoading && !movements.length ? <TableMessage colSpan={7} text="Chưa có lịch sử nhập xuất cho phụ kiện này." /> : null}
                {movements.map((movement) => <tr className="border-t border-[#eef0f3]" key={movement.id}>
                  <td className="whitespace-nowrap px-3 py-3">{formatDate(movement.occurredAt)}</td>
                  <td className="px-3 py-3"><span className={`whitespace-nowrap rounded-md px-2 py-1 text-xs font-semibold ${movement.type === 'IMPORT' ? 'bg-[#eefaf3] text-[#177245]' : movement.type === 'EXPORT' ? 'bg-[#fff5f5] text-[#b5121b]' : 'bg-[#f3f4f6] text-[#52606d]'}`}>{movementTypeLabel(movement.type)}</span></td>
                  <td className="whitespace-nowrap px-3 py-3">{Number(movement.quantityDelta) > 0 ? '+' : ''}{formatQuantity(Number(movement.quantityDelta))} {movement.unit || accessory.unit || 'cái'}</td>
                  <td className="whitespace-nowrap px-3 py-3">{formatMoney(Number(movement.unitCost || 0))}</td>
                  <td className="whitespace-nowrap px-3 py-3 font-semibold">{formatMoney(Number(movement.totalCost || 0))}</td>
                  <td className="max-w-48 truncate px-3 py-3" title={movement.supplierName || ''}>{movement.supplierName || '—'}</td>
                  <td className="max-w-48 truncate px-3 py-3" title={movement.externalReference || ''}>{movement.externalReference || '—'}</td>
                </tr>)}
              </tbody>
            </DataTable>
          </div>
          <InventoryPager page={page} pageSize={pageSize} total={total} totalPages={totalPages} disabled={isLoading} onPageChange={onPageChange} />
        </div>
      </section>
    </div>
  );
}

function ProbeManagementSection({
  canManage,
  isLoading,
  onCreate,
  onDelete,
  onEdit,
  rows,
  search,
  setSearch,
}: {
  canManage: boolean;
  isLoading: boolean;
  onCreate: () => void;
  onDelete: (row: AccessoryStockRow) => void;
  onEdit: (row: AccessoryStockRow) => void;
  rows: AccessoryStockRow[];
  search: string;
  setSearch: (value: string) => void;
}) {
  return (
    <section className="grid gap-4 rounded-xl border border-[#e8ebef] bg-white p-4 shadow-[0_12px_30px_rgba(24,24,27,0.035)] sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-lg bg-[#f8e9eb] text-[#8b1e2d]"><Waves size={19} /></span>
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-[#202124]">Quản lý model đầu dò</h2>
            <p className="mt-0.5 text-sm text-[#667085]">Danh mục theo model máy siêu âm</p>
          </div>
        </div>
        {canManage ? <Button onClick={onCreate} type="button"><Plus size={16} />Thêm model đầu dò</Button> : null}
      </div>
      <SearchField ariaLabel="Tìm model đầu dò" className="w-full max-w-xl" onChange={setSearch} onClear={() => setSearch('')} placeholder="Tìm mã đầu dò, tên hoặc model máy" value={search} />
      {isLoading ? <div className="rounded-lg border border-dashed border-[#d9dee5] px-4 py-10 text-center text-sm text-[#667085]">Đang tải danh sách đầu dò…</div> : null}
      {!isLoading && rows.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[#d9dee5] px-4 py-10 text-center">
          <p className="font-semibold text-[#344054]">{search ? 'Không tìm thấy model đầu dò' : 'Chưa có model đầu dò'}</p>
          {canManage && !search ? <Button className="mt-3" onClick={onCreate} type="button" variant="outline"><Plus size={16} />Thêm model đầu dò</Button> : null}
        </div>
      ) : null}
      {!isLoading && rows.length ? (
        <div className="overflow-x-auto rounded-lg border border-[#e8ebef]">
          <DataTable className="w-full min-w-[720px] text-left text-sm">
            <thead className="bg-[#f8f8f7] text-xs font-semibold uppercase tracking-wide text-[#667085]"><tr><th className="px-4 py-3">Mã đầu dò</th><th className="px-4 py-3">Tên / loại đầu dò</th><th className="px-4 py-3">Model máy siêu âm</th><th className="px-4 py-3">Trạng thái</th><th className="px-4 py-3 text-right">Thao tác</th></tr></thead>
            <tbody>{rows.map((row) => <tr className="border-t border-[#eef0f3]" key={row.id}>
              <td className="px-4 py-3 font-semibold text-[#202124]">{row.code}</td>
              <td className="px-4 py-3">{row.name}</td>
              <td className="px-4 py-3">{modelLabel(row.machineModel)}</td>
              <td className="px-4 py-3"><Badge variant={row.status === 'INACTIVE' ? 'secondary' : 'outline'}>{row.status === 'INACTIVE' ? 'Ngừng dùng' : 'Đang dùng'}</Badge></td>
              <td className="px-4 py-3"><div className="flex justify-end gap-2">
                {canManage ? <><Button aria-label={`Sửa model đầu dò ${row.code}`} onClick={() => onEdit(row)} size="sm" type="button" variant="outline"><PenLine size={14} />Sửa</Button><Button aria-label={`Xóa model đầu dò ${row.code}`} onClick={() => onDelete(row)} size="sm" type="button" variant="destructive"><Trash2 size={14} />Xóa</Button></> : <Badge variant="outline">Chỉ xem</Badge>}
              </div></td>
            </tr>)}</tbody>
          </DataTable>
        </div>
      ) : null}
    </section>
  );
}

function CatalogSection({
  canManageAccessories,
  onCreate,
  onDelete,
  onEdit,
  onView,
  rows,
  search,
  setSearch,
  stockQueryLoading,
}: {
  canManageAccessories: boolean;
  onCreate: () => void;
  onDelete: (row: AccessoryStockRow) => void;
  onEdit: (row: AccessoryStockRow) => void;
  onView: (row: AccessoryStockRow) => void;
  rows: AccessoryStockRow[];
  search: string;
  setSearch: (value: string) => void;
  stockQueryLoading: boolean;
}) {
  return (
    <section className="grid gap-4 rounded-xl border border-[#e8ebef] bg-white p-4 shadow-[0_12px_30px_rgba(24,24,27,0.035)] sm:p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-[#202124]">Danh mục phụ kiện</h2>
        </div>
        {canManageAccessories ? (
          <Button onClick={onCreate} type="button"><Plus size={16} />Thêm phụ kiện</Button>
        ) : null}
      </div>
      <SearchField ariaLabel="Tìm phụ kiện" className="w-full max-w-xl" onChange={setSearch} onClear={() => setSearch('')} placeholder="Tìm theo mã, tên hoặc model" value={search} />
      {stockQueryLoading ? (
        <div className="rounded-2xl border border-dashed border-[#d9dee5] px-4 py-12 text-center text-sm text-[#667085]">Đang tải danh mục…</div>
      ) : !rows.length ? (
        <div className="rounded-2xl border border-dashed border-[#d9dee5] px-4 py-12 text-center">
          <p className="font-semibold text-[#344054]">{search ? 'Không tìm thấy phụ kiện phù hợp' : 'Danh mục chưa có phụ kiện'}</p>
          {canManageAccessories && !search ? <Button className="mt-4" onClick={onCreate} type="button" variant="outline"><Plus size={16} />Thêm phụ kiện đầu tiên</Button> : null}
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
          {rows.map((row) => {
            const stock = Number(row.currentStock || 0);
            return (
              <article className="grid min-w-0 gap-4 rounded-2xl border border-[#e8ebef] bg-[#fff] p-4 transition-colors hover:border-[#cad5df]" key={row.id}>
                <div className="flex min-w-0 items-start justify-between gap-3">
                  <div className="min-w-0">
                    <button className="break-words text-left font-semibold leading-5 text-[#202124] hover:text-[#8b1e2d] hover:underline" onClick={() => onView(row)} title="Xem chi tiết phụ kiện và lịch sử giá" type="button">{row.name}</button>
                    <p className="mt-1 truncate text-xs font-medium tracking-wide text-[#667085]">{row.code}</p>
                  </div>
                  <Badge className="shrink-0" variant={row.status === 'INACTIVE' ? 'secondary' : 'outline'}>{row.status === 'INACTIVE' ? 'Ngừng dùng' : 'Đang dùng'}</Badge>
                </div>
                <div className="grid gap-1 border-t border-[#f0f1f3] pt-3 text-sm">
                  <span className="text-xs font-medium uppercase tracking-wide text-[#8a8f99]">Model máy</span>
                  <span className="break-words font-medium text-[#344054]">{modelLabel(row.machineModel)}</span>
                </div>
                <div className="grid grid-cols-2 gap-3 rounded-xl bg-[#f7f8fa] p-3">
                  <div><span className="block text-xs text-[#667085]">Tồn kho</span><strong className={`mt-1 block ${stock > 0 ? 'text-[#177245]' : 'text-[#b5121b]'}`}>{formatQuantity(stock)} {row.unit || 'cái'}</strong></div>
                  <div><span className="block text-xs text-[#667085]">Đơn vị chuẩn</span><strong className="mt-1 block text-[#344054]">{formatQuantity(Number(row.quantity || 1))} {row.unit || 'cái'}</strong></div>
                </div>
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div className="text-xs leading-5 text-[#667085]">Giá vốn {formatMoney(Number(row.unitCost || 0))}<br />Giá bán {formatMoney(Number(row.salePrice || 0))}</div>
                  <div className="flex flex-wrap gap-2">
                    <Button onClick={() => onView(row)} size="sm" type="button" variant="outline"><Eye size={14} />Chi tiết</Button>
                    {canManageAccessories ? <>
                    <Button aria-label={`Sửa ${row.name}`} onClick={() => onEdit(row)} size="sm" type="button" variant="outline"><PenLine size={14} />Sửa</Button>
                    <Button aria-label={`Xóa ${row.name}`} onClick={() => onDelete(row)} size="sm" type="button" variant="destructive"><Trash2 size={14} />Xóa</Button>
                    </> : null}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

function modelLabel(model?: MachineModelOption | null) {
  return [model?.code, model?.displayName || model?.name].filter(Boolean).join(' - ') || 'Chưa chọn model';
}

function CatalogAccessoryModal({
  form,
  isSaving,
  machineModels,
  onClose,
  onSubmit,
  probeMode = false,
  setForm,
}: {
  form: CatalogAccessoryForm;
  isSaving: boolean;
  machineModels: MachineModelOption[];
  onClose: () => void;
  onSubmit: (event: FormEvent) => void;
  probeMode?: boolean;
  setForm: Dispatch<SetStateAction<CatalogAccessoryForm | null>>;
}) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-[#111827]/35 px-4 py-6" onClick={onClose}>
      <form className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-lg border border-border bg-card p-5 text-card-foreground shadow-[0_24px_80px_rgba(15,23,42,0.24)]" onClick={(event) => event.stopPropagation()} onSubmit={onSubmit}>
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold text-[#202124]">{probeMode ? (form.id ? 'Sửa model đầu dò' : 'Thêm model đầu dò') : (form.id ? 'Sửa phụ kiện' : 'Thêm phụ kiện')}</h2>
          </div>
          <Button onClick={onClose} type="button" title="Đóng" variant="outline">
            <X size={16} />
            Đóng
          </Button>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <label className={fieldLabelClass}>
            {probeMode ? 'Model máy siêu âm' : 'Model máy'}
            <NativeSelect className={fieldClass} onChange={(event) => setForm((current) => current ? { ...current, machineModelId: event.target.value } : current)} required value={form.machineModelId}>
              <option value="">Chọn model</option>
              {machineModels.map((model) => (
                <option key={model.id} value={model.id}>{[model.code, model.displayName || model.name].filter(Boolean).join(' - ')}</option>
              ))}
            </NativeSelect>
          </label>
          <TextInput label={probeMode ? 'Mã đầu dò' : 'Mã phụ kiện'} onChange={(value) => setForm((current) => current ? { ...current, code: value } : current)} value={form.code} />
          <TextInput label={probeMode ? 'Tên / loại đầu dò' : 'Tên phụ kiện'} onChange={(value) => setForm((current) => current ? { ...current, name: value } : current)} required value={form.name} />
          <UnitSelect label="Đơn vị tính" onChange={(value) => setForm((current) => current ? { ...current, unit: value } : current)} value={form.unit} />
          <NumberInput label="Số lượng chuẩn" min={1} onChange={(value) => setForm((current) => current ? { ...current, quantity: value } : current)} value={form.quantity} />
          <NumberInput label="Giá vốn" min={0} onChange={(value) => setForm((current) => current ? { ...current, unitCost: value } : current)} value={form.unitCost} />
          <NumberInput label="Giá bán" min={0} onChange={(value) => setForm((current) => current ? { ...current, salePrice: value } : current)} value={form.salePrice} />
          <label className={fieldLabelClass}>
            Trạng thái
            <NativeSelect className={fieldClass} onChange={(event) => setForm((current) => current ? { ...current, status: event.target.value as CatalogAccessoryForm['status'] } : current)} value={form.status}>
              <option value="ACTIVE">Đang dùng</option>
              <option value="INACTIVE">Ngưng dùng</option>
            </NativeSelect>
          </label>
          <label className="flex min-h-11 items-center gap-3 rounded-xl border border-[#d7dce5] bg-white px-3 text-sm font-semibold text-[#3f4654]">
            <Input checked={form.requiresSerial} className="h-4 w-4 accent-[#3e8375]" onChange={(event) => setForm((current) => current ? { ...current, requiresSerial: event.target.checked } : current)} type="checkbox" />
            Ghi nhận S/N khi có
          </label>
          <TextInput label="Ghi chú" onChange={(value) => setForm((current) => current ? { ...current, description: value } : current)} value={form.description} wide />
        </div>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Button onClick={onClose} type="button" variant="outline">Hủy</Button>
          <Button disabled={isSaving} type="submit">
            {isSaving ? <Loader2 className="spin-icon" size={16} /> : null}
            {probeMode ? 'Lưu model đầu dò' : 'Lưu phụ kiện'}
          </Button>
        </div>
      </form>
    </div>
  );
}

function SearchEntityPicker<T extends { id: string }>({
  endpoint,
  label,
  onSelect,
  optionLabel,
  selectedLabel,
  placeholder,
  queryParams = '',
  required = false,
  selected,
}: {
  endpoint: string;
  label: string;
  onSelect: (item: T | null) => void;
  optionLabel: (item: T) => string;
  selectedLabel?: (item: T) => string;
  placeholder: string;
  queryParams?: string;
  required?: boolean;
  selected: T | null;
}) {
  const inputId = useId();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 250);
  const params = new URLSearchParams(queryParams);
  params.set('limit', '20');
  params.set('page', '1');
  if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim());
  const optionsQuery = useQuery({
    enabled: open,
    queryKey: ['accessory-inventory', 'picker', endpoint, params.toString()],
    queryFn: async () => {
      const result = await apiFetch<Paginated<T> | T[]>(`${endpoint}?${params.toString()}`);
      return Array.isArray(result) ? result : result.data;
    },
  });

  function choose(item: T | null) {
    onSelect(item);
    setSearch('');
    setOpen(false);
  }

  return (
    <div className={`${fieldLabelClass} min-w-0`}>
      <span>{label}{required ? <span className="ml-1 text-[#b42318]" aria-hidden="true">*</span> : null}</span>
      <div className="relative">
        <div className={`flex min-h-10 items-center gap-2 rounded-md border bg-white px-3 py-1.5 text-sm font-medium shadow-sm transition focus-within:ring-2 focus-within:ring-ring/30 ${open ? 'border-[#8b1e2d]' : 'border-input'}`}>
          {open ? (
            <>
              <Search className="shrink-0 text-[#667085]" size={16} aria-hidden="true" />
              <Input autoComplete="new-password" autoCorrect="off" autoFocus aria-autocomplete="list" aria-controls={`${inputId}-options`} aria-expanded="true" aria-label={`Tìm ${label.toLowerCase()}`} className="h-7 min-w-0 flex-1 bg-transparent outline-none placeholder:font-normal placeholder:text-[#98a2b3]" id={inputId} name={`entity-search-${inputId}`} onChange={(event) => setSearch(event.target.value)} onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setOpen(false); } }} placeholder={placeholder} role="combobox" spellCheck={false} value={search} />
              <button aria-label="Đóng danh sách" className="grid size-7 shrink-0 place-items-center rounded text-[#667085] hover:bg-[#f2f4f7]" onClick={() => setOpen(false)} type="button"><X size={15} /></button>
            </>
          ) : (
            <>
              <button aria-expanded="false" className={`min-w-0 flex-1 truncate text-left ${selected ? 'text-[#202124]' : 'font-normal text-[#667085]'}`} onClick={() => setOpen(true)} title={selected ? optionLabel(selected) : undefined} type="button">{selected ? selectedLabel?.(selected) || optionLabel(selected) : placeholder}</button>
              {selected ? <button aria-label={`Xóa ${label.toLowerCase()}`} className="grid size-7 shrink-0 place-items-center rounded text-[#667085] hover:bg-[#f2f4f7]" onClick={() => choose(null)} type="button"><X size={15} /></button> : <Search className="shrink-0 text-[#667085]" size={16} aria-hidden="true" />}
            </>
          )}
        </div>
        {open ? (
          <div className="absolute left-0 right-0 top-full z-[80] mt-1 max-h-64 overflow-y-auto rounded-lg border border-[#d0d5dd] bg-white py-1 shadow-xl" id={`${inputId}-options`} role="listbox" aria-label={`${label} tìm kiếm`}>
            {optionsQuery.isLoading ? <p className="px-3 py-3 text-sm font-normal text-[#667085]">Đang tìm…</p> : null}
            {optionsQuery.error instanceof Error ? <p className="px-3 py-3 text-sm font-normal text-[#b42318]">{optionsQuery.error.message}</p> : null}
            {!optionsQuery.isLoading && !optionsQuery.error && !optionsQuery.data?.length ? <p className="px-3 py-3 text-sm font-normal text-[#667085]">Không tìm thấy kết quả.</p> : null}
            {optionsQuery.data?.map((item) => (
              <button aria-selected={selected?.id === item.id} className="block w-full px-3 py-2.5 text-left text-sm font-medium text-[#344054] hover:bg-[#f8eaec] focus:bg-[#f8eaec] focus:outline-none" key={item.id} onClick={() => choose(item)} role="option" type="button">
                <span className="block truncate">{optionLabel(item)}</span>
              </button>
            ))}
            {optionsQuery.data && optionsQuery.data.length === 20 ? <p className="border-t border-[#eef0f3] px-3 py-2 text-xs font-normal text-[#667085]">Hiển thị 20 kết quả đầu. Nhập thêm từ khóa để thu hẹp.</p> : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function MovementCard({ movement }: { movement: StockMovementRow }) {
  const quantity = Number(movement.quantityDelta || 0);
  return (
    <article className="grid gap-3 rounded-xl bg-[#fafafa] p-4 shadow-[inset_0_0_0_1px_rgba(24,24,27,0.06)] min-[980px]:grid-cols-[minmax(0,1fr)_180px_220px] min-[980px]:items-center">
      <div className="min-w-0">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <span className={`rounded-lg px-2.5 py-1 text-xs font-bold ${movementTypeTone(movement.type)}`}>{movementTypeLabel(movement.type)}</span>
          <span className="rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-[#52666f]">{movementPurposeLabel(movement.purpose || (movement.type === 'IMPORT' ? 'PURCHASE' : 'OTHER'))}</span>
          <span className="text-xs font-semibold text-[#667085]">{movement.code}</span>
        </div>
        <h3 className="truncate text-base font-semibold text-[#202124]">{movement.componentAccessory?.name || 'Phụ kiện'}</h3>
        <p className="mt-1 text-sm font-medium text-[#667085]">
          {[movement.componentAccessory?.code, movement.componentAccessory?.machineModel?.displayName || movement.componentAccessory?.machineModel?.name, movement.serialNumber ? `S/N ${movement.serialNumber}` : ''].filter(Boolean).join(' - ')}
        </p>
        <p className="mt-1 text-sm text-[#667085]">{movement.reason || movement.note || '-'}</p>
      </div>
      <div className="grid gap-1 text-sm text-[#667085]">
        <span>Ngày: <strong className="text-[#202124]">{formatDate(movement.occurredAt)}</strong></span>
        <span>Số lượng: <strong className={quantity < 0 ? 'text-[#b5121b]' : 'text-[#177245]'}>{quantity > 0 ? '+' : ''}{formatQuantity(quantity)} {movement.unit || ''}</strong></span>
        <span>Giá vốn: <strong className="text-[#202124]">{formatMoney(Number(movement.totalCost || 0))}</strong></span>
        <span>Thành tiền: <strong className="text-[#202124]">{formatMoney(Number(movement.totalPrice || 0))}</strong></span>
      </div>
      <div className="grid gap-1 text-sm text-[#667085]">
        <span>Máy: <strong className="text-[#202124]">{movement.machine ? machineLabel(movement.machine) : '-'}</strong></span>
        <span>Khách: <strong className="text-[#202124]">{movement.customer ? customerLabel(movement.customer) : '-'}</strong></span>
        <span>Phiếu: <strong className="text-[#202124]">{movementSourceLabel(movement)}</strong></span>
        <span>Kỹ sư: <strong className="text-[#202124]">{movement.assignedEngineer?.fullName || '-'}</strong></span>
      </div>
    </article>
  );
}

function InventoryMetric({ label, tone = 'neutral', value }: { label: string; tone?: 'neutral' | 'warn'; value: number | string }) {
  return (
    <div className={`rounded-xl border p-4 ${tone === 'warn' ? 'border-[#f2d5d8] bg-[#fff8f8]' : 'border-[#e4e4e7] bg-white'}`}>
      <span className="text-xs font-semibold text-[#667085]">{label}</span>
      <strong className="mt-1 block text-2xl leading-none text-[#202124]">{value}</strong>
    </div>
  );
}

function TextInput({ label, onChange, required, value, wide }: { label: string; onChange: (value: string) => void; required?: boolean; value: string; wide?: boolean }) {
  return (
    <label className={`${fieldLabelClass} ${wide ? 'md:col-span-2' : ''}`}>
      {label}
      <Input onChange={(event) => onChange(event.target.value)} required={required} value={value} />
    </label>
  );
}

function NumberInput({ label, min, onChange, value }: { label: string; min?: number; onChange: (value: number) => void; value: number }) {
  return (
    <label className={fieldLabelClass}>
      {label}
      <Input min={min} onChange={(event) => onChange(Number(event.target.value))} step={0.01} type="number" value={value} />
    </label>
  );
}

function UnitSelect({ label, onChange, value }: { label: string; onChange: (value: string) => void; value: string }) {
  return (
    <label className={fieldLabelClass}>
      {label}
      <NativeSelect className={fieldClass} onChange={(event) => onChange(event.target.value)} value={value || 'cái'}>
        {accessoryUnits.map((unit) => (
          <option key={unit} value={unit}>{unit}</option>
        ))}
      </NativeSelect>
    </label>
  );
}

function TableMessage({ colSpan, text }: { colSpan: number; text: string }) {
  return (
    <tr>
      <td className="px-4 py-8 text-center text-sm font-semibold text-[#667085]" colSpan={colSpan}>
        {text}
      </td>
    </tr>
  );
}

function emptyMovementForm(): MovementForm {
  return {
    componentAccessoryId: '',
    customerId: '',
    machineId: '',
    note: '',
    externalReference: '',
    assignedEngineerId: '',
    occurredAt: toDateInput(new Date()),
    purpose: 'PURCHASE',
    quantity: 1,
    quantityDelta: 0,
    reason: '',
    serialNumber: '',
    supplierName: '',
    type: 'IMPORT',
    unit: 'cái',
    unitCost: 0,
    unitPrice: 0,
  };
}

function normalizeMovementPayload(form: MovementForm) {
  return Object.fromEntries(
    Object.entries({
      componentAccessoryId: form.componentAccessoryId,
      customerId: form.customerId || undefined,
      externalReference: form.externalReference.trim() || undefined,
      assignedEngineerId: form.assignedEngineerId || undefined,
      machineId: form.machineId || undefined,
      note: form.note.trim() || undefined,
      purpose: form.purpose,
      occurredAt: form.occurredAt,
      quantity: form.type === 'ADJUSTMENT' ? undefined : Number(form.quantity || 0),
      quantityDelta: form.type === 'ADJUSTMENT' ? Number(form.quantityDelta || 0) : undefined,
      reason: form.reason.trim() || undefined,
      serialNumber: form.serialNumber.trim() || undefined,
      supplierName: form.supplierName.trim() || undefined,
      type: form.type,
      unit: form.unit.trim() || 'cái',
      unitCost: Number(form.unitCost || 0),
      unitPrice: Number(form.unitPrice || 0),
    }).filter(([, value]) => value !== undefined && value !== ''),
  );
}

function emptyCatalogForm(): CatalogAccessoryForm {
  return {
    code: '',
    componentId: '',
    description: '',
    machineModelId: '',
    name: '',
    quantity: 1,
    requiresSerial: true,
    salePrice: 0,
    sortOrder: 0,
    status: 'ACTIVE',
    unit: 'cái',
    unitCost: 0,
  };
}

function catalogFormFromRow(row: AccessoryStockRow): CatalogAccessoryForm {
  return {
    id: row.id,
    componentId: row.component?.id || '',
    code: row.code || '',
    description: row.description || '',
    machineModelId: row.machineModel?.id || '',
    name: row.name || '',
    quantity: Number(row.quantity || 1),
    requiresSerial: row.requiresSerial ?? true,
    salePrice: Number(row.salePrice || 0),
    sortOrder: Number(row.sortOrder || 0),
    status: row.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
    unit: row.unit || 'cái',
    unitCost: Number(row.unitCost || 0),
  };
}

function normalizeCatalogPayload(form: CatalogAccessoryForm) {
  return Object.fromEntries(
    Object.entries({
      code: form.code.trim() || undefined,
      componentId: form.componentId || null,
      description: form.description.trim() || null,
      machineModelId: form.machineModelId,
      name: form.name.trim(),
      quantity: Number(form.quantity || 1),
      requiresSerial: form.requiresSerial,
      salePrice: Number(form.salePrice || 0),
      sortOrder: Number(form.sortOrder || 0),
      status: form.status,
      unit: form.unit.trim() || 'cái',
      unitCost: Number(form.unitCost || 0),
    }).filter(([, value]) => value !== undefined && value !== ''),
  );
}

function isProbeCatalogRow(row: AccessoryStockRow) {
  const componentName = row.component?.name?.toLocaleLowerCase('vi') || '';
  return componentName.includes('đầu dò') || componentName.includes('probe');
}

async function ensureProbeComponent(machineModelId: string) {
  if (!machineModelId) throw new Error('Vui lòng chọn model máy siêu âm.');

  const components = await apiFetchAllPages<MachineComponentOption>(`/machine-components?machineModelId=${encodeURIComponent(machineModelId)}`);
  const existing = components.find((component) => {
    const name = component.name.toLocaleLowerCase('vi');
    return name.includes('đầu dò') || name.includes('probe');
  });
  if (existing) return existing.id;

  const usedCodes = new Set(components.map((component) => component.code.toLocaleUpperCase('vi')));
  let suffix = 1;
  let code = 'ULTRASOUND_PROBE';
  while (usedCodes.has(code)) {
    suffix += 1;
    code = `ULTRASOUND_PROBE_${suffix}`;
  }

  const created = await apiFetch<MachineComponentOption>('/machine-components', {
    method: 'POST',
    body: JSON.stringify({ machineModelId, code, name: 'Đầu dò siêu âm' }),
  });
  return created.id;
}

async function refreshAccessoryData(queryClient: QueryClient) {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ['accessory-inventory'] }),
    queryClient.invalidateQueries({ queryKey: ['component-accessories'] }),
    queryClient.invalidateQueries({ queryKey: ['machine-components'] }),
    queryClient.invalidateQueries({ queryKey: ['product-catalog'] }),
  ]);
}

type ProbeModelRow = { id: string; code: string; name: string; probeName?: string | null; description?: string | null; status: 'ACTIVE' | 'INACTIVE'; sortOrder: number };

function ProbeModelManager({ canManage }: { canManage: boolean }) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<ProbeModelRow | null>(null);
  const [form, setForm] = useState({ code: '', name: '', probeName: '', description: '' });
  const modelsQuery = useQuery({
    queryKey: ['ultrasound-probe-models', search],
    queryFn: () => apiFetch<ProbeModelRow[]>(`/ultrasound-probe-models?search=${encodeURIComponent(search)}`),
  });
  const saveMutation = useMutation({
    mutationFn: () => apiFetch(`/ultrasound-probe-models${editing ? `/${editing.id}` : ''}`, {
      method: editing ? 'PATCH' : 'POST',
      body: JSON.stringify({ code: form.code.trim(), name: form.name.trim(), probeName: form.probeName.trim() || null, description: form.description.trim() || null }),
    }),
    onSuccess: async () => { setEditing(null); setForm({ code: '', name: '', probeName: '', description: '' }); await queryClient.invalidateQueries({ queryKey: ['ultrasound-probe-models'] }); },
  });
  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/ultrasound-probe-models/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['ultrasound-probe-models'] }),
  });
  const rows = modelsQuery.data ?? [];
  function edit(row: ProbeModelRow) { setEditing(row); setForm({ code: row.code, name: row.name, probeName: row.probeName || '', description: row.description || '' }); }
  return (
    <section className="grid gap-4 rounded-xl border border-[#e2e5e9] bg-white p-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h2 className="text-lg font-semibold text-[#202124]">Danh mục model đầu dò siêu âm</h2><p className="mt-1 text-sm text-[#667085]">Dùng chung cho tất cả model máy siêu âm</p></div>
        <span className="rounded-full bg-[#f5f5f4] px-3 py-1 text-sm text-[#555]">{rows.length} model</span>
      </div>
      {canManage ? <form className="grid gap-3 rounded-lg bg-[#fafafa] p-3 md:grid-cols-2 xl:grid-cols-[1fr_1fr_1fr_2fr_auto_auto]" onSubmit={(event) => { event.preventDefault(); saveMutation.mutate(); }}>
        <Input aria-label="Mã model đầu dò" onChange={(event) => setForm((v) => ({ ...v, code: event.target.value }))} placeholder="Mã model" required value={form.code} />
        <Input aria-label="Tên model đầu dò" onChange={(event) => setForm((v) => ({ ...v, name: event.target.value }))} placeholder="Tên model" required value={form.name} />
        <Input aria-label="Tên đầu dò" onChange={(event) => setForm((v) => ({ ...v, probeName: event.target.value }))} placeholder="Tên đầu dò" value={form.probeName} />
        <Input aria-label="Ghi chú model đầu dò" onChange={(event) => setForm((v) => ({ ...v, description: event.target.value }))} placeholder="Ghi chú (không bắt buộc)" value={form.description} />
        <Button disabled={saveMutation.isPending} type="submit">{editing ? 'Lưu sửa' : 'Thêm model'}</Button>
        {editing ? <Button onClick={() => { setEditing(null); setForm({ code: '', name: '', probeName: '', description: '' }); }} type="button" variant="outline">Hủy</Button> : null}
      </form> : null}
      {saveMutation.error instanceof Error ? <Notice message={saveMutation.error.message} /> : null}
      {deleteMutation.error instanceof Error ? <Notice message={deleteMutation.error.message} /> : null}
      <div className="flex items-center gap-2"><Search size={16} className="text-[#667085]" /><Input className="max-w-md" onChange={(event) => setSearch(event.target.value)} placeholder="Tìm mã hoặc tên đầu dò" value={search} /></div>
      {modelsQuery.isLoading ? <div className="py-8 text-center text-sm text-[#667085]">Đang tải danh mục...</div> : modelsQuery.error instanceof Error ? <Notice message={modelsQuery.error.message} /> : rows.length ? <div className="overflow-x-auto rounded-lg border border-[#e7e7e7]"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-[#f8f8f7] text-[#555]"><tr><th className="px-3 py-3">Mã model</th><th className="px-3 py-3">Tên model</th><th className="px-3 py-3">Tên đầu dò</th><th className="px-3 py-3">Ghi chú</th><th className="px-3 py-3">Trạng thái</th>{canManage ? <th className="px-3 py-3">Thao tác</th> : null}</tr></thead><tbody>{rows.map((row) => <tr className="border-t border-[#eee]" key={row.id}><td className="px-3 py-3 font-medium">{row.code}</td><td className="px-3 py-3">{row.name}</td><td className="px-3 py-3">{row.probeName || '—'}</td><td className="px-3 py-3 text-[#667085]">{row.description || '—'}</td><td className="px-3 py-3">{row.status === 'ACTIVE' ? 'Đang dùng' : 'Ngưng dùng'}</td>{canManage ? <td className="px-3 py-3"><div className="flex gap-2"><Button aria-label={`Sửa model đầu dò ${row.code}`} onClick={() => edit(row)} title={`Sửa ${row.code}`} type="button" variant="icon"><PenLine size={16} /></Button><Button aria-label={`Xóa model đầu dò ${row.code}`} className="text-[#b42318] hover:text-[#912018]" disabled={deleteMutation.isPending} onClick={() => { if (window.confirm(`Xóa model đầu dò ${row.code}?`)) deleteMutation.mutate(row.id); }} title={`Xóa ${row.code}`} type="button" variant="icon"><Trash2 size={16} /></Button></div></td> : null}</tr>)}</tbody></table></div> : <div className="rounded-lg border border-dashed border-[#d7dce5] p-8 text-center text-sm text-[#667085]">Chưa có model đầu dò phù hợp.</div>}
    </section>
  );
}

function movementTypeLabel(type: StockMovementType) {
  if (type === 'IMPORT') return 'Nhập kho';
  if (type === 'EXPORT') return 'Xuất kho';
  return 'Điều chỉnh tồn';
}

function movementPurposeLabel(purpose: StockMovementPurpose) {
  const labels: Record<StockMovementPurpose, string> = {
    PURCHASE: 'Mua hàng / nhập kho',
    SALE: 'Xuất bán',
    WARRANTY_REPLACEMENT: 'Thay thế bảo hành',
    SERVICE_USE: 'Dùng sửa chữa / bảo trì',
    OTHER: 'Xuất mục đích khác',
  };
  return labels[purpose];
}

function movementTypeTone(type: StockMovementType) {
  if (type === 'IMPORT') return 'bg-[#eefaf3] text-[#177245]';
  if (type === 'EXPORT') return 'bg-[#fff5f5] text-[#b5121b]';
  return 'bg-[#eef6ff] text-[#255e9b]';
}

function movementSourceLabel(movement: StockMovementRow) {
  if (movement.repair?.code) return movement.repair.code;
  if (movement.maintenance?.code) return movement.maintenance.code;
  if (movement.deviceServiceTicket?.returnCode || movement.deviceServiceTicket?.receiveCode) return movement.deviceServiceTicket.returnCode || movement.deviceServiceTicket.receiveCode;
  return '-';
}

function machineLabel(machine: MachineOption | NonNullable<StockMovementRow['machine']>) {
  return [machine.machineCode, machine.modelName, machine.serialNumber ? `S/N ${machine.serialNumber}` : ''].filter(Boolean).join(' - ') || 'Máy';
}

function customerLabel(customer: CustomerOption | NonNullable<StockMovementRow['customer']>) {
  return customer.name || customer.hospitalName || 'Khách hàng';
}

function formatMoney(value: number) {
  if (!value) return '0 đ';
  return new Intl.NumberFormat('vi-VN', {
    currency: 'VND',
    maximumFractionDigits: 0,
    style: 'currency',
  }).format(value);
}

function formatQuantity(value: number) {
  return new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(value);
}

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('vi-VN');
}

function startOfMonth(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function toDateInput(date: Date) {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function exportStockCsv(rows: AccessoryStockRow[]) {
  const header = ['Mã', 'Phụ kiện', 'Model', 'Tồn', 'Đơn vị', 'Giá vốn', 'Giá bán', 'Giá trị tồn'];
  const body = rows.map((row) => [
    row.code,
    row.name,
    row.machineModel?.displayName || row.machineModel?.name || '',
    row.currentStock || 0,
    row.unit || '',
    row.unitCost || 0,
    row.salePrice || 0,
    row.stockValue || 0,
  ]);
  const csv = [header, ...body].map((line) => line.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `kho-phu-kien-${toDateInput(new Date())}.csv`;
  anchor.click();
  URL.revokeObjectURL(url);
}

function exportMovementsCsv(rows: StockMovementRow[]) {
  const header = ['Mã phiếu', 'Loại', 'Mục đích', 'Ngày', 'Phụ kiện', 'S/N', 'Số lượng', 'Đơn vị', 'Nhà cung cấp', 'Chứng từ', 'Giá vốn', 'Thành tiền', 'Máy', 'Khách', 'Kỹ sư được giao', 'Phiếu liên quan'];
  const body = rows.map((row) => [
    row.code,
    movementTypeLabel(row.type),
    movementPurposeLabel(row.purpose || (row.type === 'IMPORT' ? 'PURCHASE' : 'OTHER')),
    formatDate(row.occurredAt),
    [row.componentAccessory?.code, row.componentAccessory?.name].filter(Boolean).join(' - '),
    row.serialNumber || '',
    row.quantityDelta || 0,
    row.unit || '',
    row.supplierName || '',
    row.externalReference || '',
    row.totalCost || 0,
    row.totalPrice || 0,
    row.machine ? machineLabel(row.machine) : '',
    row.customer ? customerLabel(row.customer) : '',
    row.assignedEngineer?.fullName || '',
    movementSourceLabel(row),
  ]);
  const csv = [header, ...body].map((line) => line.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `lich-su-phu-kien-${toDateInput(new Date())}.csv`;
  anchor.click();
  URL.revokeObjectURL(url);
}

function exportAccessoryReportCsv(report: AccessoryMovementReport) {
  const header = ['Kỳ', 'Lượt phiếu', 'Số lượng nhập', 'Giá vốn nhập', 'Số lượng xuất', 'Số lượng bán', 'Doanh thu bán', 'Giá vốn bán', 'Lãi gộp', 'SL bảo hành', 'Chi phí bảo hành', 'SL sửa chữa/bảo trì', 'Chi phí sửa chữa/bảo trì', 'Xuất khác', 'Điều chỉnh tồn'];
  const rows = report.timeline.map((item) => [item.period, item.movementCount, item.importedQuantity, item.importedCost, item.exportedQuantity, item.soldQuantity, item.salesRevenue, item.salesCost, item.salesRevenue - item.salesCost, item.warrantyQuantity, item.warrantyCost, item.serviceUseQuantity, item.serviceUseCost, item.otherExportQuantity, item.adjustmentDelta]);
  const csv = [header, ...rows].map((line) => line.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `bao-cao-phu-kien-${report.from}-${report.to}.csv`;
  anchor.click();
  URL.revokeObjectURL(url);
}

const fieldLabelClass = 'grid gap-1.5 text-sm font-semibold text-[#3f4654]';
const fieldClass = 'h-10 min-w-0 rounded-md border border-input bg-background px-3 text-sm font-medium text-foreground outline-none transition focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:ring-offset-1';
