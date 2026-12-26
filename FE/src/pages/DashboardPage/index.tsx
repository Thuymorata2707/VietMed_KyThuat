import { useEffect, useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ArrowUpRight, CheckCircle2, ChevronRight, ClipboardList, Loader2, RefreshCw } from 'lucide-react';
import { ApiUser, apiFetch } from '../../api';
import { RoleName } from '../../auth/roles';
import { Notice } from '../../components/Notice';
import { PageFrame } from '../../components/PageFrame';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { EngineerAvatar } from '../../components/EngineerAvatar';
import { DateInput } from '../../components/DateInput';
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

type TrendDay = { date: string; repair: number; maintenance: number; installation: number; demo: number; total: number };
type TechnicalStatistics = {
  summary: { cancelled: number; completionRate: number; total: number; completed: number; open: number; overdue: number };
  trend: TrendDay[];
  byEngineer: EngineerWork[];
  filters?: { engineers?: Array<{ id: string; engineerProfile?: { photoUrl?: string | null } | null }> };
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
  photoUrl?: string | null;
};

export function DashboardPage({ role }: { role: RoleName; user: ApiUser }) {
  const [customFrom, setCustomFrom] = useState(() => getDefaultRange().from);
  const [customTo, setCustomTo] = useState(() => getDefaultRange().to);
  const range = useMemo(() => getCustomRange(customFrom, customTo), [customFrom, customTo]);
  const validRange = range.from <= range.to;
  const dashboardQuery = useQuery({
    queryKey: queryKeys.dashboard.overview,
    queryFn: ({ signal }) => apiFetch<Summary>('/dashboard/summary?compact=1', { signal }),
  });
  const statisticsQuery = useQuery({
    queryKey: ['dashboard', 'activity-trend', range.from, range.to],
    queryFn: ({ signal }) => apiFetch<TechnicalStatistics>(`/dashboard/technical-statistics?compact=1&view=workload&from=${range.from}&to=${range.to}`, { signal }),
    enabled: validRange,
  });

  const summary = dashboardQuery.data;
  const unavailable = !summary;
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
  const installedPercent = totalMachines ? Math.round(installedMachines / totalMachines * 100) : 0;
  const openRepairs = ['PENDING', 'ASSIGNED', 'IN_PROGRESS', 'WAITING_PARTS'].reduce((sum, key) => sum + (repairStatus[key] ?? 0), 0);
  const openMaintenances = summary?.openMaintenances ?? ['SCHEDULED', 'ASSIGNED', 'IN_PROGRESS', 'OVERDUE'].reduce((sum, key) => sum + (maintenanceStatus[key] ?? 0), 0);
  const openWork = openRepairs + openMaintenances + (summary?.openInstallations ?? 0) + (summary?.openDemoLoans ?? 0) + (summary?.openDeviceServiceTickets ?? 0);
  const overdueMaintenances = maintenanceStatus.OVERDUE ?? 0;
  const trend = statisticsQuery.data?.trend ?? [];
  const chartPoints = useMemo(() => buildTrendPoints(trend, range.from, range.to), [trend, range.from, range.to]);
  const engineerWorks = useMemo(() => [...(statisticsQuery.data?.byEngineer ?? [])].sort((a, b) => b.total - a.total || a.engineerName.localeCompare(b.engineerName, 'vi')), [statisticsQuery.data?.byEngineer]);
  const trendSummary = statisticsQuery.data?.summary;
  const canOpenReports = role === 'admin' || role === 'manager';
  const priorityRows = [
    { label: 'Phiếu sửa chữa chờ nhận', detail: 'Chưa được phân công kỹ sư', value: repairStatus.PENDING ?? 0, href: '/service-tickets', tone: 'warning' },
    { label: 'Phiếu chưa gắn thiết bị', detail: 'Đang mở nhưng chưa liên kết hồ sơ máy', value: summary?.openTicketsWithoutMachine ?? 0, href: '/service-tickets', tone: 'neutral' },
  ].filter((item) => item.value > 0);

  const metrics = [
    { label: 'Công việc đang mở', value: openWork, unit: 'phiếu', href: '/service-tickets', tone: 'work', visual: 'activity', detail: `${openRepairs} sửa chữa · ${openMaintenances} bảo trì`, linkLabel: 'Xem phiếu' },
    { label: 'Bảo trì quá hạn', value: overdueMaintenances, unit: 'phiếu', href: '/service-tickets', tone: 'alert', visual: 'alert', detail: overdueMaintenances ? 'Cần ưu tiên xử lý' : 'Không có phiếu quá hạn', linkLabel: 'Theo dõi lịch bảo trì' },
    { label: 'Chờ xác minh', value: summary?.pendingReviewMachines ?? 0, unit: 'thiết bị', href: '/technical-machines', tone: 'review', visual: 'review', detail: 'Hồ sơ thiết bị cần kiểm tra', linkLabel: 'Mở danh sách' },
    { label: 'Thiết bị đã lắp', value: installedMachines, unit: 'thiết bị', href: '/technical-machines?installState=INSTALLED', tone: 'assets', visual: 'installed', detail: `${installedPercent}% trên ${totalMachines.toLocaleString('vi-VN')} thiết bị`, linkLabel: 'Xem thiết bị' },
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
            <p className="dashboard-subtitle">Vận hành kỹ thuật <span aria-hidden="true">·</span> {range.caption}</p>
          </div>
          <span className="dashboard-live"><i aria-hidden="true" />{dashboardQuery.isError ? 'Lỗi cập nhật' : refreshing ? 'Đang cập nhật…' : `Cập nhật lúc ${updatedAt}`}</span>
        </header>

        <div className="dashboard-toolbar">
          <div className="dashboard-period-controls">
            <DateInput className="dashboard-date-filter" label="Từ ngày" onChange={setCustomFrom} value={customFrom} />
            <DateInput className="dashboard-date-filter" label="Đến ngày" onChange={setCustomTo} value={customTo} />
          </div>
          <div className="dashboard-toolbar-actions">
            {validRange && canOpenReports ? <Link className="dashboard-full-report" to={`/reports?view=operations&scope=core&from=${range.from}&to=${range.to}`}><ArrowUpRight size={15} />Báo cáo đầy đủ</Link> : null}
            <Button className="dashboard-refresh" disabled={refreshing} onClick={() => { void dashboardQuery.refetch(); if (validRange) void statisticsQuery.refetch(); }} type="button" variant="outline">
              {refreshing ? <Loader2 className="spin-icon" size={15} /> : <RefreshCw size={15} />}
              Làm mới
            </Button>
          </div>
        </div>

        {!validRange ? <p className="dashboard-range-error" role="alert">Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.</p> : null}

        {error ? <Notice message={error} /> : null}

        <section className="dashboard-metrics" aria-label="Chỉ số vận hành">
          {metrics.map((metric) => (
            <Link className={`dashboard-metric metric-${metric.tone}`} key={metric.label} to={metric.href}>
              <div className="dashboard-metric-top"><span className="dashboard-metric-label">{metric.label}</span><ArrowUpRight aria-hidden="true" className="dashboard-metric-arrow" size={17} /></div>
              <div className="dashboard-metric-body">
                <span className="dashboard-metric-reading"><strong className="dashboard-metric-value">{unavailable ? '—' : metric.value.toLocaleString('vi-VN')}</strong><small>{metric.unit}</small></span>
                <span className={`dashboard-metric-visual metric-visual-${metric.visual}`} aria-hidden="true">
                  {unavailable ? null : metric.visual === 'activity' ? <span className="dashboard-metric-bars">{[openRepairs, openMaintenances, summary?.openInstallations ?? 0, summary?.openDemoLoans ?? 0, summary?.openDeviceServiceTickets ?? 0].map((value, index, values) => <i key={index} style={{ height: `${Math.max(5, value / Math.max(1, ...values) * 48)}px` }} />)}</span>
                    : metric.visual === 'alert' ? <span className="dashboard-metric-alert-mark">{overdueMaintenances ? '!' : '✓'}</span>
                      : metric.visual === 'review' ? <span className="dashboard-metric-review-mark"><i /><i /><i /></span>
                        : <span className="dashboard-metric-ring" style={{ '--meter': `${installedPercent}%` } as CSSProperties}>{installedPercent}%</span>}
                </span>
              </div>
              <span className="dashboard-metric-detail">{unavailable ? '—' : metric.detail}</span>
              <span className="dashboard-metric-footer">{metric.linkLabel}<ChevronRight aria-hidden="true" size={15} /></span>
            </Link>
          ))}
        </section>

        {validRange && <section className="dashboard-content-grid">
          <Card className="dashboard-panel dashboard-trend-panel">
            <div className="dashboard-panel-head">
              <div><span className="dashboard-eyebrow">KHỐI LƯỢNG CÔNG VIỆC</span><h2>Hoạt động theo thời gian</h2></div>
            </div>
            <div className="dashboard-chart-summary">
              <span><strong>{!trendSummary ? '—' : (trendSummary?.total ?? 0).toLocaleString('vi-VN')}</strong> công việc trong kỳ</span>
              <span>4 nghiệp vụ · {trendSummary ? `${trendSummary.cancelled ?? 0} hủy · ${trendSummary.completionRate ?? 0}% hoàn thành (trừ hủy)` : "—"}</span>
            </div>
            <TrendChart points={chartPoints} loading={statisticsQuery.isLoading} error={statisticsQuery.isError} />
            <div className="dashboard-chart-legend" aria-label="Chú giải biểu đồ">
              <span><i className="legend-installation" />Lắp đặt</span><span><i className="legend-repair" />Sửa chữa</span><span><i className="legend-maintenance" />Bảo trì</span><span><i className="legend-demo" />Demo / dùng thử</span>
            </div>
            <div className="dashboard-period-totals">
              {(['installation', 'repair', 'maintenance', 'demo'] as const).map((kind) => {
                const label = { installation: 'Lắp đặt', repair: 'Sửa chữa', maintenance: 'Bảo trì', demo: 'Demo / dùng thử' }[kind];
                const total = chartPoints.reduce((sum, point) => sum + (point[kind] ?? 0), 0);
                const content = <><span>{label}</span><strong>{trendSummary ? total.toLocaleString('vi-VN') : '—'}</strong></>;
                return <div key={kind}>{canOpenReports && trendSummary
                  ? <Link className="dashboard-count-link" to={`/reports?view=details&scope=${kind}&from=${range.from}&to=${range.to}`}>{content}</Link>
                  : content}</div>;
              })}
              {validRange && canOpenReports ? <Link to={`/reports?view=operations&scope=core&from=${range.from}&to=${range.to}`}>Chi tiết thống kê <ChevronRight size={15} /></Link> : null}
            </div>
          </Card>

          <Card className="dashboard-panel dashboard-engineer-panel">
            <div className="dashboard-panel-head">
              <div><span className="dashboard-eyebrow">PHÂN BỔ CÔNG VIỆC</span><h2>Theo kỹ sư</h2><p>{trendSummary ? engineerWorks.length : '—'} kỹ sư trong danh sách</p></div>
              {validRange && (role === 'admin' || role === 'engineer') ? <Link className="dashboard-panel-link" to={`/reports?view=operations&scope=core&from=${range.from}&to=${range.to}`}>Hiệu suất <ArrowUpRight size={14} /></Link> : null}
            </div>
            <EngineerWorkChart detailsUrl={canOpenReports ? `/reports?view=details&scope=core&from=${range.from}&to=${range.to}` : ''} engineers={engineerWorks} loading={statisticsQuery.isLoading} error={statisticsQuery.isError} />
          </Card>
        </section>}

        <section className="dashboard-bottom-grid">
          <Card className="dashboard-panel dashboard-queue-panel">
            <div className="dashboard-panel-head"><div><span className="dashboard-eyebrow">ĐIỀU PHỐI</span><h2>Phiếu đang mở</h2></div><Link className="dashboard-panel-link" to="/service-tickets">Tất cả phiếu <ArrowUpRight size={14} /></Link></div>
            {unavailable ? (
              <div className="dashboard-chart-message">{dashboardQuery.isError ? 'Không tải được phiếu đang mở.' : 'Đang tải phiếu…'}</div>
            ) : <>
            <div className="dashboard-work-list">
              <WorkRow label="Sửa chữa" value={openRepairs} href="/service-tickets?type=repairs" />
              <WorkRow label="Bảo trì" value={openMaintenances} href="/service-tickets?type=maintenance" />
              <WorkRow label="Lắp đặt" value={summary?.openInstallations ?? 0} href="/installations" />
              <WorkRow label="Demo / dùng thử" value={summary?.openDemoLoans ?? 0} href="/demo-loans" />
              <WorkRow label="Nhận / trả thiết bị" value={summary?.openDeviceServiceTickets ?? 0} href="/service-tickets?type=device-service" />
            </div>
            <div className="dashboard-queue-attention">
              <div className="dashboard-attention-heading"><span className="dashboard-eyebrow">CẦN THEO DÕI</span><span>{priorityRows.length}</span></div>
              {priorityRows.length ? <div className="dashboard-priority-list">{priorityRows.map((item) => <Link className="dashboard-priority-row" key={item.label} to={item.href}><i className={`priority-mark tone-${item.tone}`} /><span><strong>{item.label}</strong><small>{item.detail}</small></span><b>{item.value.toLocaleString('vi-VN')}</b><ChevronRight size={15} /></Link>)}</div> : <div className="dashboard-empty"><CheckCircle2 size={17} /> Không có mục cần xử lý</div>}
            </div>
            </>}
          </Card>

          <Card className="dashboard-panel dashboard-status-panel">
            <div className="dashboard-panel-head">
              <div><span className="dashboard-eyebrow">TÀI SẢN</span><h2>Tình trạng thiết bị</h2><p>{unavailable ? '—' : totalMachines.toLocaleString('vi-VN')} thiết bị trong phạm vi</p></div>
              <Link className="dashboard-panel-link" to="/technical-machines">Danh sách thiết bị <ArrowUpRight size={14} /></Link>
            </div>
            <div className="dashboard-status-overview"><strong>{unavailable ? '—' : (machineStatus.ACTIVE ?? 0).toLocaleString('vi-VN')}</strong><span>đang hoạt động</span><div className="dashboard-status-track" aria-hidden="true">{statusRows.map((row) => <span key={row.label} style={{ background: row.color, width: `${totalMachines ? Math.max(row.value ? 1 : 0, row.value / totalMachines * 100) : 0}%` }} />)}</div></div>
            <div className="dashboard-status-list">
              {statusRows.map((row) => <div className="dashboard-status-row" key={row.label}><span><i style={{ background: row.color }} />{row.label}</span><strong>{unavailable ? '—' : row.value.toLocaleString('vi-VN')}</strong></div>)}
            </div>
            <div className="dashboard-verification-line"><span>Hồ sơ đã xác minh</span><strong>{unavailable ? '—' : `${(summary?.verifiedMachines ?? 0).toLocaleString('vi-VN')} / ${totalMachines.toLocaleString('vi-VN')}`}</strong></div>
          </Card>
        </section>

      </main>
    </PageFrame>
  );
}

function TrendChart({ points, loading, error }: { points: TrendPoint[]; loading: boolean; error: boolean }) {
  const [selectedIndex, setSelectedIndex] = useState(Math.max(0, points.length - 1));
  useEffect(() => setSelectedIndex(Math.max(0, points.length - 1)), [points]);
  const width = 1200;
  const height = 270;
  const margin = { top: 12, right: 16, bottom: 36, left: 48 };
  const plotWidth = width - margin.left - margin.right;
  const plotHeight = height - margin.top - margin.bottom;
  const maxValue = Math.max(0, ...points.map((point) => point.installation + point.repair + point.maintenance + (point.demo ?? 0)));
  const scaleMax = Math.max(4, Math.ceil(maxValue / 4) * 4);
  const y = (value: number) => margin.top + plotHeight - value / scaleMax * plotHeight;
  const series = [
    { key: 'installation', label: 'lắp đặt', color: '#8d1825' },
    { key: 'repair', label: 'sửa chữa', color: '#626260' },
    { key: 'maintenance', label: 'bảo trì', color: '#92918c' },
    { key: 'demo', label: 'demo / dùng thử', color: '#c2c0ba' },
  ] as const;
  const labelIndexes = points.length <= 7 ? points.map((_, index) => index) : Array.from(new Set([0, Math.round((points.length - 1) / 4), Math.round((points.length - 1) / 2), Math.round((points.length - 1) * 3 / 4), points.length - 1]));
  const slotWidth = points.length ? plotWidth / points.length : plotWidth;
  const barWidth = Math.min(28, slotWidth * 0.68);
  const baseline = y(0);
  const activeIndex = Math.min(selectedIndex, Math.max(0, points.length - 1));
  const activePoint = points[activeIndex];
  const activeTotal = activePoint
    ? activePoint.installation + activePoint.repair + activePoint.maintenance + activePoint.demo
    : 0;
  const tooltipLeft = points.length > 1 ? Math.min(68, Math.max(0, activeIndex / (points.length - 1) * 100 - 12)) : 0;

  if (error) return <div className="dashboard-chart-message">Không tải được dữ liệu biểu đồ.</div>;
  if (loading) return <div className="dashboard-chart-message"><Loader2 className="spin-icon" size={18} /> Đang tải số liệu</div>;
  if (!points.length) return <div className="dashboard-chart-message">Không có dữ liệu trong khoảng thời gian này.</div>;

  return (
    <div className="dashboard-chart-wrap">
      <svg aria-label="Biểu đồ cột số công việc lắp đặt, sửa chữa, bảo trì và demo theo thời gian" className="dashboard-trend-chart" role="group" viewBox={`0 0 ${width} ${height}`}>
        {[0, 1, 2, 3, 4].map((step) => {
          const value = scaleMax * step / 4;
          const cy = y(value);
          return <g key={step}><line x1={margin.left} x2={width - margin.right} y1={cy} y2={cy} className="chart-grid-line" /><text x={margin.left - 10} y={cy + 4} textAnchor="end" className="chart-axis-label">{Math.round(value)}</text></g>;
        })}
        {points.map((point, index) => {
          const x = margin.left + index * slotWidth + (slotWidth - barWidth) / 2;
          const pointTotal = point.installation + point.repair + point.maintenance + point.demo;
          let accumulated = 0;
          return <g
            aria-label={`${point.label}: ${pointTotal} công việc; lắp đặt ${point.installation}, sửa chữa ${point.repair}, bảo trì ${point.maintenance}, demo ${point.demo}`}
            aria-pressed={activeIndex === index}
            className={`dashboard-trend-point${activeIndex === index ? ' is-selected' : ''}`}
            key={point.key}
            onClick={() => setSelectedIndex(index)}
            onFocus={() => setSelectedIndex(index)}
            onKeyDown={(event) => {
              let nextIndex = index;
              if (event.key === 'ArrowLeft') nextIndex = Math.max(0, index - 1);
              else if (event.key === 'ArrowRight') nextIndex = Math.min(points.length - 1, index + 1);
              else if (event.key === 'Home') nextIndex = 0;
              else if (event.key === 'End') nextIndex = points.length - 1;
              else if (event.key === 'Enter' || event.key === ' ') nextIndex = index;
              else return;
              event.preventDefault();
              setSelectedIndex(nextIndex);
              event.currentTarget.parentElement?.querySelectorAll<SVGGElement>('.dashboard-trend-point')[nextIndex]?.focus();
            }}
            onPointerEnter={() => setSelectedIndex(index)}
            role="button"
            tabIndex={activeIndex === index ? 0 : -1}
          >
            <rect className="dashboard-chart-hit" x={margin.left + index * slotWidth} y={margin.top} width={slotWidth} height={plotHeight} fill="transparent" stroke="transparent" />
            {series.map((item) => {
            const value = point[item.key] ?? 0;
            const barHeight = value ? Math.max(2, value / scaleMax * plotHeight - (accumulated ? 2 : 0)) : 0;
            const barY = baseline - (accumulated + value) / scaleMax * plotHeight;
            accumulated += value;
            return value ? <rect key={item.key} x={x} y={barY} width={barWidth} height={barHeight} rx={Math.min(4, barWidth / 2)} fill={item.color}><title>{`${point.label}: ${value} công việc ${item.label}`}</title></rect> : null;
            })}
          </g>;
        })}
        {labelIndexes.map((index) => <text key={points[index].key} x={margin.left + index * slotWidth + slotWidth / 2} y={height - 8} textAnchor="middle" className="chart-axis-label">{points[index].label}</text>)}
      </svg>
      {activePoint ? <div aria-live="polite" className="dashboard-chart-tooltip" role="status" style={{ left: `${tooltipLeft}%` }}>
        <strong>{activePoint.label}</strong>
        <div><span>Phiếu trong kỳ</span><b>{activeTotal.toLocaleString('vi-VN')}</b></div>
        <div><span>Lắp đặt</span><b>{activePoint.installation}</b></div>
        <div><span>Sửa chữa</span><b>{activePoint.repair}</b></div>
        <div><span>Bảo trì</span><b>{activePoint.maintenance}</b></div>
        <div><span>Demo</span><b>{activePoint.demo}</b></div>
      </div> : null}
      {activePoint ? <div aria-live="polite" className="dashboard-trend-detail"><span>{activePoint.label}</span><strong>{activeTotal.toLocaleString('vi-VN')} công việc</strong><span>· Lắp đặt {activePoint.installation} · Sửa chữa {activePoint.repair} · Bảo trì {activePoint.maintenance} · Demo {activePoint.demo}</span></div> : null}
    </div>
  );
}

function EngineerWorkChart({ detailsUrl, engineers, loading, error }: { detailsUrl: string; engineers: EngineerWork[]; loading: boolean; error: boolean }) {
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
            <span className="dashboard-engineer-name-wrap"><EngineerAvatar className="size-7 text-[9px]" name={engineer.engineerName} photoUrl={engineer.photoUrl} /><span className="dashboard-engineer-name" title={engineer.engineerName}>{engineer.engineerName}</span></span>
            <span className="dashboard-engineer-track" role="img" aria-label={`${engineer.engineerName}: ${engineer.total} công việc`}>
              <span className="dashboard-engineer-fill" style={{ width: `${engineer.total / maxTotal * 100}%` }}>
                <i className="engineer-bar-installation" style={{ width: `${engineer.total ? engineer.installation / engineer.total * 100 : 0}%` }} />
                <i className="engineer-bar-repair" style={{ width: `${engineer.total ? engineer.repair / engineer.total * 100 : 0}%` }} />
                <i className="engineer-bar-maintenance" style={{ width: `${engineer.total ? engineer.maintenance / engineer.total * 100 : 0}%` }} />
                <i className="engineer-bar-demo" style={{ width: `${engineer.total ? (engineer.demo ?? 0) / engineer.total * 100 : 0}%` }} />
              </span>
            </span>
            <strong className="dashboard-engineer-total">
              {detailsUrl && engineer.engineerId !== '__unassigned__'
                ? <Link className="dashboard-count-link" aria-label={`Xem ${engineer.total} phiếu của ${engineer.engineerName}`} to={`${detailsUrl}&engineerId=${encodeURIComponent(engineer.engineerId)}`}>{engineer.total.toLocaleString('vi-VN')}</Link>
                : engineer.total.toLocaleString('vi-VN')}
            </strong>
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

function getDefaultRange() {
  const today = new Date();
  const to = formatDate(today);
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 29);
  return { from: formatDate(start), to };
}

function getCustomRange(from: string, to: string) {
  const format = (value: string) => value ? value.split('-').reverse().join('/') : '—';
  return { from, to, caption: `${format(from)} – ${format(to)}` };
}

function formatDate(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function buildTrendPoints(days: TrendDay[], from: string, to: string): TrendPoint[] {
  const map = new Map<string, TrendPoint>();
  const dayCount = Math.floor((new Date(`${to}T00:00:00`).getTime() - new Date(`${from}T00:00:00`).getTime()) / 86400000) + 1;
  const bucket = dayCount > 90 ? 'month' : dayCount > 31 ? 'week' : 'day';
  days.forEach((day) => {
    const date = new Date(`${day.date}T00:00:00`);
    const pointDate = new Date(date);
    if (bucket === 'week') pointDate.setDate(pointDate.getDate() - ((pointDate.getDay() + 6) % 7));
    const key = bucket === 'month' ? day.date.slice(0, 7) : bucket === 'week' ? formatDate(pointDate) : day.date;
    const label = bucket === 'month'
      ? `T${date.getMonth() + 1}/${String(date.getFullYear()).slice(-2)}`
      : pointDate.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
    const point = map.get(key) ?? { key, label, installation: 0, repair: 0, maintenance: 0, demo: 0 };
    point.installation += day.installation;
    point.repair += day.repair;
    point.maintenance += day.maintenance;
    point.demo += day.demo ?? 0;
    map.set(key, point);
  });

  if (!days.length) return [];
  if (bucket === 'month') {
    const points: TrendPoint[] = [];
    const cursor = new Date(`${from.slice(0, 7)}-01T00:00:00`);
    const end = new Date(`${to.slice(0, 7)}-01T00:00:00`);
    while (cursor <= end) {
      const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`;
      points.push(map.get(key) ?? { key, label: `T${cursor.getMonth() + 1}/${String(cursor.getFullYear()).slice(-2)}`, installation: 0, repair: 0, maintenance: 0, demo: 0 });
      cursor.setMonth(cursor.getMonth() + 1);
    }
    return points;
  }

  const points: TrendPoint[] = [];
  const cursor = new Date(`${from}T00:00:00`);
  const end = new Date(`${to}T00:00:00`);
  if (bucket === 'week') cursor.setDate(cursor.getDate() - ((cursor.getDay() + 6) % 7));
  while (cursor <= end) {
    const key = formatDate(cursor);
    points.push(map.get(key) ?? { key, label: cursor.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' }), installation: 0, repair: 0, maintenance: 0, demo: 0 });
    cursor.setDate(cursor.getDate() + (bucket === 'week' ? 7 : 1));
  }
  return points;
}
