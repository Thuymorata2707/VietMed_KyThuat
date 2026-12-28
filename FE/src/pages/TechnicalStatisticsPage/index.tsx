import { DataTable } from '@/components/DataTable';
import { PaginationBar, SearchField } from '@/components/DataListControls';
import { NativeSelect } from '@/components/ui/native-select';
import { ArrowLeft, Download, Loader2, Search } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ApiUser, Paginated, apiFetch } from '../../api';
import { RoleName } from '../../auth/roles';
import { DateInput } from '../../components/DateInput';
import { Notice } from '../../components/Notice';
import { PageFrame } from '../../components/PageFrame';
import { ReportsHubHeader } from '../../components/ReportsHubHeader';
import { exportReportXlsx } from '../../utils/xlsxExport';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { EngineerAvatar } from '../../components/EngineerAvatar';

type TechnicalStatisticsPageProps = { currentRole: RoleName; user: ApiUser };
type WorkKind = 'installation' | 'repair' | 'maintenance' | 'demo' | 'deviceService' | 'applicationSupport';
type WorkRow = {
  id: string;
  code: string;
  kind: WorkKind;
  title: string;
  status: string;
  date: string;
  engineer: string;
  customerId: string | null;
  customer: string;
  province: string;
  machineId: string | null;
  machineModelId: string | null;
  model: string;
  machineCode: string;
  serialNumber: string;
  note?: string | null;
};
type ActivityGroup = {
  id: string;
  label: string;
  total: number;
  installation: number;
  repair: number;
  maintenance: number;
  demo: number;
  customers: number;
  machines: number;
  lastWorkedAt: string | null;
};
type MachineGroup = {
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
  lastWorkedAt: string | null;
};
type TechnicalReport = {
  filters: { from: string; to: string; engineers?: Array<{ id: string; fullName?: string | null; email: string; region?: { name: string } | null; engineerProfile?: { photoUrl?: string | null } | null }> };
  summary: { total: number; installations: number; repairs: number; maintenances: number; demos: number; customers: number; machines: number };
  byEngineer: ActivityGroup[];
  byCustomer: ActivityGroup[];
  byModel: ActivityGroup[];
  byMachine: MachineGroup[];
  rows: WorkRow[];
};
type ModelReport = {
  model: { id: string; name: string; code?: string | null; manufacturer?: string | null; businessLine?: string | null; productIndustry?: string | null };
  summary: { installations: number; repairs: number; maintenances: number; demos: number; customers: number; machines: number };
  machines: Array<{ id: string; label: string; serialNumber: string; model: string; customerId: string | null; customer: string; province: string; installations: number; repairs: number; maintenances: number; demos: number; lastWorkedAt: string | null }>;
  workRows: WorkRow[];
};

const today = new Date();
const defaultFrom = toDateInput(new Date(today.getFullYear(), today.getMonth(), 1));
const defaultTo = toDateInput(today);

export function TechnicalStatisticsPage({ currentRole, user }: TechnicalStatisticsPageProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const isAdmin = currentRole === 'admin';
  const [from, setFrom] = useState(searchParams.get('from') || defaultFrom);
  const [to, setTo] = useState(searchParams.get('to') || defaultTo);
  const [engineerId, setEngineerId] = useState(searchParams.get('engineerId') || (isAdmin ? '' : user.id));
  const [view, setView] = useState<'models' | 'machines'>(searchParams.get('view') === 'machines' ? 'machines' : 'models');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 20;
  const selectedModelId = searchParams.get('modelId') || '';
  const reportParams = new URLSearchParams({ from, to });
  if (engineerId) reportParams.set('engineerId', engineerId);

  const engineersQuery = useQuery({
    enabled: isAdmin,
    queryKey: ['technical-statistics', 'engineers'],
    queryFn: async ({ signal }) => {
      const result = await apiFetch<Paginated<ApiUser>>('/users?limit=100&status=ACTIVE', { signal });
      return (result.data ?? []).filter((engineer) => engineer.role?.name === 'engineer' || engineer.engineerProfile);
    },
  });
  const reportQuery = useQuery({
    queryKey: ['technical-analysis', reportParams.toString()],
    queryFn: ({ signal }) => apiFetch<TechnicalReport>(`/reports/technical?${reportParams.toString()}`, { signal }),
    retry: false,
  });
  const modelQuery = useQuery({
    enabled: Boolean(selectedModelId),
    queryKey: ['technical-analysis', 'model', selectedModelId, from, to],
    queryFn: ({ signal }) => apiFetch<ModelReport>(`/reports/models/${encodeURIComponent(selectedModelId)}?from=${from}&to=${to}`, { signal }),
  });

  const report = reportQuery.data;
  const selectedModel = modelQuery.data;
  const loading = reportQuery.isLoading || reportQuery.isFetching || modelQuery.isFetching || engineersQuery.isFetching;
  const error = [reportQuery.error, modelQuery.error, engineersQuery.error].find((item) => item instanceof Error) as Error | undefined;
  const modelRows = useMemo(() => filterRows(report?.byModel ?? [], search, (row) => row.label), [report, search]);
  const machineRows = useMemo(() => filterRows(report?.byMachine ?? [], search, (row) => [row.machineCode, row.serialNumber, row.model, row.customer].join(' ')), [report, search]);
  const visibleRows = view === 'models' ? modelRows : machineRows;
  const totalPages = Math.max(1, Math.ceil(visibleRows.length / pageSize));
  const pagedRows = visibleRows.slice((page - 1) * pageSize, page * pageSize);
  const selectedMachine = selectedModelId ? null : searchParams.get('machineKey') || '';
  const machine = selectedMachine ? report?.byMachine.find((row) => row.id === selectedMachine) ?? null : null;
  const selectedMachineWorks = machine ? (report?.rows ?? []).filter((row) => machineKey(row) === machine.id).sort((first, second) => second.date.localeCompare(first.date)) : [];
  const monthlyActivity = useMemo(() => buildMonthlyActivity(report?.rows ?? [], from, to), [report, from, to]);
  const installedMachineCount = useMemo(() => countInstalledMachines(report?.rows ?? []), [report]);
  const engineerChart = useMemo(() => [...(report?.byEngineer ?? [])].sort((a, b) => b.total - a.total).slice(0, 6), [report]);
  const customerChart = useMemo(() => [...(report?.byCustomer ?? [])].sort((a, b) => b.total - a.total).slice(0, 6), [report]);
  const modelChart = useMemo(() => [...(report?.byModel ?? [])].sort((a, b) => b.machines - a.machines || b.total - a.total).slice(0, 6), [report]);

  function updateParams(next: { from?: string; to?: string; engineerId?: string; view?: 'models' | 'machines'; modelId?: string; machineKey?: string }) {
    const params = new URLSearchParams();
    params.set('from', next.from ?? from);
    params.set('to', next.to ?? to);
    const nextEngineerId = next.engineerId ?? engineerId;
    if (nextEngineerId) params.set('engineerId', nextEngineerId);
    params.set('view', next.view ?? view);
    const nextModelId = next.modelId === undefined ? selectedModelId : next.modelId;
    if (nextModelId) params.set('modelId', nextModelId);
    const nextMachineKey = next.machineKey === undefined ? searchParams.get('machineKey') || '' : next.machineKey;
    if (nextMachineKey) params.set('machineKey', nextMachineKey);
    setSearchParams(params, { replace: true });
    if (next.from !== undefined) setFrom(next.from);
    if (next.to !== undefined) setTo(next.to);
    if (next.engineerId !== undefined) setEngineerId(next.engineerId);
    if (next.view !== undefined) setView(next.view);
    setPage(1);
  }

  function exportCurrent() {
    if (!report) return;
    if (selectedModel) {
      exportReportXlsx({
        columns: ['Ngày ghi nhận', 'Loại việc', 'Mã phiếu', 'Khách hàng', 'Máy', 'Kỹ sư', 'Nội dung'],
        filename: `model-${safeFilename(selectedModel.model.code || selectedModel.model.name)}-${from}-${to}.xlsx`,
        rows: selectedModel.workRows.map((row) => [formatDate(row.date), workLabel(row.kind), row.code, row.customer, [row.machineCode, row.serialNumber].filter(Boolean).join(' · '), row.engineer, row.note || row.title]),
        sheetName: 'Chi tiet model',
        subtitle: `${formatDate(from)} – ${formatDate(to)}`,
        title: `PHÂN TÍCH MODEL ${selectedModel.model.name}`,
      });
      return;
    }
    exportReportXlsx({
      columns: view === 'models' ? ['Model', 'Khách hàng', 'Máy', 'Lượt lắp', 'Phiếu sửa chữa', 'Lịch bảo trì', 'Hoạt động gần nhất'] : ['Mã máy', 'S/N', 'Model', 'Khách hàng', 'Tỉnh', 'Lượt lắp', 'Phiếu sửa chữa', 'Lịch bảo trì', 'Hoạt động gần nhất'],
      filename: `phan-tich-ky-thuat-${from}-${to}.xlsx`,
      rows: visibleRows.map((row) => view === 'models'
        ? [(row as ActivityGroup).label, (row as ActivityGroup).customers, (row as ActivityGroup).machines, (row as ActivityGroup).installation, (row as ActivityGroup).repair, (row as ActivityGroup).maintenance, formatDate((row as ActivityGroup).lastWorkedAt)]
        : [(row as MachineGroup).machineCode, (row as MachineGroup).serialNumber, (row as MachineGroup).model, (row as MachineGroup).customer, (row as MachineGroup).province, (row as MachineGroup).installation, (row as MachineGroup).repair, (row as MachineGroup).maintenance, formatDate((row as MachineGroup).lastWorkedAt)]),
      sheetName: view === 'models' ? 'Theo model' : 'Theo may',
      subtitle: `${formatDate(from)} – ${formatDate(to)}`,
      title: 'PHÂN TÍCH KỸ THUẬT',
    });
  }

  return (
    <PageFrame>
      <ReportsHubHeader active="operations" currentRole={currentRole} from={from} to={to} engineerId={engineerId} />

      <Card className="grid gap-3 p-4 md:grid-cols-4">
        <DateInput className="grid gap-1.5 text-sm font-semibold text-[#333333]" label="Từ ngày" onChange={(value) => updateParams({ from: value, modelId: '', machineKey: '' })} value={from} />
        <DateInput className="grid gap-1.5 text-sm font-semibold text-[#333333]" label="Đến ngày" onChange={(value) => updateParams({ to: value, modelId: '', machineKey: '' })} value={to} />
        {isAdmin ? (
          <label className="grid gap-1.5 text-sm font-semibold text-[#333333]">Kỹ sư
            <NativeSelect className={fieldClass} onChange={(event) => updateParams({ engineerId: event.target.value, modelId: '', machineKey: '' })} value={engineerId}>
              <option value="">Tất cả kỹ sư</option>
              {(engineersQuery.data ?? []).map((engineer) => <option key={engineer.id} value={engineer.id}>{engineer.fullName || engineer.email}</option>)}
            </NativeSelect>
          </label>
        ) : <div className="grid content-end gap-1.5 text-sm"><span className="font-semibold text-[#666666]">Kỹ sư</span><strong className="flex min-h-11 items-center rounded-xl border border-[#e5e5e5] bg-[#fafafa] px-3">{user.fullName || user.email}</strong></div>}
        <div className="flex items-end gap-2">
          <Button variant="outline" disabled={!report} onClick={exportCurrent} type="button"><Download size={16} />Xuất Excel</Button>
          {selectedModelId || selectedMachine ? <Button variant="outline" onClick={() => updateParams({ modelId: '', machineKey: '' })} type="button"><ArrowLeft size={16} />Quay lại phân tích</Button> : null}
        </div>
      </Card>

      {error ? <div className="flex flex-wrap items-center gap-2"><Notice message={error.message} /><Button variant="outline" disabled={loading} onClick={() => void reportQuery.refetch()} type="button">Thử tải lại</Button></div> : null}
      {loading && !report ? <Card className="grid min-h-64 place-items-center gap-2 text-sm font-medium text-muted-foreground shadow-none"><Loader2 className="spin-icon" size={22} />Đang tải dữ liệu kỹ thuật</Card> : null}

      {report && !selectedModelId && !selectedMachine ? (
        <>
          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
            <Metric label="Lượt lắp đặt" value={report.summary.installations} />
            <Metric label="Máy có hồ sơ lắp đặt" value={installedMachineCount} />
            <Metric label="Phiếu sửa chữa" value={report.summary.repairs} />
            <Metric label="Lịch bảo trì" value={report.summary.maintenances} />
            <Metric label="Phiếu demo" value={report.summary.demos} />
            <Metric label="Máy phát sinh hoạt động" value={report.summary.machines} />
          </section>

          <section className="grid gap-4 xl:grid-cols-2" aria-label="Biểu đồ phân tích hoạt động">
            <ChartPanel title="Hoạt động theo thời gian" description={`Số hồ sơ ghi nhận theo ${monthlyActivity.length && (new Date(`${to}T00:00:00`).getTime() - new Date(`${from}T00:00:00`).getTime()) / 86400000 + 1 <= 45 ? 'ngày' : 'tháng'} trong kỳ lọc`}>
              <MonthlyActivityChart items={monthlyActivity} />
            </ChartPanel>
            <ChartPanel title="Khối lượng theo kỹ sư" description="6 kỹ sư có nhiều hồ sơ nhất trong kỳ">
              <HorizontalBars items={engineerChart.map((item) => ({ label: item.label, value: item.total, detail: `${item.customers} khách · ${item.machines} máy`, avatar: true, photoUrl: report.filters.engineers?.find((engineer) => engineer.id === item.id)?.engineerProfile?.photoUrl }))} empty="Chưa có hồ sơ theo kỹ sư." />
            </ChartPanel>
            <ChartPanel title="Khách hàng phát sinh hoạt động" description="Khách hàng được sắp theo số hồ sơ">
              <HorizontalBars items={customerChart.map((item) => ({ label: item.label, value: item.total, detail: `${item.machines} máy · ${item.installation} lượt lắp` }))} empty="Chưa có hoạt động theo khách hàng." />
            </ChartPanel>
            <ChartPanel title="Máy theo model" description="Số máy có hoạt động, kèm tổng hồ sơ theo model">
              <HorizontalBars items={modelChart.map((item) => ({ label: item.label, value: item.machines, detail: `${item.total} hồ sơ · ${item.installation} lượt lắp` }))} empty="Chưa có hoạt động theo model." valueLabel="máy" />
            </ChartPanel>
          </section>

          <section className="overflow-hidden rounded-2xl border border-[#e5e5e5] bg-white">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eeeeee] px-4 py-3">
              <div><h2 className="font-semibold text-[#1f1f1f]">{view === 'models' ? 'Hoạt động theo model' : 'Hoạt động theo máy'}</h2><span className="mt-1 inline-flex rounded-full bg-[#f4f4f5] px-2 py-0.5 text-xs font-semibold text-[#666666]">{visibleRows.length}</span></div>
              <div className="flex flex-wrap items-center gap-2">
                <SearchField ariaLabel="Tìm hoạt động" className="min-w-[220px]" onChange={(value) => { setSearch(value); setPage(1); }} onClear={() => { setSearch(''); setPage(1); }} placeholder={view === 'models' ? 'Tìm model, mã…' : 'Tìm máy, S/N, khách…'} value={search} />
                <div className="flex rounded-xl border border-[#e5e5e5] p-1">
                  <button className={view === 'models' ? activeTabClass : tabClass} onClick={() => updateParams({ view: 'models', machineKey: '' })} type="button">Theo model</button>
                  <button className={view === 'machines' ? activeTabClass : tabClass} onClick={() => updateParams({ view: 'machines', machineKey: '' })} type="button">Theo máy</button>
                </div>
              </div>
            </div>
            <div className="overflow-x-auto">
              {view === 'models' ? (
                <DataTable className="w-full min-w-[800px] border-collapse text-left text-sm">
                  <thead className="bg-[#fafafa] text-xs font-semibold text-[#666666]"><tr>{['Model', 'Khách hàng', 'Máy', 'Lượt lắp', 'Phiếu sửa chữa', 'Lịch bảo trì', 'Demo', 'Hoạt động gần nhất'].map((label) => <th className="border-b border-[#eeeeee] px-4 py-3" key={label}>{label}</th>)}</tr></thead>
                  <tbody>
                    {pagedRows.map((item) => { const row = item as ActivityGroup; return <tr className="border-b border-[#f1f1f1] last:border-0 hover:bg-[#fafafa]" key={row.id}><td className="px-4 py-3"><button className="font-semibold text-[#991b2b] hover:underline" onClick={() => updateParams({ modelId: row.id, machineKey: '' })} type="button">{row.label}</button></td><td className="px-4 py-3 tabular-nums">{row.customers}</td><td className="px-4 py-3 tabular-nums">{row.machines}</td><td className="px-4 py-3 tabular-nums">{row.installation}</td><td className="px-4 py-3 tabular-nums">{row.repair}</td><td className="px-4 py-3 tabular-nums">{row.maintenance}</td><td className="px-4 py-3 tabular-nums">{row.demo}</td><td className="px-4 py-3">{formatDate(row.lastWorkedAt)}</td></tr>; })}
                    {!loading && !modelRows.length ? <EmptyRow colSpan={8} /> : null}
                  </tbody>
                </DataTable>
              ) : (
                <DataTable className="w-full min-w-[980px] border-collapse text-left text-sm">
                  <thead className="bg-[#fafafa] text-xs font-semibold text-[#666666]"><tr>{['Mã máy', 'Số sê-ri', 'Model', 'Khách hàng', 'Tỉnh', 'Lắp', 'Sửa', 'Bảo trì', 'Demo', 'Hoạt động gần nhất'].map((label) => <th className="border-b border-[#eeeeee] px-4 py-3" key={label}>{label}</th>)}</tr></thead>
                  <tbody>
                    {pagedRows.map((item) => { const row = item as MachineGroup; return <tr className="border-b border-[#f1f1f1] last:border-0 hover:bg-[#fafafa]" key={row.id}><td className="px-4 py-3"><button className="font-semibold text-[#991b2b] hover:underline" onClick={() => updateParams({ machineKey: row.id, modelId: '' })} type="button">{row.machineCode}</button></td><td className="px-4 py-3">{row.serialNumber}</td><td className="px-4 py-3">{row.model}</td><td className="px-4 py-3">{row.customerId ? <Link className="hover:text-[#991b2b]" to={`/customers/${row.customerId}`}>{row.customer}</Link> : row.customer}</td><td className="px-4 py-3">{row.province}</td><td className="px-4 py-3 tabular-nums">{row.installation}</td><td className="px-4 py-3 tabular-nums">{row.repair}</td><td className="px-4 py-3 tabular-nums">{row.maintenance}</td><td className="px-4 py-3 tabular-nums">{row.demo}</td><td className="px-4 py-3">{formatDate(row.lastWorkedAt)}</td></tr>; })}
                    {!loading && !machineRows.length ? <EmptyRow colSpan={10} /> : null}
                  </tbody>
                </DataTable>
              )}
            </div>
            <Pager count={visibleRows.length} page={page} pageSize={pageSize} totalPages={totalPages} onPageChange={setPage} />
          </section>
        </>
      ) : null}

      {selectedModelId ? (
        <ModelDetail model={selectedModel} loading={modelQuery.isFetching} error={modelQuery.error instanceof Error ? modelQuery.error.message : ''} onOpenMachine={(key) => updateParams({ machineKey: key, modelId: '' })} />
      ) : null}

      {machine ? (
        <MachineDetail machine={machine} rows={selectedMachineWorks} />
      ) : selectedMachine && report ? (
        <section className="rounded-2xl border border-[#e5e5e5] bg-white p-5 text-sm text-[#666666]">Không tìm thấy máy trong kỳ đã chọn.</section>
      ) : null}
    </PageFrame>
  );
}

function ModelDetail({ model, loading, error, onOpenMachine }: { model?: ModelReport; loading: boolean; error: string; onOpenMachine: (key: string) => void }) {
  if (loading && !model) return <section className="grid min-h-56 place-items-center rounded-2xl border border-[#e5e5e5] bg-white"><Loader2 className="spin-icon" size={20} />Đang tải model</section>;
  if (error) return <Notice message={error} />;
  if (!model) return null;
  return <div className="grid gap-4">
    <section className="rounded-2xl border border-[#e5e5e5] bg-white p-5"><span className="text-xs font-bold uppercase text-[#666666]">Model</span><h2 className="mt-1 text-xl font-bold text-[#1f1f1f]">{model.model.name}</h2><p className="mt-1 text-sm text-[#666666]">{[model.model.code, model.model.manufacturer, model.model.businessLine, model.model.productIndustry].filter(Boolean).join(' · ')}</p><div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-6"><Metric label="Lượt lắp đặt" value={model.summary.installations} /><Metric label="Phiếu sửa chữa" value={model.summary.repairs} /><Metric label="Lịch bảo trì" value={model.summary.maintenances} /><Metric label="Phiếu demo" value={model.summary.demos} /><Metric label="Khách hàng" value={model.summary.customers} /><Metric label="Máy" value={model.summary.machines} /></div></section>
    <section className="overflow-hidden rounded-2xl border border-[#e5e5e5] bg-white"><div className="border-b border-[#eeeeee] px-4 py-3"><h3 className="font-semibold">Máy thuộc model này</h3></div><div className="overflow-x-auto"><DataTable className="w-full min-w-[900px] border-collapse text-left text-sm"><thead className="bg-[#fafafa] text-xs font-semibold text-[#666666]"><tr>{['Máy', 'Số sê-ri', 'Khách hàng', 'Tỉnh', 'Lắp', 'Sửa', 'Bảo trì', 'Demo', 'Gần nhất'].map((label) => <th className="border-b border-[#eeeeee] px-4 py-3" key={label}>{label}</th>)}</tr></thead><tbody>{model.machines.map((row) => <tr className="border-b border-[#f1f1f1] last:border-0" key={row.id}><td className="px-4 py-3"><MachineLink id={row.id} label={row.label} /></td><td className="px-4 py-3">{row.serialNumber}</td><td className="px-4 py-3">{row.customerId ? <Link to={`/customers/${row.customerId}`}>{row.customer}</Link> : row.customer}</td><td className="px-4 py-3">{row.province}</td><td className="px-4 py-3">{row.installations}</td><td className="px-4 py-3">{row.repairs}</td><td className="px-4 py-3">{row.maintenances}</td><td className="px-4 py-3">{row.demos}</td><td className="px-4 py-3">{formatDate(row.lastWorkedAt)}</td></tr>)}{!model.machines.length ? <EmptyRow colSpan={9} /> : null}</tbody></DataTable></div></section>
    <WorkTable title="Lịch sử công việc trong kỳ" rows={model.workRows} />
  </div>;
}

function MachineDetail({ machine, rows }: { machine: MachineGroup; rows: WorkRow[] }) {
  const machineId = machine.id.startsWith('m:') ? machine.id.slice(2) : '';
  return <section className="overflow-hidden rounded-2xl border border-[#e5e5e5] bg-white"><div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#eeeeee] px-4 py-3"><div><span className="text-xs font-bold uppercase text-[#666666]">Lịch sử máy trong kỳ</span><h2 className="mt-1 font-semibold">{machine.machineCode} · {machine.serialNumber}</h2><p className="mt-1 text-sm text-[#666666]">{[machine.model, machine.customer, machine.province].filter(Boolean).join(' · ')}</p></div>{machineId ? <Link className="secondary-button compact" to={`/technical-machines/${machineId}`}>Mở hồ sơ máy</Link> : null}</div><div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4"><Metric label="Lượt lắp đặt" value={machine.installation} /><Metric label="Phiếu sửa chữa" value={machine.repair} /><Metric label="Lịch bảo trì" value={machine.maintenance} /><Metric label="Phiếu demo" value={machine.demo} /></div><WorkTable title="Các phiếu liên quan" rows={rows} /></section>;
}

function WorkTable({ title, rows }: { title: string; rows: WorkRow[] }) {
  return <section className="overflow-hidden rounded-2xl border border-[#e5e5e5] bg-white"><div className="border-b border-[#eeeeee] px-4 py-3"><h3 className="font-semibold">{title}</h3></div><div className="overflow-x-auto"><DataTable className="w-full min-w-[850px] border-collapse text-left text-sm"><thead className="bg-[#fafafa] text-xs font-semibold text-[#666666]"><tr>{['Ngày', 'Loại hồ sơ', 'Mã phiếu', 'Khách hàng', 'Máy', 'Kỹ sư', 'Trạng thái'].map((label) => <th className="border-b border-[#eeeeee] px-4 py-3" key={label}>{label}</th>)}</tr></thead><tbody>{rows.map((row) => <tr className="border-b border-[#f1f1f1] last:border-0" key={`${row.kind}-${row.id}`}><td className="px-4 py-3">{formatDate(row.date)}</td><td className="px-4 py-3">{workLabel(row.kind)}</td><td className="px-4 py-3 font-semibold">{row.code}</td><td className="px-4 py-3">{row.customerId ? <Link to={`/customers/${row.customerId}`}>{row.customer}</Link> : row.customer}</td><td className="px-4 py-3">{[row.machineCode, row.serialNumber].filter(Boolean).join(' · ')}</td><td className="px-4 py-3">{row.engineer}</td><td className="px-4 py-3">{row.status}</td></tr>)}{!rows.length ? <EmptyRow colSpan={7} /> : null}</tbody></DataTable></div></section>;
}

function MachineLink({ id, label }: { id: string; label: string }) {
  const machineId = id.startsWith('m:') ? id.slice(2) : '';
  return machineId ? <Link className="font-semibold text-[#991b2b] hover:underline" to={`/technical-machines/${machineId}`}>{label}</Link> : <strong>{label}</strong>;
}

type ChartItem = { label: string; value: number; detail: string; avatar?: boolean; photoUrl?: string | null };
type MonthlyItem = { label: string; installation: number; repair: number; maintenance: number; other: number };

function ChartPanel({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return <section className="min-w-0 rounded-xl border border-[#e5e5e5] bg-white p-4 sm:p-5"><div className="mb-4"><h2 className="font-semibold text-[#202124]">{title}</h2><p className="mt-1 text-xs text-[#667085]">{description}</p></div>{children}</section>;
}

function HorizontalBars({ items, empty, valueLabel = 'hồ sơ' }: { items: ChartItem[]; empty: string; valueLabel?: string }) {
  if (!items.length) return <div className="grid min-h-40 place-items-center text-sm text-[#667085]">{empty}</div>;
  const max = Math.max(1, ...items.map((item) => item.value));
  return <div className="grid gap-3">{items.map((item, index) => <div className="grid gap-1.5" key={`${item.label}-${index}`}>
    <div className="flex min-w-0 items-center justify-between gap-3 text-sm"><span className="flex min-w-0 items-center gap-2">{item.avatar ? <EngineerAvatar className="size-7 text-[9px]" name={item.label} photoUrl={item.photoUrl} /> : null}<span className="truncate font-medium text-[#343a40]" title={item.label}>{item.label}</span></span><strong className="shrink-0 tabular-nums text-[#202124]">{item.value.toLocaleString('vi-VN')} <span className="text-xs font-normal text-[#667085]">{valueLabel}</span></strong></div>
    <div className="h-2 overflow-hidden rounded-full bg-[#f0f1f2]" role="img" aria-label={`${item.label}: ${item.value} ${valueLabel}`}><div className="h-full rounded-full bg-[#9b2637]" style={{ width: `${Math.max(item.value ? 3 : 0, item.value / max * 100)}%` }} /></div>
    <p className="text-xs text-[#667085]">{item.detail}</p>
  </div>)}</div>;
}

function MonthlyActivityChart({ items }: { items: MonthlyItem[] }) {
  if (!items.length) return <div className="grid min-h-40 place-items-center text-sm text-[#667085]">Chưa có hoạt động trong kỳ.</div>;
  const max = Math.max(1, ...items.map((item) => item.installation + item.repair + item.maintenance + item.other));
  const segments = [
    { key: 'installation' as const, label: 'Lắp đặt', color: '#9b2637' },
    { key: 'repair' as const, label: 'Sửa chữa', color: '#d07839' },
    { key: 'maintenance' as const, label: 'Bảo trì', color: '#347b70' },
    { key: 'other' as const, label: 'Khác', color: '#8b91a0' },
  ];
  return <>
    <div className="flex min-h-40 items-end gap-2 overflow-x-auto border-b border-[#e8eaed] pb-2" role="img" aria-label="Biểu đồ số hồ sơ theo thời gian">
      {items.map((item) => {
        const total = item.installation + item.repair + item.maintenance + item.other;
        return <div className="flex h-36 min-w-8 flex-1 flex-col items-center justify-end gap-1" key={item.label} title={`${item.label}: ${total} hồ sơ`}>
          <span className="text-[10px] tabular-nums text-[#667085]">{total || ''}</span>
          <div className="flex w-full max-w-10 flex-col justify-end overflow-hidden rounded-t-sm" style={{ height: `${total ? Math.max(4, total / max * 112) : 0}px` }}>
            {segments.map((segment) => item[segment.key] ? <div key={segment.key} style={{ height: `${item[segment.key] / total * 100}%`, backgroundColor: segment.color }} /> : null)}
          </div>
          <span className="whitespace-nowrap text-[10px] text-[#667085]">{item.label}</span>
        </div>;
      })}
    </div>
    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2">{segments.map((segment) => <span className="inline-flex items-center gap-1.5 text-xs text-[#667085]" key={segment.key}><i className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: segment.color }} />{segment.label}</span>)}</div>
  </>;
}

function buildMonthlyActivity(rows: WorkRow[], from: string, to: string): MonthlyItem[] {
  const start = new Date(`${from}T00:00:00`);
  const end = new Date(`${to}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) return [];
  const daySpan = Math.floor((end.getTime() - start.getTime()) / 86400000) + 1;
  const daily = daySpan <= 45;
  const buckets = new Map<string, MonthlyItem>();
  const cursor = new Date(start);
  while (cursor <= end) {
    const key = daily ? toDateInput(cursor) : `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`;
    const label = daily ? `${cursor.getDate()}/${cursor.getMonth() + 1}` : new Intl.DateTimeFormat('vi-VN', { month: 'short', year: '2-digit' }).format(cursor);
    buckets.set(key, { label, installation: 0, repair: 0, maintenance: 0, other: 0 });
    if (daily) cursor.setDate(cursor.getDate() + 1);
    else cursor.setMonth(cursor.getMonth() + 1, 1);
  }
  for (const row of rows) {
    const datePart = row.date.slice(0, 10);
    const date = new Date(`${datePart}T00:00:00`);
    if (Number.isNaN(date.getTime())) continue;
    const key = daily ? datePart : datePart.slice(0, 7);
    const bucket = buckets.get(key);
    if (!bucket) continue;
    if (row.kind === 'installation') bucket.installation += 1;
    else if (row.kind === 'repair') bucket.repair += 1;
    else if (row.kind === 'maintenance') bucket.maintenance += 1;
    else bucket.other += 1;
  }
  return [...buckets.values()];
}

function countInstalledMachines(rows: WorkRow[]) {
  const machines = new Set<string>();
  for (const row of rows) {
    if (row.kind !== 'installation') continue;
    const key = row.machineId || (row.serialNumber && row.serialNumber !== '-' ? row.serialNumber : '') || (row.machineCode && row.machineCode !== '-' ? row.machineCode : '') || row.id;
    machines.add(key);
  }
  return machines.size;
}

function Metric({ label, value }: { label: string; value: number }) { return <div className="rounded-xl bg-[#fafafa] p-3"><span className="text-xs font-semibold text-[#666666]">{label}</span><strong className="mt-1 block text-2xl tabular-nums text-[#1f1f1f]">{value}</strong></div>; }
function Pager({ count, page, pageSize, totalPages, onPageChange }: { count: number; page: number; pageSize: number; totalPages: number; onPageChange: (value: number) => void }) { return <PaginationBar count={count} itemLabel="phiếu" onPageChange={onPageChange} page={page} pageSize={pageSize} totalPages={totalPages} />; }
function EmptyRow({ colSpan }: { colSpan: number }) { return <tr><td className="px-4 py-8 text-center text-sm text-[#666666]" colSpan={colSpan}>Không có dữ liệu trong khoảng thời gian đã chọn.</td></tr>; }
function filterRows<T>(rows: T[], value: string, getText: (row: T) => string) { const query = value.trim().toLocaleLowerCase('vi'); return query ? rows.filter((row) => getText(row).toLocaleLowerCase('vi').includes(query)) : rows; }
function machineKey(row: WorkRow) { if (row.machineId) return `m:${row.machineId}`; if (row.serialNumber && row.serialNumber !== '-') return `s:${row.serialNumber}`; if (row.machineCode && row.machineCode !== '-') return `c:${row.machineCode}`; return null; }
function workLabel(kind: WorkKind) { if (kind === 'installation') return 'Lắp đặt'; if (kind === 'repair') return 'Sửa chữa'; if (kind === 'maintenance') return 'Bảo trì'; if (kind === 'demo') return 'Demo'; if (kind === 'deviceService') return 'Nhận/trả thiết bị'; return 'Hỗ trợ ứng dụng'; }
function formatDate(value?: string | null) { if (!value) return '—'; const date = new Date(value); return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat('vi-VN').format(date); }
function toDateInput(date: Date) { return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`; }
function safeFilename(value: string) { return value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'model'; }

const fieldClass = 'h-10 rounded-md border-input bg-background px-3 text-sm font-medium text-foreground focus-visible:ring-ring/30';
const tabClass = 'rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted';
const activeTabClass = 'rounded-md bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground';
