import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ArrowUpRight, CheckCircle2, ChevronRight, ClipboardList, Loader2, RefreshCw } from 'lucide-react';
import { ApiUser, apiFetch } from '../../api';
import { RoleName } from '../../auth/roles';
import { Notice } from '../../components/Notice';
import { PageFrame } from '../../components/PageFrame';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { queryKeys } from '../../lib/queryKeys';
import './dashboard.css';

type Summary = {
  totalCustomers?: number;
  totalBusinessLines?: number;
  totalMachines?: number;
  verifiedMachines?: number;
  unverifiedMachines?: number;
  pendingReviewMachines?: number;
  machinesNeedingUpdate?: number;
  totalUsers?: number;
  activeMaintenances?: number;
  openMaintenances?: number;
  openInstallations?: number;
  openDemoLoans?: number;
  openDeviceServiceTickets?: number;
  openTicketsWithoutMachine?: number;
  returnedMachines?: number;
  machineStatusCounts?: Record<string, number>;
  machineInventoryStatusCounts?: Record<string, number>;
  repairStatusCounts?: Record<string, number>;
  maintenanceStatusCounts?: Record<string, number>;
};

type Period = '30days' | 'month' | 'year';
type TrendDay = { date: string; repair: number; maintenance: number; installation: number; demo: number; total: number };
type TechnicalStatistics = {
  summary: { total: number; completed: number; open: number; overdue: number };
  trend: TrendDay[];
  byEngineer: EngineerWork[];
};
type TrendPoint = { key: string; label: string; installation: number; repair: number; maintenance: number; demo: number };
type EngineerWork = {
  engineerId: string;
  engineerName: string;
  total: number;
  repair: number;
  maintenance: number;
  installation: number;
  demo: number;
  completed: number;
  open: number;
  overdue: number;
};

const PERIOD_LABELS: Record<Period, string> = { '30days': '30 ngày', month: 'Tháng này', year: 'Năm nay' };

export function DashboardPage({ role }: { role: RoleName; user: ApiUser }) {
  const [period, setPeriod] = useState<Period>('30days');
  const range = useMemo(() => getRange(period), [period]);
  const dashboardQuery = useQuery({
    queryKey: queryKeys.dashboard.overview,
    queryFn: () => apiFetch<Summary>('/dashboard/summary'),
  });
  const statisticsQuery = useQuery({
    queryKey: ['dashboard', 'activity-trend', period, range.from, range.to],
    queryFn: () => apiFetch<TechnicalStatistics>(`/dashboard/technical-statistics?from=${range.from}&to=${range.to}`),
  });

  const summary = dashboardQuery.data;
  const loading = dashboardQuery.isLoading;
  const refreshing = dashboardQuery.isFetching || statisticsQuery.isFetching;
  const error = dashboardQuery.error instanceof Error ? dashboardQuery.error.message : dashboardQuery.isError ? 'Không tải được dữ liệu tổng quan.' : '';
  const updatedAt = dashboardQuery.dataUpdatedAt
    ? new Date(dashboardQuery.dataUpdatedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
    : '--:--';

  const machineStatus = summary?.machineStatusCounts ?? {};
  const repairStatus = summary?.repairStatusCounts ?? {};
  const maintenanceStatus = summary?.maintenanceStatusCounts ?? {};
  const totalMachines = summary?.totalMachines ?? Object.values(machineStatus).reduce((sum, value) => sum + value, 0);
  const installedMachines = summary?.machineInventoryStatusCounts?.INSTALLED ?? 0;
  const openRepairs = ['PENDING', 'ASSIGNED', 'IN_PROGRESS', 'WAITING_PARTS'].reduce((sum, key) => sum + (repairStatus[key] ?? 0), 0);
  const openMaintenances = summary?.openMaintenances ?? ['SCHEDULED', 'ASSIGNED', 'IN_PROGRESS', 'OVERDUE'].reduce((sum, key) => sum + (maintenanceStatus[key] ?? 0), 0);
  const openWork = openRepairs + openMaintenances + (summary?.openInstallations ?? 0) + (summary?.openDemoLoans ?? 0) + (summary?.openDeviceServiceTickets ?? 0);
  const overdueMaintenances = maintenanceStatus.OVERDUE ?? 0;
  const trend = statisticsQuery.data?.trend ?? [];
  const chartPoints = useMemo(() => buildTrendPoints(trend, period, range.from, range.to), [trend, period, range.from, range.to]);
  const engineerWorks = statisticsQuery.data?.byEngineer ?? [];
  const trendSummary = statisticsQuery.data?.summary;
  const canOpenReports = role === 'admin' || role === 'manager';
  const priorityRows = [
    { label: 'Phiếu sửa chữa chờ nhận', detail: 'Chưa được phân công kỹ sư', value: repairStatus.PENDING ?? 0, href: '/service-tickets', tone: 'warning' },
    { label: 'Phiếu chưa gắn thiết bị', detail: 'Đang mở nhưng chưa liên kết hồ sơ máy', value: summary?.openTicketsWithoutMachine ?? 0, href: '/service-tickets', tone: 'neutral' },
  ].filter((item) => item.value > 0);

  const metrics = [
    { label: 'Công việc đang mở', value: openWork, unit: 'phiếu', href: '/service-tickets', tone: 'work' },
    { label: 'Bảo trì quá hạn', value: overdueMaintenances, unit: 'phiếu', href: '/service-tickets', tone: 'alert' },
    { label: 'Chờ xác minh', value: summary?.pendingReviewMachines ?? 0, unit: 'thiết bị', href: '/technical-machines', tone: 'review' },
    { label: 'Thiết bị đã lắp', value: installedMachines, unit: 'thiết bị', href: '/technical-machines?installState=INSTALLED', tone: 'assets' },
  ];

  const statusRows = [
    { label: 'Đang hoạt động', value: machineStatus.ACTIVE ?? 0, color: 'var(--dash-green)' },
    { label: 'Đang bảo trì', value: machineStatus.MAINTENANCE ?? 0, color: 'var(--dash-amber)' },
    { label: 'Đang sửa chữa', value: machineStatus.REPAIRING ?? 0, color: 'var(--dash-red)' },
    { label: 'Ngưng hoạt động', value: machineStatus.INACTIVE ?? 0, color: 'var(--dash-slate)' },
  ];

  return (
    <PageFrame>
      <main className="dashboard-page">
        <header className="dashboard-heading">
          <div>
            <h1>Tổng quan</h1>
            <p className="dashboard-subtitle">Hoạt động kỹ thuật <span aria-hidden="true">·</span> {range.caption}</p>
          </div>
          <div className="dashboard-heading-actions">
            <span className="dashboard-updated">Cập nhật lúc {updatedAt}</span>
            <Button className="dashboard-refresh" disabled={refreshing} onClick={() => { void dashboardQuery.refetch(); void statisticsQuery.refetch(); }} type="button" variant="outline">
              {refreshing ? <Loader2 className="spin-icon" size={15} /> : <RefreshCw size={15} />}
              Làm mới
            </Button>
          </div>
        </header>

        {error ? <Notice message={error} /> : null}

        <section className="dashboard-metrics" aria-label="Chỉ số vận hành">
          {metrics.map((metric) => (
            <Link className={`dashboard-metric metric-${metric.tone}`} key={metric.label} to={metric.href}>
              <span className="dashboard-metric-label">{metric.label}</span>
              <span className="dashboard-metric-reading"><strong className="dashboard-metric-value">{loading ? '—' : metric.value.toLocaleString('vi-VN')}</strong><small>{metric.unit}</small></span>
              <ArrowUpRight aria-hidden="true" className="dashboard-metric-arrow" size={16} />
            </Link>
          ))}
        </section>

        <section className="dashboard-content-grid">
          <Card className="dashboard-panel dashboard-trend-panel">
            <div className="dashboard-panel-head">
              <div><span className="dashboard-eyebrow">KHỐI LƯỢNG CÔNG VIỆC</span><h2>Hoạt động theo thời gian</h2></div>
              <div className="dashboard-period-switch" role="group" aria-label="Khoảng thời gian biểu đồ">
                {(Object.keys(PERIOD_LABELS) as Period[]).map((key) => <button aria-pressed={period === key} className={period === key ? 'is-selected' : ''} key={key} onClick={() => setPeriod(key)} type="button">{PERIOD_LABELS[key]}</button>)}
              </div>
            </div>
            <div className="dashboard-chart-summary">
              <span><strong>{statisticsQuery.isLoading ? '—' : (trendSummary?.total ?? 0).toLocaleString('vi-VN')}</strong> công việc trong kỳ</span>
              <span>Đơn vị: phiếu</span>
            </div>
            <TrendChart points={chartPoints} loading={statisticsQuery.isLoading} error={statisticsQuery.isError} />
            <div className="dashboard-chart-legend" aria-label="Chú giải biểu đồ">
              <span><i className="legend-installation" />Lắp đặt</span><span><i className="legend-repair" />Sửa chữa</span><span><i className="legend-maintenance" />Bảo trì</span><span><i className="legend-demo" />Demo / dùng thử</span>
            </div>
            <div className="dashboard-period-totals">
              <div><span>Lắp đặt</span><strong>{statisticsQuery.isLoading ? '—' : (trendSummary ? chartPoints.reduce((sum, point) => sum + point.installation, 0) : 0).toLocaleString('vi-VN')}</strong></div>
              <div><span>Sửa chữa</span><strong>{statisticsQuery.isLoading ? '—' : (trendSummary ? chartPoints.reduce((sum, point) => sum + point.repair, 0) : 0).toLocaleString('vi-VN')}</strong></div>
              <div><span>Bảo trì</span><strong>{statisticsQuery.isLoading ? '—' : (trendSummary ? chartPoints.reduce((sum, point) => sum + point.maintenance, 0) : 0).toLocaleString('vi-VN')}</strong></div>
              <div><span>Demo / dùng thử</span><strong>{statisticsQuery.isLoading ? '—' : (trendSummary ? chartPoints.reduce((sum, point) => sum + (point.demo ?? 0), 0) : 0).toLocaleString('vi-VN')}</strong></div>
              {canOpenReports ? <Link to={`/technical-statistics?from=${range.from}&to=${range.to}`}>Chi tiết thống kê <ChevronRight size={15} /></Link> : null}
            </div>
          </Card>

          <Card className="dashboard-panel dashboard-engineer-panel">
            <div className="dashboard-panel-head">
              <div><span className="dashboard-eyebrow">PHÂN BỔ CÔNG VIỆC</span><h2>Theo kỹ sư</h2><p>{engineerWorks.length} kỹ sư có việc trong kỳ</p></div>
              {role === 'admin' || role === 'engineer' ? <Link className="dashboard-panel-link" to="/engineer-performance">Hiệu suất <ArrowUpRight size={14} /></Link> : null}
            </div>
            <EngineerWorkChart engineers={engineerWorks} loading={statisticsQuery.isLoading} error={statisticsQuery.isError} />
          </Card>
        </section>

        <section className="dashboard-bottom-grid">
          <Card className="dashboard-panel dashboard-queue-panel">
            <div className="dashboard-panel-head"><div><span className="dashboard-eyebrow">ĐIỀU PHỐI</span><h2>Phiếu đang mở</h2></div><Link className="dashboard-panel-link" to="/service-tickets">Tất cả phiếu <ArrowUpRight size={14} /></Link></div>
            <div className="dashboard-work-list">
              <WorkRow label="Sửa chữa" value={openRepairs} href="/service-tickets" />
              <WorkRow label="Bảo trì" value={openMaintenances} href="/service-tickets" />
              <WorkRow label="Lắp đặt" value={summary?.openInstallations ?? 0} href="/installations" />
              <WorkRow label="Demo / dùng thử" value={summary?.openDemoLoans ?? 0} href="/demo-loans" />
              <WorkRow label="Nhận / trả thiết bị" value={summary?.openDeviceServiceTickets ?? 0} href="/service-tickets" />
            </div>
            <div className="dashboard-queue-attention">
              <div className="dashboard-attention-heading"><span className="dashboard-eyebrow">CẦN THEO DÕI</span><span>{priorityRows.length}</span></div>
              {priorityRows.length ? <div className="dashboard-priority-list">{priorityRows.map((item) => <Link className="dashboard-priority-row" key={item.label} to={item.href}><i className={`priority-mark tone-${item.tone}`} /><span><strong>{item.label}</strong><small>{item.detail}</small></span><b>{item.value.toLocaleString('vi-VN')}</b><ChevronRight size={15} /></Link>)}</div> : <div className="dashboard-empty"><CheckCircle2 size={17} /> Không có mục cần xử lý</div>}
            </div>
          </Card>

          <Card className="dashboard-panel dashboard-status-panel">
            <div className="dashboard-panel-head">
              <div><span className="dashboard-eyebrow">TÀI SẢN</span><h2>Tình trạng thiết bị</h2><p>{totalMachines.toLocaleString('vi-VN')} thiết bị trong phạm vi</p></div>
              <Link className="dashboard-panel-link" to="/technical-machines">Danh sách thiết bị <ArrowUpRight size={14} /></Link>
            </div>
            <div className="dashboard-status-overview"><strong>{loading ? '—' : (machineStatus.ACTIVE ?? 0).toLocaleString('vi-VN')}</strong><span>đang hoạt động</span><div className="dashboard-status-track" aria-hidden="true">{statusRows.map((row) => <span key={row.label} style={{ background: row.color, width: `${totalMachines ? Math.max(row.value ? 1 : 0, row.value / totalMachines * 100) : 0}%` }} />)}</div></div>
            <div className="dashboard-status-list">
              {statusRows.map((row) => <div className="dashboard-status-row" key={row.label}><span><i style={{ background: row.color }} />{row.label}</span><strong>{loading ? '—' : row.value.toLocaleString('vi-VN')}</strong></div>)}
            </div>
            <div className="dashboard-verification-line"><span>Hồ sơ đã xác minh</span><strong>{loading ? '—' : `${(summary?.verifiedMachines ?? 0).toLocaleString('vi-VN')} / ${totalMachines.toLocaleString('vi-VN')}`}</strong></div>
          </Card>
        </section>

      </main>
    </PageFrame>
  );
}

function TrendChart({ points, loading, error }: { points: TrendPoint[]; loading: boolean; error: boolean }) {
  const width = 1200;
  const height = 270;
  const margin = { top: 12, right: 16, bottom: 36, left: 48 };
  const plotWidth = width - margin.left - margin.right;
  const plotHeight = height - margin.top - margin.bottom;
  const maxValue = Math.max(0, ...points.map((point) => point.installation + point.repair + point.maintenance + (point.demo ?? 0)));
  const scaleMax = Math.max(4, Math.ceil(maxValue / 4) * 4);
  const y = (value: number) => margin.top + plotHeight - value / scaleMax * plotHeight;
  const series = [
    { key: 'installation', label: 'lắp đặt', color: '#941b2a' },
    { key: 'repair', label: 'sửa chữa', color: '#647e8b' },
    { key: 'maintenance', label: 'bảo trì', color: '#688a79' },
    { key: 'demo', label: 'demo / dùng thử', color: '#ad8654' },
  ] as const;
  const labelIndexes = points.length <= 7 ? points.map((_, index) => index) : Array.from(new Set([0, Math.round((points.length - 1) / 4), Math.round((points.length - 1) / 2), Math.round((points.length - 1) * 3 / 4), points.length - 1]));
  const slotWidth = points.length ? plotWidth / points.length : plotWidth;
  const barWidth = Math.min(28, slotWidth * 0.68);
  const baseline = y(0);

  if (error) return <div className="dashboard-chart-message">Không tải được dữ liệu biểu đồ.</div>;
  if (loading) return <div className="dashboard-chart-message"><Loader2 className="spin-icon" size={18} /> Đang tải số liệu</div>;
  if (!points.length) return <div className="dashboard-chart-message">Không có dữ liệu trong khoảng thời gian này.</div>;

  return (
    <div className="dashboard-chart-wrap">
      <svg aria-label="Biểu đồ cột số công việc lắp đặt, sửa chữa, bảo trì và demo theo thời gian" className="dashboard-trend-chart" role="img" viewBox={`0 0 ${width} ${height}`}>
        {[0, 1, 2, 3, 4].map((step) => {
          const value = scaleMax * step / 4;
          const cy = y(value);
          return <g key={step}><line x1={margin.left} x2={width - margin.right} y1={cy} y2={cy} className="chart-grid-line" /><text x={margin.left - 10} y={cy + 4} textAnchor="end" className="chart-axis-label">{Math.round(value)}</text></g>;
        })}
        {points.map((point, index) => {
          const x = margin.left + index * slotWidth + (slotWidth - barWidth) / 2;
          let accumulated = 0;
          return <g key={point.key}>{series.map((item) => {
            const value = point[item.key] ?? 0;
            const barHeight = value ? Math.max(2, value / scaleMax * plotHeight - (accumulated ? 2 : 0)) : 0;
            const barY = baseline - (accumulated + value) / scaleMax * plotHeight;
            accumulated += value;
            return value ? <rect key={item.key} x={x} y={barY} width={barWidth} height={barHeight} rx={Math.min(4, barWidth / 2)} fill={item.color}><title>{`${point.label}: ${value} công việc ${item.label}`}</title></rect> : null;
          })}</g>;
        })}
        {labelIndexes.map((index) => <text key={points[index].key} x={margin.left + index * slotWidth + slotWidth / 2} y={height - 8} textAnchor="middle" className="chart-axis-label">{points[index].label}</text>)}
      </svg>
    </div>
  );
}

function EngineerWorkChart({ engineers, loading, error }: { engineers: EngineerWork[]; loading: boolean; error: boolean }) {
  const maxTotal = Math.max(1, ...engineers.map((engineer) => engineer.total));
  if (error) return <div className="dashboard-chart-message">Không tải được số liệu theo kỹ sư.</div>;
  if (loading) return <div className="dashboard-chart-message"><Loader2 className="spin-icon" size={18} /> Đang tải số liệu</div>;
  if (!engineers.length) return <div className="dashboard-chart-message">Chưa có công việc theo kỹ sư trong kỳ này.</div>;

  return (
    <div className="dashboard-engineer-chart" aria-label="Số công việc theo kỹ sư trong kỳ">
      <div className="dashboard-chart-legend" aria-label="Chú giải biểu đồ">
        <span><i className="legend-installation" />Lắp đặt</span>
        <span><i className="legend-repair" />Sửa chữa</span>
        <span><i className="legend-maintenance" />Bảo trì</span>
        <span><i className="legend-demo" />Demo / dùng thử</span>
      </div>
      <div className="dashboard-engineer-rows">
        {engineers.map((engineer) => (
          <div className="dashboard-engineer-row" key={engineer.engineerId}>
            <span className="dashboard-engineer-name" title={engineer.engineerName}>{engineer.engineerName}</span>
            <span className="dashboard-engineer-track" role="img" aria-label={`${engineer.engineerName}: ${engineer.total} công việc`}>
              <span className="dashboard-engineer-fill" style={{ width: `${engineer.total / maxTotal * 100}%` }}>
                <i className="engineer-bar-installation" style={{ width: `${engineer.total ? engineer.installation / engineer.total * 100 : 0}%` }} />
                <i className="engineer-bar-repair" style={{ width: `${engineer.total ? engineer.repair / engineer.total * 100 : 0}%` }} />
                <i className="engineer-bar-maintenance" style={{ width: `${engineer.total ? engineer.maintenance / engineer.total * 100 : 0}%` }} />
                <i className="engineer-bar-demo" style={{ width: `${engineer.total ? (engineer.demo ?? 0) / engineer.total * 100 : 0}%` }} />
              </span>
            </span>
            <strong className="dashboard-engineer-total">{engineer.total.toLocaleString('vi-VN')}</strong>
          </div>
        ))}
      </div>
      <div className="dashboard-engineer-scale"><span>0</span><span>{maxTotal.toLocaleString('vi-VN')} công việc</span></div>
    </div>
  );
}

function WorkRow({ label, value, href }: { label: string; value: number; href: string }) {
  return <Link className="dashboard-work-row" to={href}><span>{label}</span><strong>{value.toLocaleString('vi-VN')}</strong><ChevronRight size={15} /></Link>;
}

function getRange(period: Period) {
  const today = new Date();
  const to = formatDate(today);
  if (period === 'year') {
    return { from: `${today.getFullYear()}-01-01`, to, caption: `01/01/${today.getFullYear()} – ${to.split('-').reverse().join('/')}` };
  }
  if (period === 'month') {
    const from = formatDate(new Date(today.getFullYear(), today.getMonth(), 1));
    return { from, to, caption: `${from.split('-').reverse().join('/')} – ${to.split('-').reverse().join('/')}` };
  }
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 29);
  const from = formatDate(start);
  return { from, to, caption: `${from.split('-').reverse().join('/')} – ${to.split('-').reverse().join('/')}` };
}

function formatDate(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function buildTrendPoints(days: TrendDay[], period: Period, from: string, to: string): TrendPoint[] {
  const map = new Map<string, TrendPoint>();
  days.forEach((day) => {
    const key = period === 'year' ? day.date.slice(0, 7) : day.date;
    const date = new Date(`${day.date}T00:00:00`);
    const label = period === 'year'
      ? `T${date.getMonth() + 1}`
      : date.toLocaleDateString('vi-VN', { day: '2-digit' });
    const point = map.get(key) ?? { key, label, installation: 0, repair: 0, maintenance: 0, demo: 0 };
    point.installation += day.installation;
    point.repair += day.repair;
    point.maintenance += day.maintenance;
    point.demo += day.demo ?? 0;
    map.set(key, point);
  });

  if (!days.length) return [];
  if (period === 'year') {
    const year = Number(from.slice(0, 4));
    const lastMonth = Number(to.slice(5, 7));
    return Array.from({ length: lastMonth }, (_, index) => {
      const date = new Date(year, index, 1);
      const key = `${year}-${String(index + 1).padStart(2, '0')}`;
      return map.get(key) ?? { key, label: `T${date.getMonth() + 1}`, installation: 0, repair: 0, maintenance: 0, demo: 0 };
    });
  }

  const points: TrendPoint[] = [];
  const cursor = new Date(`${from}T00:00:00`);
  const end = new Date(`${to}T00:00:00`);
  while (cursor <= end) {
    const key = formatDate(cursor);
    const existing = map.get(key);
    points.push(existing ?? {
      key,
      label: period === 'month' ? String(cursor.getDate()) : cursor.toLocaleDateString('vi-VN', { day: '2-digit' }),
      installation: 0,
      repair: 0,
      maintenance: 0,
      demo: 0,
    });
    cursor.setDate(cursor.getDate() + 1);
  }
  return points;
}
