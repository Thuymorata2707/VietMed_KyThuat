import { StatisticsGroups, StatisticsPanel } from './StatisticsPanel';
import { DataTable } from '@/components/DataTable';
import { PaginationBar } from '@/components/DataListControls';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ChevronDown, ChevronUp, Download, Filter, Loader2, Search, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ApiUser, apiFetch, Paginated } from '../../api';
import { RoleName } from '../../auth/roles';
import { DateInput } from '../../components/DateInput';
import { Notice } from '../../components/Notice';
import { PageFrame } from '../../components/PageFrame';
import { ReportsHubHeader } from '../../components/ReportsHubHeader';
import { queryKeys } from '../../lib/queryKeys';
import { displayLabel } from '../../utils/displayLabels';
import { exportReportXlsx } from '../../utils/xlsxExport';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';

type ReportView = 'statistics' | 'summary' | 'operations' | 'customers' | 'machines' | 'models' | 'details' | 'customer';
type WorkKind = 'installation' | 'repair' | 'maintenance' | 'demo' | 'deviceService' | 'applicationSupport';

type EngineerFilterOption = {
  id: string;
  email: string;
  fullName?: string | null;
  region?: { id: string; name: string } | null;
  engineerProfile?: { photoUrl?: string | null } | null;
};

export type WorkReportRow = {
  condition?: string | null;
  faultDescription?: string | null;
  productCategory?: string;
  installerName?: string | null;
  repairCost?: string | null;
  dealer?: { id: string; name: string } | null;
  source?: string;
  id: string;
  code: string;
  kind: WorkKind;
  title: string;
  status: string;
  date: string;
  activityDate?: string;
  scheduledDate?: string | null;
  engineers?: Array<{ id: string; name: string }>;
  reviewStatus?: string | null;
  completedAt: string | null;
  engineerId: string | null;
  engineer: string;
  customerId: string | null;
  customer: string;
  province: string;
  machineId: string | null;
  machineModelId: string | null;
  model: string;
  machineCode: string;
  serialNumber: string;
  note: string | null;
};

type TechnicalReportGroup = {
  id: string;
  label: string;
  total: number;
  installation: number;
  repair: number;
  maintenance: number;
  demo: number;
  deviceService: number;
  applicationSupport: number;
  customers: number;
  machines: number;
  lastWorkedAt: string | null;
};

type TechnicalMachineGroup = {
  id: string;
  machineCode: string;
  serialNumber: string;
  model: string;
  customer: string;
  customerId: string | null;
  province: string;
  total: number;
  installation: number;
  repair: number;
  maintenance: number;
  demo: number;
  deviceService: number;
  applicationSupport: number;
  lastWorkedAt: string | null;
};

type FilterOption = { id: string; label: string };

type EngineerWorkdaySummary = {
  engineers: Array<{ id: string; fullName?: string | null; email?: string | null; workDates: string[] }>;
};

type TechnicalReport = {
  filters: {
    from: string;
    to: string;
    engineers?: EngineerFilterOption[];
    customers?: FilterOption[];
    models?: FilterOption[];
    provinces?: FilterOption[];
  };
  summary: {
    total: number;
    installations: number;
    repairs: number;
    maintenances: number;
    demos: number;
    deviceServiceTickets: number;
    applicationSupport: number;
    customers: number;
    machines: number;
    engineers: number;
    provinces: number;
  };
  byEngineer: TechnicalReportGroup[];
  byCustomer: TechnicalReportGroup[];
  byMachine: TechnicalMachineGroup[];
  byModel: TechnicalReportGroup[];
  rows: WorkReportRow[];
};

const reportScopes = {
  all: 'Tất cả loại phiếu',
  core: 'Lắp đặt, sửa chữa, bảo trì và demo',
  extra: 'Nhận/trả thiết bị và hỗ trợ ứng dụng',
  installation: 'Lắp đặt',
  repair: 'Sửa chữa',
  maintenance: 'Bảo trì',
  demo: 'Demo / dùng thử',
  deviceService: 'Nhận/trả thiết bị',
  applicationSupport: 'Hỗ trợ ứng dụng',
} as const;

const reportViews: ReportView[] = ['statistics', 'summary', 'operations', 'customers', 'machines', 'models', 'details'];

const reportFieldClass =
  'h-10 min-w-0 rounded-md border border-input bg-background px-3 text-sm font-medium text-foreground outline-none transition focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:ring-offset-1';
const reportTablePageSize = 10;
const workKindBreakdown: Array<{ key: WorkKind; label: string; shortLabel: string; color: string }> = [
  { key: 'installation', label: 'Lắp đặt', shortLabel: 'Lắp', color: '#8f1d2c' },
  { key: 'repair', label: 'Sửa chữa', shortLabel: 'Sửa', color: '#b84a57' },
  { key: 'maintenance', label: 'Bảo trì', shortLabel: 'Bảo trì', color: '#d18b91' },
  { key: 'demo', label: 'Demo / dùng thử', shortLabel: 'Demo', color: '#796e68' },
  { key: 'deviceService', label: 'Nhận/trả thiết bị', shortLabel: 'Nhận/trả', color: '#a39891' },
  { key: 'applicationSupport', label: 'Hỗ trợ ứng dụng', shortLabel: 'Ứng dụng', color: '#c9c0ba' },
];

export function ReportsPage({ currentRole, user }: { currentRole: RoleName; user: ApiUser }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeView = normalizeView(searchParams.get('view'));
  const statistics = activeView === 'statistics';
  const trips = statistics && searchParams.get('group') === 'trips';
  const defaultDates = useMemo(() => statistics ? currentYearRange() : currentMonthRange(), [statistics]);
  const activeHubSection = statistics ? 'statistics' : activeView === 'customers' || activeView === 'customer'
    ? 'customers'
    : activeView === 'operations' || activeView === 'details' || activeView === 'machines' || activeView === 'models'
      ? 'operations'
      : 'overview';
  const from = searchParams.get('from') || defaultDates.from;
  const to = searchParams.get('to') || defaultDates.to;
  const requestedScope = searchParams.get('scope') || 'all';
  const scope = Object.hasOwn(reportScopes, requestedScope) ? requestedScope as keyof typeof reportScopes : 'all';
  const byCompletion = searchParams.get('basis') === 'completed';
  const engineerId = currentRole === 'engineer' ? user.id : searchParams.get('engineerId') || '';
  const customer = searchParams.get('customer') || '';
  const model = searchParams.get('model') || '';
  const province = searchParams.get('province') || '';
  const focusCustomerId = searchParams.get('customerDetail') || '';
  const isCustomerDetail = activeView === 'customer' && Boolean(focusCustomerId);
  const [draftFrom, setDraftFrom] = useState(from);
  const [draftTo, setDraftTo] = useState(to);
  const [advancedFiltersOpen, setAdvancedFiltersOpen] = useState(Boolean(customer || model || province || (currentRole !== 'engineer' && engineerId)));
  const [periodPreset, setPeriodPreset] = useState<'month' | 'quarter' | 'year' | 'fiveYears' | 'custom'>(() => inferPeriodPreset(from, to));

  const requestParams = useMemo(() => {
    const params = new URLSearchParams({ from, to, view: 'workspace' });
    if (statistics) params.set('scope', 'statistics');
    else if (scope !== 'all') params.set('scope', scope);
    if (byCompletion) params.set('basis', 'completed');
    if (engineerId) params.set('engineerId', engineerId);
    if (customer) params.set('customerId', customer);
    if (model) params.set('machineModelId', model);
    if (province) params.set('province', province);
    return params.toString();
  }, [statistics, scope, byCompletion, customer, engineerId, from, model, province, to]);

  const reportQuery = useQuery({
    enabled: !trips,
    queryKey: queryKeys.reports.technical(requestParams),
    queryFn: ({ signal }) => apiFetch<TechnicalReport>(`/reports/technical?${requestParams}`, { signal }),
    retry: false,
  });

  const report = trips ? undefined : reportQuery.data;
  const loading = reportQuery.isLoading || reportQuery.isFetching;
  const error = !trips && reportQuery.error instanceof Error ? reportQuery.error.message : '';
  const filterOptions = useMemo(() => buildFilterOptions(report), [report]);

  function changeView(view: ReportView) {
    const next = new URLSearchParams(searchParams);
    next.set('view', view);
    next.set('from', from);
    next.set('to', to);
    if (view !== 'customer') next.delete('customerDetail');
    setSearchParams(next);
  }

  function changeOperationsFocus(focus: 'engineers' | 'equipment') {
    const next = new URLSearchParams(searchParams);
    next.set('view', 'operations');
    next.set('focus', focus);
    next.set('from', from);
    next.set('to', to);
    setSearchParams(next);
  }

  function selectPeriod(preset: 'month' | 'quarter' | 'year' | 'fiveYears' | 'custom') {
    setPeriodPreset(preset);
    if (preset === 'custom') return;
    const range = preset === 'month'
      ? currentMonthRange()
      : preset === 'quarter'
        ? currentQuarterRange()
        : preset === 'year'
          ? currentYearRange()
          : currentFiveYearsRange();
    setDraftFrom(range.from);
    setDraftTo(range.to);
    const next = new URLSearchParams(searchParams);
    next.set('view', activeView);
    next.set('from', range.from);
    next.set('to', range.to);
    setSearchParams(next);
  }

  function openCustomer(customerId: string) {
    const next = new URLSearchParams(searchParams);
    next.set('view', 'customer');
    next.set('customerDetail', customerId);
    next.set('from', from);
    next.set('to', to);
    setSearchParams(next);
  }

  function updateFilter(key: 'from' | 'to' | 'engineerId' | 'customer' | 'model' | 'province', value: string) {
    const next = new URLSearchParams(searchParams);
    next.set('view', activeView);
    next.set('from', key === 'from' ? value : from);
    next.set('to', key === 'to' ? value : to);
    setOrDelete(next, 'engineerId', key === 'engineerId' ? value : engineerId);
    setOrDelete(next, 'customer', key === 'customer' ? value : customer);
    setOrDelete(next, 'model', key === 'model' ? value : model);
    setOrDelete(next, 'province', key === 'province' ? value : province);
    setSearchParams(next);
  }

  function resetFilters() {
    setDraftFrom(defaultDates.from);
    setDraftTo(defaultDates.to);
    setPeriodPreset(statistics ? 'year' : 'month');
    if (currentRole !== 'engineer') setAdvancedFiltersOpen(false);
    const next = new URLSearchParams({ view: activeView });
    if (statistics) {
      for (const key of ['group', 'topic']) {
        const value = searchParams.get(key);
        if (value) next.set(key, value);
      }
    }
    setSearchParams(next);
  }

  function exportCsv() {
    if (!report) return;
    exportRows(`bao-cao-${byCompletion ? "hoan-thanh" : "ghi-nhan"}-${from}-${to}.xlsx`, report.rows, byCompletion ? 'CÔNG VIỆC HOÀN THÀNH' : 'CÔNG VIỆC GHI NHẬN', `${formatDate(from)} - ${formatDate(to)} · ${reportScopes[scope]}`);
  }

  return (
    <PageFrame>
      <div className="grid min-w-0 w-full gap-4 [grid-template-columns:minmax(0,1fr)]">
        <ReportsHubHeader
          active={activeHubSection}
          currentRole={currentRole}
          from={from}
          to={to}
          engineerId={engineerId}
          actions={!statistics && (
            <Button variant="outline" disabled={!report} onClick={exportCsv} type="button">
            <Download size={16} />
            Xuất Excel
            </Button>
          )}
        />

        {statistics && <StatisticsGroups from={from} to={to} />}
        {!trips && <Card className="grid min-w-0 grid-cols-1 gap-3 bg-card p-3 shadow-none sm:p-4">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <div className="contents">
              {!statistics && <NativeSelect aria-label="Loại phiếu" className={`h-10 ${scope === 'core' || scope === 'extra' ? 'w-auto' : 'w-48'} max-w-full text-sm max-sm:w-full`} value={scope} onChange={(event) => {
                const next = new URLSearchParams(searchParams);
                setOrDelete(next, 'scope', event.target.value === 'all' ? '' : event.target.value);
                setSearchParams(next);
              }}>
                <option value="all">{reportScopes.all}</option>
                {workKindBreakdown.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
                <optgroup label="Nhóm phiếu">
                  <option value="core">{reportScopes.core}</option>
                  <option value="extra">{reportScopes.extra}</option>
                </optgroup>
              </NativeSelect>}
              <NativeSelect aria-label="Mốc thống kê"  className="h-10 w-auto text-sm max-sm:w-full" value={byCompletion ? 'completed' : 'activity'} onChange={(event) => {
                const next = new URLSearchParams(searchParams);
                setOrDelete(next, 'basis', event.target.value === 'completed' ? 'completed' : '');
                setSearchParams(next);
              }}>
                <option value="activity">Theo ngày ghi nhận</option>
                <option value="completed">Theo ngày hoàn thành</option>
              </NativeSelect>
              <div aria-label="Chọn khoảng thời gian" className="inline-flex max-w-full flex-wrap max-sm:w-full rounded-lg border border-[#e8e3df] bg-[#f8f6f4] p-1" role="group">
                <PeriodButton active={periodPreset === 'month'} onClick={() => selectPeriod('month')}>Tháng</PeriodButton>
                <PeriodButton active={periodPreset === 'quarter'} onClick={() => selectPeriod('quarter')}>Quý</PeriodButton>
                <PeriodButton active={periodPreset === 'year'} onClick={() => selectPeriod('year')}>Năm</PeriodButton>
                <PeriodButton active={periodPreset === 'fiveYears'} onClick={() => selectPeriod('fiveYears')}>5 năm</PeriodButton>
                <PeriodButton active={periodPreset === 'custom'} onClick={() => selectPeriod('custom')}>Tùy chỉnh</PeriodButton>
              </div>
            </div>
            <div className="flex flex-auto flex-wrap items-center gap-2">
              <span className="mr-auto text-sm text-muted-foreground">{formatDate(from)} – {formatDate(to)}</span>
              {advancedFiltersOpen && (engineerId || customer || model || province) ? <button className="text-xs font-semibold text-[#8f1d2c]" onClick={resetFilters} type="button">Xóa lọc</button> : null}
              <Button aria-expanded={advancedFiltersOpen} variant="outline" size="sm" onClick={() => setAdvancedFiltersOpen((open) => !open)} type="button">
                <Filter size={15} /> Bộ lọc {advancedFiltersOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
              </Button>
            </div>
          </div>
          {periodPreset === 'custom' ? <div className="grid gap-3 sm:grid-cols-2">
            <DateInput className="grid gap-1.5 text-xs font-semibold text-[#667085]" label="Từ ngày" onChange={(value) => { setDraftFrom(value); updateFilter('from', value); }} value={draftFrom} />
            <DateInput className="grid gap-1.5 text-xs font-semibold text-[#667085]" label="Đến ngày" onChange={(value) => { setDraftTo(value); updateFilter('to', value); }} value={draftTo} />
          </div> : null}
          {advancedFiltersOpen ? <div className="grid gap-3 border-t border-[#eee9e5] pt-3 [grid-template-columns:repeat(auto-fit,minmax(170px,1fr))]">
            {currentRole !== 'engineer' ? <SelectFilter label="Kỹ sư" onChange={(value) => updateFilter('engineerId', value)} options={filterOptions.engineers} value={engineerId} /> : null}
            <div className="sm:col-span-2"><ReportEntitySearch customerId={customer} customerLabel={filterOptions.customers.find((item) => item.id === customer)?.label} modelId={model} modelLabel={filterOptions.models.find((item) => item.id === model)?.label} onSelect={(kind, id) => updateFilter(kind, id)} /></div>
            <SelectFilter label="Tỉnh/thành" onChange={(value) => updateFilter('province', value)} options={filterOptions.provinces} value={province} />
          </div> : null}
        </Card>}

        {report && !statistics && activeView !== 'details' && activeView !== 'summary' && <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <strong>{byCompletion ? 'Hoàn thành trong kỳ' : 'Ghi nhận trong kỳ'} · {report.rows.length.toLocaleString('vi-VN')} phiếu</strong>
          <button className="secondary-button" type="button" onClick={() => changeView('details')}>Xem danh sách phiếu</button>
        </div>}
        {error ? <div className="flex flex-wrap items-center gap-2"><Notice message={error} /><button className="secondary-button" disabled={loading} onClick={() => void reportQuery.refetch()} type="button">Thử tải lại</button></div> : null}
        {loading && !report ? <LoadingState /> : null}
        {report && activeView === 'summary' ? <ReportSummary byCompletion={byCompletion} report={report} onDetails={() => changeView('details')} /> : null}
        {statistics ? (
          <StatisticsPanel accountId={user.id} rows={report?.rows} from={from} to={to} completed={byCompletion} />
        ) : report ? (
          isCustomerDetail ? (
            <CustomerDetailView customerId={focusCustomerId} onBack={() => changeView('customers')} report={report} />
          ) : (
            <ReportContent onChangeView={changeView} onOperationsFocus={changeOperationsFocus} onOpenCustomer={openCustomer} report={report} selectedEngineerId={engineerId} view={activeView} focus={searchParams.get('focus') || 'engineers'} />
          )
        ) : null}
      </div>
    </PageFrame>
  );
}

function SelectFilter({ label, onChange, options, value }: { label: string; onChange: (value: string) => void; options: Array<{ id: string; label: string }>; value: string }) {
  return (
    <label className="grid min-w-0 gap-1.5 text-xs font-semibold text-[#667085]">
      {label}
      <NativeSelect className={reportFieldClass} onChange={(event) => onChange(event.target.value)} value={value}>
        <option value="">Tất cả</option>
        {value && !options.some((option) => option.id === value) && <option value={value}>{label} đã chọn</option>}
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </NativeSelect>
    </label>
  );
}

type ReportEntityOption = { id: string; label: string; detail: string };
type ReportEntitySearchOptions = { customers: ReportEntityOption[]; models: ReportEntityOption[] };

function ReportEntitySearch({ customerId, customerLabel, modelId, modelLabel, onSelect }: { customerId: string; customerLabel?: string; modelId: string; modelLabel?: string; onSelect: (kind: 'customer' | 'model', id: string) => void }) {
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedLabels, setSelectedLabels] = useState<{ customer?: string; model?: string }>({});
  useEffect(() => {
    const timeout = window.setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => window.clearTimeout(timeout);
  }, [search]);

  const normalizedSearch = search.trim();
  const canSearch = normalizedSearch.length >= 2 && debouncedSearch === normalizedSearch;
  const encodedSearch = encodeURIComponent(debouncedSearch);
  const optionsQuery = useQuery({
    queryKey: ['reports', 'entity-search', debouncedSearch],
    queryFn: ({ signal }) => apiFetch<ReportEntitySearchOptions>(`/reports/technical/search-options?search=${encodedSearch}`, { signal }),
    enabled: canSearch,
    retry: false,
  });

  const customerResults = optionsQuery.data?.customers ?? [];
  const modelResults = optionsQuery.data?.models ?? [];
  const searching = canSearch && optionsQuery.isFetching;
  const hasResults = customerResults.length > 0 || modelResults.length > 0;

  function choose(kind: 'customer' | 'model', option: ReportEntityOption) {
    setSelectedLabels((current) => ({ ...current, [kind]: option.label }));
    onSelect(kind, option.id);
    setSearch('');
    setDebouncedSearch('');
  }

  function clear(kind: 'customer' | 'model') {
    setSelectedLabels((current) => ({ ...current, [kind]: undefined }));
    onSelect(kind, '');
  }

  return (
    <div className="grid min-w-0 gap-2">
      <label className="grid gap-1.5 text-xs font-semibold text-[#667085]">
        Tìm khách hàng hoặc model máy
        <span className="relative block">
          <Search aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-[#817a75]" size={16} />
          <Input aria-label="Tìm khách hàng hoặc model máy" autoComplete="off" className={`${reportFieldClass} w-full pl-9`} onChange={(event) => setSearch(event.target.value)} placeholder="Nhập tên, mã khách hàng hoặc mã model…" value={search} />
          {canSearch ? <div aria-live="polite" className="absolute left-0 right-0 top-[calc(100%+8px)] z-30 max-h-[min(360px,60vh)] overflow-y-auto rounded-lg border border-[#e8e3df] bg-white p-3 shadow-[0_12px_32px_rgba(34,24,20,0.14)]">
            <div className="grid gap-3 sm:grid-cols-2">
              {searching ? <div className="flex min-h-16 items-center gap-2 text-xs font-normal text-[#77716c] sm:col-span-2"><Loader2 className="animate-spin" size={14} />Đang tìm model và khách hàng sử dụng model…</div> : null}
              {!searching && optionsQuery.isError ? <p className="py-3 text-xs font-normal text-[#a12836] sm:col-span-2">Chưa tải được kết quả tìm kiếm. Vui lòng thử lại.</p> : null}
              {!searching && !optionsQuery.isError && !hasResults ? <p className="py-3 text-xs font-normal text-[#77716c] sm:col-span-2">Không tìm thấy khách hàng hoặc model phù hợp.</p> : null}
              {customerResults.length ? <EntitySearchResults items={customerResults} label="Khách hàng sử dụng / khớp tìm kiếm" onChoose={(option) => choose('customer', option)} /> : null}
              {modelResults.length ? <EntitySearchResults items={modelResults} label="Model máy" onChoose={(option) => choose('model', option)} /> : null}
            </div>
          </div> : null}
        </span>
      </label>
      {(customerId || modelId) ? <div className="flex flex-wrap gap-2">
        {customerId ? <SelectedEntity label={selectedLabels.customer || customerLabel || 'Khách hàng đã chọn'} onClear={() => clear('customer')} /> : null}
        {modelId ? <SelectedEntity label={selectedLabels.model || modelLabel || 'Model đã chọn'} onClear={() => clear('model')} /> : null}
      </div> : null}
    </div>
  );
}

function EntitySearchResults({ items, label, onChoose }: { items: ReportEntityOption[]; label: string; onChoose: (item: ReportEntityOption) => void }) {
  return <div className="min-w-0"><h3 className="mb-1.5 text-xs font-semibold text-[#393532]">{label}</h3><ul className="grid max-h-52 gap-1 overflow-y-auto">{items.map((item) => <li key={item.id}><button className="flex min-h-10 w-full items-center justify-between gap-2 rounded-md px-2 py-1 text-left hover:bg-[#faf6f5] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#8f1d2c]" onClick={() => onChoose(item)} type="button"><span className="min-w-0"><strong className="block truncate text-xs font-medium text-[#393532]">{item.label}</strong><span className="block truncate text-[10px] font-normal text-[#817a75]">{item.detail}</span></span><span className="shrink-0 text-[10px] font-semibold text-[#8f1d2c]">Chọn</span></button></li>)}</ul></div>;
}

function SelectedEntity({ label, onClear }: { label: string; onClear: () => void }) {
  return <span className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-[#ead0d3] bg-[#fbf1f2] px-2.5 py-1 text-xs font-medium text-[#75202b]"><span className="max-w-[280px] truncate">{label}</span><button aria-label={`Bỏ lọc ${label}`} className="rounded-full p-0.5 hover:bg-[#f3e2e4] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#8f1d2c]" onClick={onClear} type="button"><X size={13} /></button></span>;
}

function PeriodButton({ active, children, onClick }: { active: boolean; children: ReactNode; onClick: () => void }) {
  return <button aria-pressed={active} className={`rounded-md px-3 py-1.5 text-xs font-semibold transition max-sm:flex-1 max-sm:whitespace-nowrap max-sm:px-1 max-sm:py-2 ${active ? 'bg-white text-[#8f1d2c] shadow-sm' : 'text-[#68615e] hover:bg-white/70'}`} onClick={onClick} type="button">{children}</button>;
}

function ReportSummary({ byCompletion, report, onDetails }: { byCompletion: boolean; report: TechnicalReport; onDetails: () => void }) {
  const metrics = [
    [byCompletion ? 'Phiếu đã hoàn thành' : 'Phiếu đã ghi nhận', report.summary.total],
    ['Khách hàng', report.summary.customers],
    ['Thiết bị', report.summary.machines],
    ['Kỹ sư tham gia', report.summary.engineers],
  ] as const;
  return (
    <Card className="flex flex-wrap items-center gap-4 p-4 shadow-none">
      <dl className="grid w-full flex-auto grid-cols-2 gap-4 sm:w-auto sm:grid-cols-4">
        {metrics.map(([label, value]) => (
          <div key={label}>
            <dt className="text-sm font-medium text-[#565f65]">{label}</dt>
            <dd className="mt-1 text-2xl font-semibold tabular-nums">{value.toLocaleString('vi-VN')}</dd>
          </div>
        ))}
      </dl>
      <Button variant="outline" onClick={onDetails} type="button">Xem danh sách phiếu</Button>
    </Card>
  );
}

function YearComparisonPanel({ from, rows, to }: { from: string; rows: WorkReportRow[]; to: string }) {
  const years = buildYearComparison(rows, from, to);
  const maxTotal = Math.max(1, ...years.map((year) => year.total));

  return (
    <section className="min-w-0 rounded-xl border border-[#e1dcd7] bg-white p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold text-[#303438]">So sánh hoạt động giữa các năm</h3>
        </div>
        <span className="rounded-md bg-[#f2f4f7] px-2.5 py-1 text-xs font-semibold text-[#475467]">
          {years[0]?.year} – {years.at(-1)?.year}
        </span>
      </div>
      <WorkTypeLegend />
      <div className="mt-4 grid gap-3">
        {years.map((year, index) => {
          const previous = years[index - 1];
          const canCompare = Boolean(previous?.isFullYear && year.isFullYear);
          const delta = canCompare && previous ? year.total - previous.total : null;
          const change = canCompare && previous
            ? previous.total > 0
              ? `${delta && delta > 0 ? '+' : ''}${((delta ?? 0) / previous.total * 100).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}% · ${delta && delta > 0 ? '+' : ''}${delta}`
              : year.total > 0 ? 'Mới phát sinh' : '0% · 0'
            : null;

          return (
            <div className="grid grid-cols-[64px_minmax(0,1fr)_132px] items-center gap-3" key={year.year}>
              <strong className="text-sm tabular-nums text-[#303438]">{year.year}</strong>
              <div aria-label={`${year.year}: ${year.total} hồ sơ. ${workKindBreakdown.map(({ key, label }) => `${label} ${year.counts[key]}`).join(', ')}`} className="flex h-3 min-w-0 overflow-hidden rounded-full bg-[#edf0f3]" role="img" title={workKindBreakdown.map(({ key, label }) => `${label}: ${year.counts[key]}`).join(' · ')}>
                {workKindBreakdown.map(({ key, color }) => year.counts[key] > 0 ? (
                  <span key={key} style={{ backgroundColor: color, width: `${(year.counts[key] / maxTotal) * 100}%` }} />
                ) : null)}
              </div>
              <div className="text-right">
                <strong className="text-sm tabular-nums text-[#303438]">{year.total.toLocaleString('vi-VN')}</strong>
                <span className={`ml-2 text-xs font-semibold ${change === null || delta === 0 ? 'text-[#77716c]' : (delta ?? 0) > 0 ? 'text-[#177245]' : 'text-[#a33a42]'}`}>
                  {change ?? (year.isFullYear ? index === 0 ? 'Năm gốc' : 'Chưa đủ cặp' : 'Chưa đủ năm')}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function buildYearComparison(rows: WorkReportRow[], from: string, to: string) {
  const firstYear = Number(from.slice(0, 4));
  const lastYear = Number(to.slice(0, 4));
  const years = new Map<number, { total: number; counts: Record<WorkKind, number> }>();
  for (let year = firstYear; year <= lastYear; year += 1) {
    years.set(year, { total: 0, counts: { installation: 0, repair: 0, maintenance: 0, demo: 0, deviceService: 0, applicationSupport: 0 } });
  }
  rows.forEach((row) => {
    const date = new Date(`${dateKey(row.date)}T00:00:00`);
    const bucket = years.get(date.getFullYear());
    if (!bucket) return;
    bucket.total += 1;
    bucket.counts[row.kind] += 1;
  });
  return Array.from(years.entries()).map(([year, value]) => ({
    year,
    ...value,
    isFullYear: from <= `${year}-01-01` && to >= `${year}-12-31`,
  }));
}

function hasMultipleYears(from: string, to: string) {
  return Number(from.slice(0, 4)) < Number(to.slice(0, 4));
}

function ReportContent({ onChangeView, onOperationsFocus, onOpenCustomer, report, selectedEngineerId, view, focus }: { onChangeView: (view: ReportView) => void; onOperationsFocus: (focus: 'engineers' | 'equipment') => void; onOpenCustomer: (customerId: string) => void; report: TechnicalReport; selectedEngineerId: string; view: ReportView; focus: string }) {
  const [params] = useSearchParams();
  if (view === 'summary') {
    return (
      <div className="grid min-w-0 grid-cols-1 gap-4">
        {hasMultipleYears(report.filters.from, report.filters.to) ? <YearComparisonPanel from={report.filters.from} rows={report.rows} to={report.filters.to} /> : null}
        <div className="grid min-w-0 items-stretch gap-4 xl:grid-cols-2">
          <KindTable report={report} />
          <TrendPanel overview from={report.filters.from} rows={report.rows} to={report.filters.to} />
        </div>
      </div>
    );
  }
  if (view === 'operations' || view === 'machines' || view === 'models' || view === 'details') {
    const equipment = focus === 'equipment' || view === 'machines' || view === 'models';
    return (
      <div className="min-w-0 w-full space-y-4">
        <div className="flex min-w-0 w-full flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-[#303438]">Phân tích vận hành</h2>
          <div className="inline-flex rounded-lg border border-[#e8e3df] bg-white p-1">
            <button className={`rounded-md px-3 py-2 text-sm font-medium ${!equipment ? 'bg-[#f8ecee] text-[#8f1d2c]' : 'text-[#625c58]'}`} onClick={() => onOperationsFocus('engineers')} type="button">Theo kỹ sư</button>
            <button className={`rounded-md px-3 py-2 text-sm font-medium ${equipment ? 'bg-[#f8ecee] text-[#8f1d2c]' : 'text-[#625c58]'}`} onClick={() => onOperationsFocus('equipment')} type="button">Thiết bị &amp; model</button>
          </div>
        </div>
        {view === 'details' ? <DetailTable rows={report.rows} /> : equipment ? (
          <div className="grid items-start gap-4">
            <WorkGroupChart detailMode="models" getHref={(row) => `/reports?${new URLSearchParams({ ...Object.fromEntries(params), view: 'models', model: row.id, from: report.filters.from, to: report.filters.to })}`} rows={report.byModel} title="Công việc theo model máy" />
            <MachineGroupTable rows={report.byMachine} title="Thiết bị có phát sinh" />
          </div>
        ) : (
          <div className="grid min-w-0 gap-4 xl:grid-cols-2">
            <TrendPanel from={report.filters.from} rows={report.rows} to={report.filters.to} />
            <EngineerWorkChart engineers={report.filters.engineers ?? []} rows={report.byEngineer} selectedEngineerId={selectedEngineerId} />
            <KindTable report={report} />
            <WorkdaysByEngineerPanel selectedEngineerId={selectedEngineerId} />
            <div className="flex items-start justify-end xl:col-span-2"><Button variant="outline" onClick={() => onChangeView('details')} type="button">Xem toàn bộ hoạt động</Button></div>
          </div>
        )}
      </div>
    );
  }
  if (view === 'customers') return <div className="grid items-start gap-4"><WorkGroupChart onSelect={onOpenCustomer} rows={report.byCustomer} title="Khách hàng phát sinh nhiều công việc" /><GroupTable onSelect={onOpenCustomer} rows={report.byCustomer} title="Chi tiết hoạt động khách hàng" /></div>;
  return <DetailTable rows={report.rows} />;
}

function WorkGroupChart({ getHref, onSelect, rows, title, detailMode = 'customers' }: { getHref?: (row: TechnicalReportGroup) => string; onSelect?: (id: string) => void; rows: TechnicalReportGroup[]; title: string; detailMode?: 'customers' | 'models' }) {
  const ranked = [...rows].filter((row) => row.total > 0).sort((a, b) => b.total - a.total).slice(0, 8);
  const max = Math.max(1, ...ranked.map((row) => row.total));
  return <section className="min-w-0 rounded-xl border border-[#e8e3df] bg-white p-4"><div className="mb-4 flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-semibold text-[#303438]">{title}</h3></div><span className="text-xs text-[#77716c]">{ranked.length ? `Top ${ranked.length} / ${rows.length}` : `${rows.length} mục`}</span></div>{ranked.length ? <><WorkTypeLegend /><div className="mt-4 grid gap-3">{ranked.map((row) => {
    const content = <div className="grid grid-cols-[minmax(120px,0.85fr)_minmax(120px,2fr)_52px] items-center gap-x-3 gap-y-1"><span className="row-span-2 min-w-0"><strong className="block truncate text-xs font-semibold text-[#393532]" title={row.label}>{row.label}</strong><span className="block truncate text-[10px] text-[#817a75]">{detailMode === 'models' ? `${row.machines} máy · ${row.customers} khách` : `${row.machines} thiết bị · gần nhất ${formatDate(row.lastWorkedAt)}`}</span></span><WorkBreakdownBar row={row} max={max} /><strong className="text-right text-xs tabular-nums text-[#303438]">{row.total}</strong><span className="col-start-2 truncate text-[10px] text-[#817a75]">{formatGroupBreakdown(row)}</span></div>;
    if (getHref) return <Link aria-label={`Mở thống kê model ${row.label}`} className="block rounded-md text-left hover:bg-[#faf8f6] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#8f1d2c]" key={row.id} to={getHref(row)}>{content}</Link>;
    return onSelect ? <button aria-label={`Mở báo cáo khách hàng ${row.label}, ${row.total} hồ sơ`} className="rounded-md text-left hover:bg-[#faf8f6] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#8f1d2c]" key={row.id} onClick={() => onSelect(row.id)} type="button">{content}</button> : <div className="rounded-md" key={row.id}>{content}</div>;
  })}</div></> : <ChartEmpty message="Chưa có dữ liệu trong kỳ này." />}</section>;
}

function WorkTypeLegend() {
  return <div aria-label="Chú giải loại công việc" className="flex flex-wrap gap-x-3 gap-y-1.5">{workKindBreakdown.map((kind) => <span className="inline-flex items-center gap-1.5 text-[10px] font-medium text-[#716b66]" key={kind.key}><span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: kind.color }} />{kind.label}</span>)}</div>;
}

function WorkBreakdownBar({ row, max }: { row: TechnicalReportGroup; max: number }) {
  const counts = workKindBreakdown.map(({ key, color }) => ({ value: groupWorkCount(row, key), color })).filter((item) => item.value > 0);
  const detail = workKindBreakdown.map(({ key, label }) => `${label}: ${groupWorkCount(row, key)}`).join(' · ');
  return <div aria-label={`${row.label}: ${row.total} hồ sơ. ${detail}`} className="flex h-3 min-w-0 overflow-hidden rounded-full bg-[#f1eeeb]" role="img" title={`${row.label}: ${detail}`}>
    {counts.map((item) => <span className="h-full" key={item.color} style={{ backgroundColor: item.color, width: `${(item.value / max) * 100}%` }} />)}
  </div>;
}

function groupWorkCount(row: TechnicalReportGroup, kind: WorkKind) {
  if (kind === 'installation') return row.installation;
  if (kind === 'repair') return row.repair;
  if (kind === 'maintenance') return row.maintenance;
  if (kind === 'demo') return row.demo;
  if (kind === 'deviceService') return row.deviceService;
  return row.applicationSupport;
}

function formatGroupBreakdown(row: TechnicalReportGroup) {
  return workKindBreakdown.map(({ key, shortLabel }) => ({ label: shortLabel, value: groupWorkCount(row, key) })).filter((item) => item.value > 0).map((item) => `${item.label} ${item.value}`).join(' · ') || 'Chưa phân loại';
}

function KindTable({ report }: { report: TechnicalReport }) {
  const rows = [
    ...workKindBreakdown.map((kind) => ({ key: kind.key, label: kind.label, color: kind.color, value: report.summary[kind.key === 'deviceService' ? 'deviceServiceTickets' : kind.key === 'applicationSupport' ? 'applicationSupport' : `${kind.key}s` as 'installations' | 'repairs' | 'maintenances' | 'demos'] })),
  ];
  const total = rows.reduce((sum, row) => sum + row.value, 0);
  let cumulative = 0;
  const gradient = rows.map((row) => {
    const start = total ? (cumulative / total) * 100 : 0;
    cumulative += row.value;
    const end = total ? (cumulative / total) * 100 : 0;
    return `${row.color} ${start}% ${end}%`;
  }).join(', ');
  return (
    <Card className="p-4 shadow-none">
      <div className="mb-4 flex items-center justify-between gap-3"><h3 className="font-semibold text-[#303438]">Số phiếu theo loại</h3><strong className="text-sm tabular-nums text-[#303438]">{total.toLocaleString('vi-VN')} phiếu</strong></div>
      {total ? <div className="grid items-center gap-5 sm:grid-cols-[minmax(150px,0.8fr)_minmax(0,1.2fr)]">
        <div aria-label={`Cơ cấu ${total} phiếu theo loại`} className="relative mx-auto aspect-square w-full max-w-[190px] rounded-full" role="img" style={{ background: `conic-gradient(${gradient})` }}>
          <div className="absolute inset-[22%] grid place-content-center rounded-full bg-white text-center"><strong className="text-2xl tabular-nums text-[#303438]">{total}</strong><span className="text-[11px] text-[#77716c]">phiếu</span></div>
        </div>
        <div className="grid gap-2">
          {rows.map((row) => <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 border-b border-[#f1eeeb] pb-2 text-xs last:border-0" key={row.key}>
            <span className="flex min-w-0 items-center gap-2 text-[#4e4945]"><span aria-hidden="true" className="size-2.5 shrink-0 rounded-sm" style={{ backgroundColor: row.color }} /><span className="break-words">{row.label}</span></span>
            <strong className="tabular-nums text-[#303438]">{row.value}</strong>
            <span className="w-10 text-right tabular-nums text-[#77716c]">{total ? `${Math.round(row.value / total * 100)}%` : '0%'}</span>
          </div>)}
        </div>
      </div> : <ChartEmpty message="Chưa có công việc phát sinh trong kỳ này." />}
    </Card>
  );
}

function GroupTable({ linkRow, onSelect, rows, title }: { linkRow?: (row: TechnicalReportGroup) => string; onSelect?: (id: string) => void; rows: TechnicalReportGroup[]; title: string }) {
  const pagination = usePagedRows(rows, title);

  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
      <TableTitle count={rows.length} title={title} />
      <div className="overflow-x-auto">
        <DataTable className="w-full min-w-[900px] text-left text-sm">
          <thead className="text-xs uppercase text-[#667085]">
            <tr>
              <th className="border-b border-[#eef0f3] px-4 py-3">Tên</th>
              <th className="border-b border-[#eef0f3] px-4 py-3">Hồ sơ</th>
              <th className="border-b border-[#eef0f3] px-4 py-3">Lắp đặt</th>
              <th className="border-b border-[#eef0f3] px-4 py-3">Sửa chữa</th>
              <th className="border-b border-[#eef0f3] px-4 py-3">Bảo trì</th>
              <th className="border-b border-[#eef0f3] px-4 py-3">Demo</th>
              <th className="border-b border-[#eef0f3] px-4 py-3">Nhận/trả</th>
              <th className="border-b border-[#eef0f3] px-4 py-3">Hỗ trợ ứng dụng</th>
              <th className="border-b border-[#eef0f3] px-4 py-3">Khách / máy</th>
              <th className="border-b border-[#eef0f3] px-4 py-3">Gần nhất</th>
            </tr>
          </thead>
          <tbody>
            {pagination.rows.map((row) => (
              <tr className="hover:bg-[#fafafa]" key={row.id}>
                <td className="border-b border-[#f1f2f4] px-4 py-3">
                  {linkRow ? (
                    <Link className="inline-flex items-center gap-1 font-semibold text-[#202124] transition hover:text-primary" to={linkRow(row)}>
                      {row.label}<ArrowLeft className="rotate-180" size={14} />
                    </Link>
                  ) : onSelect ? (
                    <button className="inline-flex items-center gap-1 font-semibold text-[#202124] transition hover:text-primary" onClick={() => onSelect(row.id)} type="button">
                      {row.label}
                      <ArrowLeft className="rotate-180" size={14} />
                    </button>
                  ) : (
                    <span className="font-semibold text-[#202124]">{row.label}</span>
                  )}
                </td>
                <td className="border-b border-[#f1f2f4] px-4 py-3 font-semibold">{row.total}</td>
                <td className="border-b border-[#f1f2f4] px-4 py-3">{row.installation}</td>
                <td className="border-b border-[#f1f2f4] px-4 py-3">{row.repair}</td>
                <td className="border-b border-[#f1f2f4] px-4 py-3">{row.maintenance}</td>
                <td className="border-b border-[#f1f2f4] px-4 py-3">{row.demo}</td>
                <td className="border-b border-[#f1f2f4] px-4 py-3">{row.deviceService}</td>
                <td className="border-b border-[#f1f2f4] px-4 py-3">{row.applicationSupport}</td>
                <td className="border-b border-[#f1f2f4] px-4 py-3 text-[#667085]">{row.customers} khách · {row.machines} máy</td>
                <td className="border-b border-[#f1f2f4] px-4 py-3 text-[#667085]">{formatDate(row.lastWorkedAt)}</td>
              </tr>
            ))}
            <EmptyRow colSpan={10} show={!rows.length} />
          </tbody>
        </DataTable>
      </div>
      <ReportTablePager {...pagination} label="kết quả" />
    </section>
  );
}

function MachineGroupTable({ rows, title }: { rows: TechnicalMachineGroup[]; title: string }) {
  const pagination = usePagedRows(rows, title);

  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
      <TableTitle count={rows.length} title={title} />
      <div className="overflow-x-auto">
        <DataTable className="w-full min-w-[1000px] text-left text-sm">
          <thead className="text-xs uppercase text-[#667085]">
            <tr>
              <th className="border-b border-[#eef0f3] px-4 py-3">Máy</th>
              <th className="border-b border-[#eef0f3] px-4 py-3">Model</th>
              <th className="border-b border-[#eef0f3] px-4 py-3">Khách hàng</th>
              <th className="border-b border-[#eef0f3] px-4 py-3">Tỉnh</th>
              <th className="border-b border-[#eef0f3] px-4 py-3">Hồ sơ</th>
              <th className="border-b border-[#eef0f3] px-4 py-3">Lắp đặt</th>
              <th className="border-b border-[#eef0f3] px-4 py-3">Sửa chữa</th>
              <th className="border-b border-[#eef0f3] px-4 py-3">Bảo trì</th>
              <th className="border-b border-[#eef0f3] px-4 py-3">Demo</th>
              <th className="border-b border-[#eef0f3] px-4 py-3">Nhận/trả</th>
              <th className="border-b border-[#eef0f3] px-4 py-3">Hỗ trợ ứng dụng</th>
              <th className="border-b border-[#eef0f3] px-4 py-3">Gần nhất</th>
            </tr>
          </thead>
          <tbody>
            {pagination.rows.map((row) => (
              <tr className="hover:bg-[#fafafa]" key={row.id}>
                <td className="border-b border-[#f1f2f4] px-4 py-3">
                  {row.id.startsWith('m:') ? <Link className="block font-semibold text-[#202124] hover:text-primary" to={`/technical-machines/${row.id.slice(2)}`}>{row.machineCode}</Link> : <strong className="block text-[#202124]">{row.machineCode}</strong>}
                  <span className="text-xs text-[#667085]">{row.serialNumber}</span>
                </td>
                <td className="border-b border-[#f1f2f4] px-4 py-3">{row.model}</td>
                <td className="border-b border-[#f1f2f4] px-4 py-3">
                  {row.customerId ? <Link className="hover:text-primary" to={`/customers/${row.customerId}`}>{row.customer}</Link> : row.customer}
                </td>
                <td className="border-b border-[#f1f2f4] px-4 py-3 text-[#667085]">{row.province}</td>
                <td className="border-b border-[#f1f2f4] px-4 py-3 font-semibold">{row.total}</td>
                <td className="border-b border-[#f1f2f4] px-4 py-3">{row.installation}</td>
                <td className="border-b border-[#f1f2f4] px-4 py-3">{row.repair}</td>
                <td className="border-b border-[#f1f2f4] px-4 py-3">{row.maintenance}</td>
                <td className="border-b border-[#f1f2f4] px-4 py-3">{row.demo}</td>
                <td className="border-b border-[#f1f2f4] px-4 py-3">{row.deviceService}</td>
                <td className="border-b border-[#f1f2f4] px-4 py-3">{row.applicationSupport}</td>
                <td className="border-b border-[#f1f2f4] px-4 py-3 text-[#667085]">{formatDate(row.lastWorkedAt)}</td>
              </tr>
            ))}
            <EmptyRow colSpan={12} show={!rows.length} />
          </tbody>
        </DataTable>
      </div>
      <ReportTablePager {...pagination} label="máy" />
    </section>
  );
}

function TrendPanel({ from, rows, to, overview = false }: { overview?: boolean; from: string; rows: WorkReportRow[]; to: string }) {
  const [metric, setMetric] = useState<WorkKind | 'all'>('all');
  const buckets = buildTrendBuckets(rows, from, to);
  const tickStep = overview ? Math.ceil(buckets.length / 6) : 1;
  const metricMeta = metric === 'all' ? null : workKindBreakdown.find((item) => item.key === metric) ?? null;
  const metricValue = (item: (typeof buckets)[number]) => metric === 'all' ? item.total : item.counts[metric];
  const total = buckets.reduce((sum, item) => sum + metricValue(item), 0);
  const max = Math.max(1, ...buckets.map(metricValue));
  return (
    <section className="min-w-0 rounded-xl border border-[#e8e3df] bg-white p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3"><h3 className="font-semibold text-[#303438]">Xu hướng công việc</h3>{!overview && <div className="text-right"><strong className="block text-lg tabular-nums text-[#303438]">{total.toLocaleString('vi-VN')}</strong><span className="text-[11px] text-[#77716c]">{metricMeta?.label ?? 'Tất cả hồ sơ'}</span></div>}</div>
      {!overview && <div aria-label="Chọn chỉ số biểu đồ" className="mb-4 flex flex-wrap gap-1 rounded-lg bg-[#f7f5f3] p-1" role="group">
        <button aria-pressed={metric === 'all'} className={`min-h-9 rounded-md px-2.5 text-xs font-semibold transition-colors ${metric === 'all' ? 'bg-white text-[#8f1d2c] shadow-sm' : 'text-[#68615e] hover:bg-white/70'}`} onClick={() => setMetric('all')} type="button">Tất cả</button>
        {workKindBreakdown.map((item) => <button aria-pressed={metric === item.key} className={`min-h-9 rounded-md px-2.5 text-xs font-semibold transition-colors ${metric === item.key ? 'bg-white text-[#8f1d2c] shadow-sm' : 'text-[#68615e] hover:bg-white/70'}`} key={item.key} onClick={() => setMetric(item.key)} type="button">{item.shortLabel}</button>)}
      </div>}
      {rows.length && buckets.length ? <div className="overflow-x-auto rounded-lg bg-[#fbfaf9] px-5 pt-3">
        <div className="grid min-h-[196px] items-end border-b border-[#e8e3df] pb-2" style={{ gap: overview ? 2 : 8, gridTemplateColumns: `repeat(${buckets.length}, minmax(0, 1fr))`, minWidth: overview ? 0 : buckets.length * 42, backgroundImage: 'linear-gradient(to top, transparent 24%, #ece8e4 25%, transparent 25.5%, transparent 49%, #ece8e4 50%, transparent 50.5%, transparent 74%, #ece8e4 75%, transparent 75.5%)' }}>
        {buckets.map((item, index) => {
          const value = metricValue(item);
          const barColor = metricMeta?.color;
          return <div className="group grid h-full grid-rows-[1fr_auto] items-end gap-2 text-center" key={item.label} title={`${item.label}: ${value} ${metricMeta?.label.toLocaleLowerCase('vi') ?? 'hồ sơ'}`}><div className="flex h-[150px] items-end justify-center"><div className="flex h-full w-full max-w-9 flex-col-reverse overflow-hidden rounded-t-md" role="img" aria-label={`${item.label}: ${value} hồ sơ`}>
            {metric === 'all'
              ? workKindBreakdown.map(({ key, color }) => item.counts[key] ? <span key={key} style={{ backgroundColor: color, height: `${(item.counts[key] / max) * 100}%`, flexShrink: 0 }} /> : null)
              : value ? <span style={{ backgroundColor: barColor, height: `${(value / max) * 100}%`, flexShrink: 0 }} /> : null}
          </div></div><span className={`h-4 whitespace-nowrap text-[11px] font-medium text-[#625c58] ${overview ? 'relative' : ''}`}>
            {index % tickStep === 0 && <span className={overview ? 'absolute left-1/2 -translate-x-1/2' : undefined}>{overview ? item.label.replace('Tuần ', '') : item.label}</span>}
          </span></div>;
        })}
        </div>
      </div> : <ChartEmpty message="Chưa có công việc trong khoảng thời gian này." />}
      {metric === 'all' ? <div className="mt-3"><WorkTypeLegend /></div> : null}
    </section>
  );
}

function EngineerWorkChart({ rows, engineers, selectedEngineerId }: { rows: TechnicalReportGroup[]; engineers: EngineerFilterOption[]; selectedEngineerId: string }) {
  const [orientation, setOrientation] = useState<'horizontal' | 'columns'>('horizontal');
  const workByEngineer = new Map(rows.map((row) => [row.id, row]));
  const ranked = engineers.map((engineer) => ({
    engineer,
    work: workByEngineer.get(engineer.id) ?? { id: engineer.id, label: engineer.fullName || engineer.email, total: 0, installation: 0, repair: 0, maintenance: 0, demo: 0, deviceService: 0, applicationSupport: 0, customers: 0, machines: 0, lastWorkedAt: null },
  })).filter(({ engineer }) => !selectedEngineerId || engineer.id === selectedEngineerId)
    .sort((first, second) => second.work.total - first.work.total || (first.engineer.fullName || first.engineer.email).localeCompare(second.engineer.fullName || second.engineer.email, 'vi'));
  const max = Math.max(1, ...ranked.map(({ work }) => work.total));
  const chartWidth = Math.max(640, ranked.length * 84);
  return <section className="min-w-0 rounded-xl border border-[#e8e3df] bg-white p-4">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h3 className="font-semibold text-[#303438]">Số phiếu theo kỹ sư và loại phiếu</h3><div className="flex items-center gap-3"><span className="text-xs text-[#77716c]">{ranked.length} kỹ sư</span><div aria-label="Kiểu biểu đồ kỹ sư" className="inline-flex rounded-lg border border-[#e8e3df] bg-[#f8f6f4] p-1" role="group"><button aria-pressed={orientation === 'horizontal'} className={`rounded-md px-2.5 py-1.5 text-xs font-semibold ${orientation === 'horizontal' ? 'bg-white text-[#8f1d2c] shadow-sm' : 'text-[#68615e]'}`} onClick={() => setOrientation('horizontal')} type="button">Thanh ngang</button><button aria-pressed={orientation === 'columns'} className={`rounded-md px-2.5 py-1.5 text-xs font-semibold ${orientation === 'columns' ? 'bg-white text-[#8f1d2c] shadow-sm' : 'text-[#68615e]'}`} onClick={() => setOrientation('columns')} type="button">Cột đứng</button></div></div></div>
    {ranked.length ? <><WorkTypeLegend />{orientation === 'horizontal' ? <div className="mt-4 grid gap-3 rounded-lg bg-[#fbfaf9] p-3">
      {ranked.map(({ engineer, work }) => <div aria-label={`${engineer.fullName || engineer.email}: ${work.total} hồ sơ. ${formatGroupBreakdown(work)}`} className="grid grid-cols-[minmax(130px,0.8fr)_minmax(0,2fr)_36px] items-center gap-3" key={engineer.id} title={`${engineer.fullName || engineer.email}: ${formatGroupBreakdown(work)}`}>
        <span className="truncate text-xs font-medium text-[#4e4945]" title={engineer.fullName || engineer.email}>{engineer.fullName || engineer.email}</span>
        <div className="flex h-3.5 min-w-0 overflow-hidden rounded-full bg-[#f1eeeb]" role="img">
          {workKindBreakdown.map(({ key, color }) => {
            const value = groupWorkCount(work, key);
            return value ? <span key={key} style={{ backgroundColor: color, width: `${(value / max) * 100}%`, flexShrink: 0 }} /> : null;
          })}
        </div>
        <strong className="text-right text-xs tabular-nums text-[#393532]">{work.total}</strong>
      </div>)}
    </div> : <div className="mt-4 overflow-x-auto rounded-lg bg-[#fbfaf9] px-5 pt-3">
      <div className="grid min-h-[250px] items-end gap-2 border-b border-[#e8e3df] pb-2" style={{ gridTemplateColumns: `repeat(${ranked.length}, minmax(56px, 1fr))`, minWidth: `${chartWidth}px`, backgroundImage: 'linear-gradient(to top, transparent 24%, #ece8e4 25%, transparent 25.5%, transparent 49%, #ece8e4 50%, transparent 50.5%, transparent 74%, #ece8e4 75%, transparent 75.5%)' }}>
        {ranked.map(({ engineer, work }) => <div aria-label={`${engineer.fullName || engineer.email}: ${work.total} hồ sơ`} className="grid h-full grid-rows-[auto_1fr_auto] items-end gap-2 text-center" key={engineer.id} title={`${engineer.fullName || engineer.email}: ${formatGroupBreakdown(work)}`}>
          <strong className="text-[10px] tabular-nums text-[#393532]">{work.total}</strong>
          <div className="flex h-full items-end justify-center"><div className="flex h-full w-full max-w-10 flex-col-reverse overflow-hidden rounded-t-md" role="img">
            {workKindBreakdown.map(({ key, color }) => {
              const value = groupWorkCount(work, key);
              return value ? <span key={key} style={{ backgroundColor: color, height: `${(value / max) * 100}%`, flexShrink: 0 }} /> : null;
            })}
          </div></div>
          <span className="max-w-full truncate text-[10px] text-[#625c58]" title={engineer.fullName || engineer.email}>{engineer.fullName || engineer.email}</span>
        </div>)}
      </div>
    </div>}</> : <ChartEmpty message="Chưa có kỹ sư trong phạm vi báo cáo." />}
  </section>;
}

const EMPTY_WORKDAY_ENGINEERS: EngineerWorkdaySummary['engineers'] = [];

function WorkdaysByEngineerPanel({ selectedEngineerId }: { selectedEngineerId: string }) {
  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState(currentYear);
  const [mode, setMode] = useState<'compare' | 'individual'>('compare');
  const [engineerId, setEngineerId] = useState(selectedEngineerId);
  const [month, setMonth] = useState('all');
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (selectedEngineerId) {
      setEngineerId(selectedEngineerId);
    }
  }, [selectedEngineerId]);

  const query = useQuery({
    queryKey: ['reports', 'engineer-workdays', year],
    queryFn: () => {
      const params = new URLSearchParams({ from: `${year}-01-01`, to: `${year}-12-31` });
      return apiFetch<EngineerWorkdaySummary>(`/daily-work-notes/workday-summary?${params.toString()}`);
    },
  });
  const engineers = query.data?.engineers ?? EMPTY_WORKDAY_ENGINEERS;
  const rankedEngineers = useMemo(() => engineers.map((engineer) => {
    const dates = [...new Set(engineer.workDates.map((date) => date.slice(0, 10)))];
    const monthlyDays = Array.from({ length: 12 }, (_, index) => dates.filter((date) => Number(date.slice(5, 7)) === index + 1).length);
    const value = month === 'all' ? dates.length : monthlyDays[Number(month) - 1] ?? 0;
    return { engineer, monthlyDays, total: dates.length, value };
  }).sort((first, second) => second.value - first.value || (first.engineer.fullName || first.engineer.email || '').localeCompare(second.engineer.fullName || second.engineer.email || '', 'vi')), [engineers, month]);
  const selected = rankedEngineers.find(({ engineer }) => engineer.id === engineerId) ?? rankedEngineers[0];
  useEffect(() => {
    if (!query.isSuccess) return;
    if (!engineerId && rankedEngineers.length) setEngineerId(rankedEngineers[0].engineer.id);
    else if (engineerId && !rankedEngineers.some(({ engineer }) => engineer.id === engineerId)) setEngineerId(rankedEngineers[0]?.engineer.id || '');
  }, [engineerId, query.isSuccess, rankedEngineers]);
  const visibleEngineers = useMemo(() => rankedEngineers.filter(({ engineer }) => (engineer.fullName || engineer.email || '').toLocaleLowerCase('vi').includes(search.trim().toLocaleLowerCase('vi'))), [rankedEngineers, search]);
  const maximum = Math.max(1, ...visibleEngineers.map(({ value }) => value));
  const individualMaximum = Math.max(1, ...(selected?.monthlyDays ?? []));
  const annualDays = selected?.total ?? 0;

  return <section className="min-w-0 rounded-xl border border-[#e8e3df] bg-white p-4">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div><h3 className="font-semibold text-[#303438]">Ngày làm việc theo kỹ sư · {year}</h3></div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-lg border border-[#e8e3df] bg-[#f8f6f4] p-1">
          <button aria-pressed={mode === 'compare'} className={`rounded-md px-3 py-1.5 text-xs font-semibold ${mode === 'compare' ? 'bg-white text-[#8f1d2c] shadow-sm' : 'text-[#68615e]'}`} onClick={() => setMode('compare')} type="button">So sánh kỹ sư</button>
          <button aria-pressed={mode === 'individual'} className={`rounded-md px-3 py-1.5 text-xs font-semibold ${mode === 'individual' ? 'bg-white text-[#8f1d2c] shadow-sm' : 'text-[#68615e]'}`} onClick={() => setMode('individual')} type="button">Từng kỹ sư</button>
        </div>
        <label className="flex items-center gap-2 text-xs font-semibold text-[#625c58]">Năm
          <NativeSelect className={reportFieldClass} onChange={(event) => setYear(Number(event.target.value))} value={year}>
            {Array.from({ length: 7 }, (_, index) => currentYear - 5 + index).map((optionYear) => <option key={optionYear} value={optionYear}>{optionYear}</option>)}
          </NativeSelect>
        </label>
        {mode === 'compare' ? <label className="flex items-center gap-2 text-xs font-semibold text-[#625c58]">Kỳ
          <NativeSelect className={reportFieldClass} onChange={(event) => setMonth(event.target.value)} value={month}>
            <option value="all">Cả năm</option>
            {Array.from({ length: 12 }, (_, index) => <option key={index} value={String(index + 1)}>Tháng {index + 1}</option>)}
          </NativeSelect>
        </label> : <label className="flex items-center gap-2 text-xs font-semibold text-[#625c58]">Kỹ sư
          <NativeSelect className={reportFieldClass} onChange={(event) => setEngineerId(event.target.value)} value={engineerId}>
            {rankedEngineers.map(({ engineer }) => <option key={engineer.id} value={engineer.id}>{engineer.fullName || engineer.email}</option>)}
          </NativeSelect>
        </label>}
      </div>
    </div>
    {query.isLoading ? <div className="grid min-h-40 place-items-center"><Loader2 className="animate-spin text-[#8f1d2c]" size={20} /></div>
      : query.error ? <Notice message={query.error instanceof Error ? query.error.message : 'Không tải được ngày làm việc.'} />
        : !rankedEngineers.length ? <ChartEmpty message="Chưa có danh sách kỹ sư." />
          : mode === 'compare' ? <div className="grid gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#77716c]"><span>{month === 'all' ? `Tổng ngày trong năm ${year}` : `Ngày làm việc tháng ${month}/${year}`} · {visibleEngineers.length} kỹ sư</span><Input aria-label="Tìm kỹ sư trong biểu đồ" className="h-8 w-48" onChange={(event) => setSearch(event.target.value)} placeholder="Tìm kỹ sư" value={search} /></div>
            {visibleEngineers.length ? <div className="overflow-x-auto rounded-lg bg-[#fbfaf9] px-5 pt-3">
              <div className="grid min-h-[260px] items-end gap-2 border-b border-[#e8e3df] pb-2" style={{ gridTemplateColumns: `repeat(${visibleEngineers.length}, minmax(56px, 1fr))`, minWidth: `${Math.max(560, visibleEngineers.length * 72)}px`, backgroundImage: 'linear-gradient(to top, transparent 24%, #ece8e4 25%, transparent 25.5%, transparent 49%, #ece8e4 50%, transparent 50.5%, transparent 74%, #ece8e4 75%, transparent 75.5%)' }}>
                {visibleEngineers.map(({ engineer, value }) => <div aria-label={`${engineer.fullName || engineer.email || 'Kỹ sư'}: ${value} ngày`} className="grid h-full grid-rows-[auto_1fr_auto] items-end gap-2 text-center" key={engineer.id} title={`${engineer.fullName || engineer.email || 'Kỹ sư'}: ${value} ngày`}>
                  <strong className="text-[10px] tabular-nums text-[#393532]">{value}</strong>
                  <div className="flex h-full items-end justify-center"><div className="w-8 rounded-t bg-[#8f1d2c] transition-[height]" style={{ height: value ? `${Math.max((value / maximum) * 100, 2)}%` : 0 }} /></div>
                  <span className="max-w-full truncate text-[10px] text-[#625c58]" title={engineer.fullName || engineer.email || ''}>{engineer.fullName || engineer.email || 'Chưa có tên'}</span>
                </div>)}
              </div>
            </div> : <ChartEmpty message="Không tìm thấy kỹ sư." />}
          </div> : selected ? <>
            <div className="mb-3 flex items-baseline gap-2"><strong className="text-2xl tabular-nums text-[#303438]">{annualDays}</strong><span className="text-xs text-[#77716c]">ngày trong năm {year}</span></div>
            <div className="grid grid-cols-6 gap-2 sm:grid-cols-12">
              {selected.monthlyDays.map((value, index) => <div className="grid min-w-0 justify-items-center gap-1.5" key={index}><span className="text-[10px] font-semibold tabular-nums text-[#625c58]">{value}</span><div className="flex h-32 w-full items-end justify-center rounded bg-[#f7f5f3] p-1"><div className="w-full max-w-8 rounded-t bg-[#8f1d2c] transition-[height]" style={{ height: value ? `${Math.max((value / individualMaximum) * 100, 4)}%` : 0 }} /></div><span className="text-[10px] text-[#77716c]">T{index + 1}</span></div>)}
            </div>
          </> : null}
  </section>;
}

function ChartEmpty({ message }: { message: string }) {
  return <div className="grid min-h-[148px] place-items-center rounded-lg bg-[#faf8f6] px-4 text-center text-sm text-[#77716c]">{message}</div>;
}

function DetailTable({ rows }: { rows: WorkReportRow[] }) {
  const pagination = usePagedRows(rows, 'details');
  if (!rows.length) return <ChartEmpty message="Không có phiếu phù hợp với bộ lọc." />;

  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
      <TableTitle count={rows.length} title="Chi tiết tất cả phiếu trong kỳ" />
      <div className="overflow-x-auto">
        <DataTable className="w-full min-w-[1100px] text-left text-sm">
          <thead className="text-xs uppercase text-[#667085]">
            <tr>
              <th className="border-b border-[#eef0f3] px-4 py-3">Phiếu</th>
              <th className="border-b border-[#eef0f3] px-4 py-3">Loại</th>
              <th className="border-b border-[#eef0f3] px-4 py-3">Ngày</th>
              <th className="border-b border-[#eef0f3] px-4 py-3">Kỹ sư</th>
              <th className="border-b border-[#eef0f3] px-4 py-3">Khách hàng</th>
              <th className="border-b border-[#eef0f3] px-4 py-3">Máy/model</th>
              <th className="border-b border-[#eef0f3] px-4 py-3">Nội dung</th>
              <th className="border-b border-[#eef0f3] px-4 py-3">Trạng thái</th>
            </tr>
          </thead>
          <tbody>
            {pagination.rows.map((row) => (
              <tr className="hover:bg-[#fafafa]" key={`${row.kind}-${row.id}`}>
                <td className="border-b border-[#f1f2f4] px-4 py-3 font-semibold text-[#202124]">
                  {workHref(row) ? <Link className="hover:text-primary" to={workHref(row)!}>{row.code}</Link> : row.code}
                </td>
                <td className="border-b border-[#f1f2f4] px-4 py-3">{workLabel(row.kind)}</td>
                <td className="border-b border-[#f1f2f4] px-4 py-3 text-[#667085]">{formatDate(row.date)}</td>
                <td className="border-b border-[#f1f2f4] px-4 py-3">{row.engineer}</td>
                <td className="border-b border-[#f1f2f4] px-4 py-3">{row.customerId ? <Link to={`/customers/${row.customerId}`}>{row.customer}</Link> : row.customer}</td>
                <td className="border-b border-[#f1f2f4] px-4 py-3">
                  <strong className="block">{row.machineCode}</strong>
                  <span className="text-xs text-[#667085]">{row.model} · {row.serialNumber}</span>
                </td>
                <td className="border-b border-[#f1f2f4] px-4 py-3 text-[#667085]">{row.note || row.title}</td>
                <td className="border-b border-[#f1f2f4] px-4 py-3">{displayLabel(row.status)}</td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      </div>
      <ReportTablePager {...pagination} label="phiếu" />
    </section>
  );
}

function CustomerDetailView({ customerId, onBack, report }: { customerId: string; onBack: () => void; report: TechnicalReport }) {
  const group = report.byCustomer.find((item) => item.id === customerId);
  const [kindFilter, setKindFilter] = useState<WorkKind | ''>('');

  const machineRows = useMemo(
    () =>
      report.byMachine.filter(
        (item) => item.customerId === customerId || (!item.customerId && group?.label && item.customer === group.label),
      ),
    [customerId, group, report.byMachine],
  );
  const workRows = useMemo(
    () =>
      [...report.rows]
        .filter((row) => row.customerId === customerId || (!row.customerId && group?.label && row.customer === group.label))
        .sort((first, second) => second.date.localeCompare(first.date)),
    [customerId, group, report.rows],
  );
  const visibleWorks = kindFilter ? workRows.filter((row) => row.kind === kindFilter) : workRows;
  const machinePagination = usePagedRows(machineRows, customerId);
  const workPagination = usePagedRows(visibleWorks, `${customerId}-${kindFilter || 'all'}`);

  if (!group) {
    return (
      <section className="rounded-xl border border-border bg-card p-5 shadow-sm">
        <button className="secondary-button" onClick={onBack} type="button">
          <ArrowLeft size={16} />
          Quay lại danh sách
        </button>
        <p className="mt-4 text-sm text-[#667085]">Không tìm thấy khách hàng trong kỳ báo cáo.</p>
      </section>
    );
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button className="secondary-button" onClick={onBack} type="button">
          <ArrowLeft size={16} />
          Quay lại danh sách
        </button>
        <button
          className="secondary-button"
          disabled={!workRows.length}
          onClick={() => exportRows(`bao-cao-khach-hang-${report.filters.from}-${report.filters.to}.xlsx`, workRows, `BÁO CÁO KHÁCH HÀNG - ${group.label}`, `${formatDate(report.filters.from)} - ${formatDate(report.filters.to)}`)}
          type="button"
        >
          <Download size={16} />
          Xuất Excel
        </button>
      </div>

      <section className="rounded-xl border border-border bg-card p-5 shadow-sm">
        <span className="text-xs font-semibold uppercase tracking-wide text-primary">Báo cáo theo khách hàng</span>
        <h2 className="mt-1 text-2xl font-semibold text-[#202124]">{group.label}</h2>
        <p className="mt-1 text-sm font-medium text-[#667085]">
          {group.total} việc · {group.machines} máy · gần nhất {formatDate(group.lastWorkedAt)} · {formatDate(report.filters.from)} - {formatDate(report.filters.to)}
        </p>
        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          <KindStat label="Lắp đặt" value={group.installation} />
          <KindStat label="Sửa chữa" value={group.repair} />
          <KindStat label="Bảo trì" value={group.maintenance} />
          <KindStat label="Demo" value={group.demo} />
          <KindStat label="Hỗ trợ ứng dụng" value={group.applicationSupport} />
        </div>
        {customerId && !customerId.startsWith('unknown') && customerId !== group.label ? (
          <Link className="secondary-button mt-4 inline-flex" to={`/customers/${customerId}`}>
            Mở hồ sơ khách hàng đầy đủ <ArrowLeft className="rotate-180" size={16} />
          </Link>
        ) : null}
      </section>

      <section className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
        <TableTitle count={machineRows.length} title={`Máy của ${group.label}`} />
        {machineRows.length ? (
          <div className="overflow-x-auto">
            <DataTable className="w-full min-w-[860px] text-left text-sm">
              <thead className="text-xs uppercase text-[#667085]">
                <tr>
                  {['Máy', 'Model', 'Khách hàng', 'Tỉnh', 'Tổng', 'Lắp đặt', 'Sửa chữa', 'Bảo trì', 'Demo', 'Hỗ trợ ứng dụng', 'Gần nhất'].map((header) => (
                    <th className="border-b border-[#eef0f3] px-4 py-3" key={header}>{header}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {machinePagination.rows.map((row) => (
                  <tr className="hover:bg-[#fafafa]" key={row.id}>
                    <td className="border-b border-[#f1f2f4] px-4 py-3">
                      <strong className="block text-[#202124]">{row.machineCode}</strong>
                      <span className="text-xs text-[#667085]">{row.serialNumber}</span>
                    </td>
                    <td className="border-b border-[#f1f2f4] px-4 py-3">{row.model}</td>
                    <td className="border-b border-[#f1f2f4] px-4 py-3">
                      {row.customerId ? <Link className="hover:text-primary" to={`/customers/${row.customerId}`}>{row.customer}</Link> : row.customer}
                    </td>
                    <td className="border-b border-[#f1f2f4] px-4 py-3 text-[#667085]">{row.province}</td>
                    <td className="border-b border-[#f1f2f4] px-4 py-3 font-semibold">{row.total}</td>
                    <td className="border-b border-[#f1f2f4] px-4 py-3">{row.installation}</td>
                    <td className="border-b border-[#f1f2f4] px-4 py-3">{row.repair}</td>
                    <td className="border-b border-[#f1f2f4] px-4 py-3">{row.maintenance}</td>
                    <td className="border-b border-[#f1f2f4] px-4 py-3">{row.demo}</td>
                    <td className="border-b border-[#f1f2f4] px-4 py-3">{row.deviceService}</td>
                    <td className="border-b border-[#f1f2f4] px-4 py-3">{row.applicationSupport}</td>
                    <td className="border-b border-[#f1f2f4] px-4 py-3 text-[#667085]">{formatDate(row.lastWorkedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </DataTable>
          </div>
        ) : (
          <div className="px-4 py-8 text-center text-sm text-[#667085]">Chưa có máy phát sinh trong kỳ.</div>
        )}
        <ReportTablePager {...machinePagination} label="máy" />
      </section>

      <section className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eef0f3] px-4 py-3">
          <h2 className="font-semibold text-[#202124]">Toàn bộ phiếu trong kỳ</h2>
          <div className="flex flex-wrap gap-1.5">
            {(['', 'installation', 'repair', 'maintenance', 'demo', 'deviceService', 'applicationSupport'] as const).map((kind) => (
              <Button
                className="min-h-8 px-2.5 text-xs"
                key={kind || 'all'}
                onClick={() => setKindFilter(kind)}
                type="button"
                size="sm"
                variant={kindFilter === kind ? 'default' : 'outline'}
              >
                {kind ? workLabel(kind) : 'Tất cả'}
              </Button>
            ))}
          </div>
        </div>
        {visibleWorks.length ? (
          <div className="overflow-x-auto">
            <DataTable className="w-full min-w-[980px] text-left text-sm">
              <thead className="text-xs uppercase text-[#667085]">
                <tr>
                  {['Phiếu', 'Loại', 'Ngày', 'Kỹ sư', 'Máy/model', 'Nội dung', 'Trạng thái'].map((header) => (
                    <th className="border-b border-[#eef0f3] px-4 py-3" key={header}>{header}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {workPagination.rows.map((row) => (
                  <tr className="hover:bg-[#fafafa]" key={`${row.kind}-${row.id}`}>
                    <td className="border-b border-[#f1f2f4] px-4 py-3 font-semibold text-[#202124]">
                      {workHref(row) ? <Link className="hover:text-primary" to={workHref(row)!}>{row.code}</Link> : row.code}
                    </td>
                    <td className="border-b border-[#f1f2f4] px-4 py-3">{workLabel(row.kind)}</td>
                    <td className="border-b border-[#f1f2f4] px-4 py-3 text-[#667085]">{formatDate(row.date)}</td>
                    <td className="border-b border-[#f1f2f4] px-4 py-3">{row.engineer}</td>
                    <td className="border-b border-[#f1f2f4] px-4 py-3">
                      <strong className="block">{row.machineCode}</strong>
                      <span className="text-xs text-[#667085]">{row.model} · {row.serialNumber}</span>
                    </td>
                    <td className="border-b border-[#f1f2f4] px-4 py-3 text-[#667085]">{row.note || row.title}</td>
                    <td className="border-b border-[#f1f2f4] px-4 py-3">{displayLabel(row.status)}</td>
                  </tr>
                ))}
              </tbody>
            </DataTable>
          </div>
        ) : (
          <div className="px-4 py-8 text-center text-sm text-[#667085]">Chưa có phiếu nào cho loại này trong kỳ.</div>
        )}
        <ReportTablePager {...workPagination} label="phiếu" />
      </section>
    </div>
  );
}

function KindStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md border border-border bg-muted/40 px-3 py-3">
      <span className="text-xs font-semibold text-[#667085]">{label}</span>
      <strong className="mt-1 block text-2xl leading-none text-[#202124]">{value}</strong>
    </div>
  );
}

function TableTitle({ count, title }: { count: number; title: string }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-[#eef0f3] px-4 py-3">
      <h2 className="font-semibold text-[#202124]">{title}</h2>
      <span className="text-xs font-semibold text-[#667085]">{count} kết quả</span>
    </div>
  );
}

function usePagedRows<T>(rows: T[], resetKey: string) {
  const [page, setPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(rows.length / reportTablePageSize));
  const currentPage = Math.min(page, totalPages);
  const pagedRows = rows.slice((currentPage - 1) * reportTablePageSize, currentPage * reportTablePageSize);

  useEffect(() => {
    setPage(1);
  }, [resetKey, rows.length]);

  useEffect(() => {
    setPage((current) => Math.min(current, totalPages));
  }, [totalPages]);

  return {
    disabled: false,
    page: currentPage,
    pageSize: reportTablePageSize,
    rows: pagedRows,
    total: rows.length,
    totalPages,
    onPageChange: setPage,
  };
}

function ReportTablePager({
  disabled,
  label,
  page,
  pageSize,
  total,
  totalPages,
  onPageChange,
}: {
  disabled: boolean;
  label: string;
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}) {
  return <PaginationBar count={total} itemLabel={label} loading={disabled} onPageChange={onPageChange} page={page} pageSize={pageSize} totalPages={totalPages} />;
}

function EmptyRow({ colSpan, show }: { colSpan: number; show: boolean }) {
  if (!show) return null;
  return (
    <tr>
      <td className="px-4 py-8 text-center text-sm text-[#667085]" colSpan={colSpan}>Không có dữ liệu trong kỳ này.</td>
    </tr>
  );
}

function LoadingState() {
  return (
    <div role="status" className="grid min-h-[320px] place-items-center rounded-xl border border-dashed border-border bg-muted/30 text-sm font-medium text-muted-foreground">
      <span className="inline-flex items-center gap-2"><Loader2 className="spin-icon" size={18} />Đang tổng hợp báo cáo</span>
    </div>
  );
}

function buildFilterOptions(report?: TechnicalReport) {
  return {
    engineers: (report?.filters.engineers ?? []).map((item) => ({ id: item.id, label: [item.fullName || item.email, item.region?.name].filter(Boolean).join(' - ') })),
    customers: uniqueOptions(report?.filters.customers ?? []),
    models: uniqueOptions(report?.filters.models ?? []),
    provinces: uniqueOptions(report?.filters.provinces ?? []),
  };
}

function uniqueOptions(options: Array<{ id: string; label: string }>) {
  const map = new Map<string, { id: string; label: string }>();
  options.filter((item) => item.id && item.label).forEach((item) => map.set(item.id, item));
  return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label, 'vi'));
}

function buildTrendBuckets(rows: WorkReportRow[], from: string, to: string) {
  const periodDays = Math.ceil((new Date(`${to}T00:00:00`).getTime() - new Date(`${from}T00:00:00`).getTime()) / 86400000);
  const mode = periodDays > 180 ? 'month' : periodDays > 35 ? 'week' : 'day';
  const groups = new Map<string, { total: number; counts: Record<WorkKind, number> }>();
  const cursor = new Date(`${from}T00:00:00`);
  const end = new Date(`${to}T00:00:00`);
  if (mode === 'month') cursor.setDate(1);
  if (mode === 'week') cursor.setDate(cursor.getDate() - ((cursor.getDay() + 6) % 7));
  while (cursor <= end) {
    const key = mode === 'month' ? `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-01` : toDateInput(cursor);
    groups.set(key, { total: 0, counts: { installation: 0, repair: 0, maintenance: 0, demo: 0, deviceService: 0, applicationSupport: 0 } });
    if (mode === 'month') cursor.setMonth(cursor.getMonth() + 1);
    else cursor.setDate(cursor.getDate() + (mode === 'week' ? 7 : 1));
  }
  rows.forEach((row) => {
    const date = new Date(`${dateKey(row.date)}T00:00:00`);
    if (Number.isNaN(date.getTime())) return;
    let key = toDateInput(date);
    if (mode === 'week') {
      const monday = new Date(date);
      monday.setDate(date.getDate() - ((date.getDay() + 6) % 7));
      key = toDateInput(monday);
    } else if (mode === 'month') {
      key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-01`;
    }
    const bucket = groups.get(key) ?? { total: 0, counts: { installation: 0, repair: 0, maintenance: 0, demo: 0, deviceService: 0, applicationSupport: 0 } };
    bucket.total += 1;
    bucket.counts[row.kind] += 1;
    groups.set(key, bucket);
  });
  return Array.from(groups.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, { total, counts }]) => ({ label: mode === 'month' ? formatMonth(key) : mode === 'week' ? `Tuần ${formatShortDate(key)}` : formatShortDate(key), total, counts }));
}

function workHref(row: WorkReportRow) {
  if (row.kind === 'installation') return `/installations/${row.id}/update`;
  if (row.kind === 'repair') return `/repairs/${row.id}/update`;
  if (row.kind === 'maintenance') return `/maintenance/${row.id}/update`;
  return null;
}

function workLabel(kind: WorkKind) {
  if (kind === 'installation') return 'Lắp đặt';
  if (kind === 'repair') return 'Sửa chữa';
  if (kind === 'maintenance') return 'Bảo trì';
  if (kind === 'demo') return 'Demo';
  if (kind === 'deviceService') return 'Nhận/trả thiết bị';
  return 'Hỗ trợ ứng dụng';
}

function normalizeView(value: string | null): ReportView {
  return reportViews.includes(value as ReportView) || value === 'customer' ? (value as ReportView) : 'summary';
}

function currentMonthRange() {
  const now = new Date();
  return {
    from: toDateInput(new Date(now.getFullYear(), now.getMonth(), 1)),
    to: toDateInput(new Date(now.getFullYear(), now.getMonth() + 1, 0)),
  };
}

function currentQuarterRange() {
  const now = new Date();
  const quarterStartMonth = Math.floor(now.getMonth() / 3) * 3;
  return {
    from: toDateInput(new Date(now.getFullYear(), quarterStartMonth, 1)),
    to: toDateInput(new Date(now.getFullYear(), quarterStartMonth + 3, 0)),
  };
}

function currentYearRange() {
  const now = new Date();
  return { from: toDateInput(new Date(now.getFullYear(), 0, 1)), to: toDateInput(now) };
}

function currentFiveYearsRange() {
  const now = new Date();
  return { from: toDateInput(new Date(now.getFullYear() - 4, 0, 1)), to: toDateInput(now) };
}

function inferPeriodPreset(from: string, to: string): 'month' | 'quarter' | 'year' | 'fiveYears' | 'custom' {
  const month = currentMonthRange();
  if (from === month.from && to === month.to) return 'month';
  const quarter = currentQuarterRange();
  if (from === quarter.from && to === quarter.to) return 'quarter';
  const year = currentYearRange();
  if (from === year.from && to === year.to) return 'year';
  const fiveYears = currentFiveYearsRange();
  if (from === fiveYears.from && to === fiveYears.to) return 'fiveYears';
  return 'custom';
}

function toDateInput(date: Date) {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatDate(value?: string | null) {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('vi-VN');
}

function formatShortDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function formatMonth(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return `${String(date.getMonth() + 1).padStart(2, '0')}/${String(date.getFullYear()).slice(-2)}`;
}

function dateKey(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toISOString().slice(0, 10);
}

function setOrDelete(params: URLSearchParams, key: string, value: string) {
  if (value) params.set(key, value);
  else params.delete(key);
}

export function engineerColumns(row: Pick<WorkReportRow, 'engineerId' | 'engineers' | 'engineer'>) {
  const primary = row.engineers?.find(({ id }) => id === row.engineerId);
  const collaborators = row.engineers?.filter(({ id }) => id !== row.engineerId) ?? [];
  return [
    primary?.name ?? (row.engineerId && !row.engineers ? row.engineer : ''),
    collaborators.map(({ name }) => name).join(', '),
  ];
}

function exportRows(filename: string, rows: WorkReportRow[], title: string, subtitle: string) {
  const headers = ['Mã phiếu', 'Loại', 'Ngày ghi nhận', 'Ngày hẹn', 'Ngày hoàn thành', 'Duyệt phiếu', 'Kỹ sư chính', 'Người phối hợp', 'Khách hàng', 'Tỉnh', 'Máy', 'Model', 'Số sê-ri', 'Nội dung', 'Trạng thái'];
  exportReportXlsx({
    columns: headers,
    filename,
    rows: rows.map((row) => [
      row.code,
      workLabel(row.kind),
      formatDate(row.activityDate ?? row.date),
      row.scheduledDate ? formatDate(row.scheduledDate) : '',
      row.completedAt ? formatDate(row.completedAt) : '',
      row.reviewStatus ? displayLabel(row.reviewStatus) : '',
      ...engineerColumns(row),
      row.customer,
      row.province,
      row.machineCode,
      row.model,
      row.serialNumber,
      row.note || row.title,
      displayLabel(row.status),
    ]),
    sheetName: 'Bao cao',
    subtitle,
    title,
  });
}
