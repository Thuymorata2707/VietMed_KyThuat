import { ArrowRight, CalendarClock, ChevronDown, ChevronLeft, ClipboardList, Mail, MapPin, PackageCheck, Phone, ShoppingBag, Stethoscope, UserRound, Wrench } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import type { CustomerMachine, CustomerSummary, MachineHistory, OpenTaskItem, TimelineItem } from './types';
import { categoryLabels, countUnique, displayStatus, formatDate, machineTitle, normalizeAccessoryList, taskKindLabel } from './utils';

export function CustomerDetailView({
  customer,
  detailLoading,
  machines,
  openTasks,
  timeline,
}: {
  customer: CustomerSummary;
  detailLoading: boolean;
  machines: CustomerMachine[];
  openTasks: OpenTaskItem[];
  timeline: TimelineItem[];
}) {
  const returnTo = encodeURIComponent(`/customers/${customer.id}`);
  const accessories = machines.flatMap((machine) =>
    (machine.accessories ?? []).map((accessory) => ({ ...accessory, machine })),
  );
  const demoMachines = machines.filter((machine) => machine.demoLoans?.some((loan) => ['PLANNED', 'HANDED_OVER', 'OVERDUE'].includes(loan.status)));
  const customerMachines = machines.filter((machine) => !demoMachines.includes(machine));
  const contacts = customer.contacts?.length
    ? customer.contacts
    : customer.contactPerson || customer.contactPhone || customer.contactEmail
      ? [{ id: 'legacy-primary-contact', name: customer.contactPerson || 'Liên hệ chính', position: customer.contactPosition, phone: customer.contactPhone, email: customer.contactEmail, isPrimary: true }]
      : [];
  const primaryContact = contacts.find((contact) => contact.isPrimary);
  const installationAccessories = machines.flatMap((machine) =>
    (machine.installations ?? []).flatMap((installation) =>
      normalizeAccessoryList(installation.accessories).map((name) => ({
        id: `${installation.id}-${name}`,
        name,
        machine,
        installedAt: installation.installedAt,
        code: installation.code,
      })),
    ),
  );
  const [activeSection, setActiveSection] = useState<'overview' | 'machines' | 'work' | 'accessories'>('overview');
  const [expandedWorkId, setExpandedWorkId] = useState<string | null>(null);
  const [workSearch, setWorkSearch] = useState('');
  const [workPage, setWorkPage] = useState(1);
  const allAccessoriesCount = accessories.length + installationAccessories.length;
  const totalRepairs = countUnique([
    ...machines.flatMap((machine) => machine.repairs ?? []),
    ...(customer.directRepairs ?? []),
  ]);
  const totalMaintenances = countUnique([
    ...machines.flatMap((machine) => machine.maintenances ?? []),
    ...(customer.directMaintenances ?? []),
  ]);
  const purchaseCount = new Set(machines.filter((machine) => machine.inventoryMovements?.some((movement) => movement.type === 'SELL')).map((machine) => machine.id)).size;
  const upcomingMaintenance = getUpcomingMaintenance(machines, customer.directMaintenances ?? []);
  const filteredTimeline = timeline.filter((item) => matchWorkSearch(item, workSearch));
  const workPageSize = 10;
  const workTotalPages = Math.max(1, Math.ceil(filteredTimeline.length / workPageSize));
  const safeWorkPage = Math.min(workPage, workTotalPages);
  const pagedTimeline = filteredTimeline.slice((safeWorkPage - 1) * workPageSize, safeWorkPage * workPageSize);
  const firstWorkIndex = filteredTimeline.length ? (safeWorkPage - 1) * workPageSize + 1 : 0;
  const lastWorkIndex = Math.min(filteredTimeline.length, safeWorkPage * workPageSize);
  const sectionTabs = [
    { id: 'overview', label: 'Tổng quan', value: openTasks.length },
    { id: 'machines', label: 'Thiết bị', value: machines.length },
    { id: 'work', label: 'Công việc', value: timeline.length },
    { id: 'accessories', label: 'Phụ kiện', value: allAccessoriesCount },
  ] as const;

  return (
    <div className="grid min-w-0 gap-5">
      <Card className="grid min-w-0 gap-5 p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#eeeeee] pb-5">
          <div className="min-w-0 flex-1">
            <span className="inline-flex rounded-md bg-primary/10 px-2 py-1 text-xs font-semibold tracking-wide text-primary">{customer.customerCode || customer.region?.name || 'Khách hàng'}</span>
            <h1 className="mt-2 [overflow-wrap:anywhere] text-2xl font-semibold leading-tight tracking-tight text-foreground sm:text-3xl">{customer.name || customer.hospitalName}</h1>
            <p className="mt-2 flex max-w-[70ch] items-start gap-2 [overflow-wrap:anywhere] text-sm font-medium leading-6 text-[#666666]">
              <MapPin className="mt-1 shrink-0 text-primary" size={16} />
              {customer.fullAddress || [customer.address, customer.locality, customer.ward, customer.district, customer.province].filter(Boolean).join(', ') || 'Chưa có địa chỉ'}
            </p>
          </div>
          <div className="flex max-w-full flex-wrap items-center gap-2">
            <Button asChild variant="secondary">
              <Link to="/customers"><ChevronLeft size={16} />Danh sách</Link>
            </Button>
            <Button asChild>
              <Link to={`/service-tickets/create?kind=repair&customerId=${customer.id}&returnTo=${returnTo}`}>
                <Wrench size={16} />
                Tạo sửa chữa
              </Link>
            </Button>
            <Button asChild variant="secondary">
              <Link to={`/service-tickets/create?kind=maintenance&customerId=${customer.id}&returnTo=${returnTo}`}>
                <CalendarClock size={16} />
                Tạo bảo trì
              </Link>
            </Button>
          </div>
        </div>

        <div className="grid overflow-hidden rounded-xl border border-border bg-muted/20 sm:grid-cols-2 xl:grid-cols-4">
          <ProfileFact icon={<ClipboardList size={16} />} label="Loại khách hàng" value={categoryLabels[customer.customerType || ''] || customer.customerType || 'Chưa phân loại'} hint={displayStatus(customer.status)} />
          <ProfileFact icon={<UserRound size={16} />} label="Kỹ sư phụ trách" value={customer.primaryEngineer?.fullName || 'Chưa gán'} hint={customer.primaryEngineer?.phone || customer.primaryEngineer?.email || ''} />
          <ProfileFact icon={<Phone size={16} />} label="Đầu mối liên hệ" value={primaryContact?.name || customer.contactPerson || (customer.contactPhone || customer.phone ? 'Liên hệ chính' : 'Chưa có')} hint={primaryContact?.phone || customer.contactPhone || customer.phone || primaryContact?.email || customer.contactEmail || ''} />
          {customer.customerType !== 'DISTRIBUTOR' ? (
            <ProfileFact icon={<PackageCheck size={16} />} label="Kênh bán" value={customer.salesChannel === 'DIRECT' ? 'Bán trực tiếp' : customer.salesChannel === 'DEALER' ? customer.dealer?.name || 'Qua đại lý' : 'Chưa xác định'} hint={customer.dealer?.customerCode || ''} />
          ) : (
            <ProfileFact icon={<PackageCheck size={16} />} label="Khách hàng cuối" value={`${customer._count?.dealerCustomers ?? customer.dealerCustomers?.length ?? 0}`} hint="Khách hàng thuộc đại lý" />
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <Metric icon={<Stethoscope size={18} />} label="Máy khách đang sử dụng" value={customerMachines.length} />
          <Metric icon={<PackageCheck size={18} />} label="Máy đang demo" value={demoMachines.length} />
          <Metric icon={<Wrench size={18} />} label="Lượt sửa chữa" value={totalRepairs} />
          <Metric icon={<CalendarClock size={18} />} label="Lượt bảo trì" value={totalMaintenances} />
          <Metric icon={<ShoppingBag size={18} />} label="Máy đã bán" value={purchaseCount} />
        </div>
      </Card>

      <Card className="p-2 shadow-sm">
        <div className="grid gap-2 md:grid-cols-4">
          {sectionTabs.map((tab) => (
            <Button
              aria-pressed={activeSection === tab.id}
              className="min-h-11 justify-between text-left"
              key={tab.id}
              onClick={() => setActiveSection(tab.id)}
              type="button"
              variant={activeSection === tab.id ? 'default' : 'outline'}
            >
              <span>{tab.label}</span>
              <span className={`rounded-full px-2 py-0.5 text-xs ${activeSection === tab.id ? 'bg-white/15 text-white' : 'bg-muted text-muted-foreground'}`}>{tab.value}</span>
            </Button>
          ))}
        </div>
      </Card>

      {activeSection === 'overview' ? (
        <div className="grid min-w-0 gap-5">
          <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(360px,0.9fr)]">
            <CustomerActivityChart machines={machines} customer={customer} />
            <UpcomingMaintenancePanel items={upcomingMaintenance} customerId={customer.id} returnTo={returnTo} />
          </div>
          <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(360px,0.8fr)]">
          <section className={panelClass}>
            <PanelTitle title="Việc cần xử lý" />
            {detailLoading ? (
              <EmptyState title="Đang tải việc đang mở..." />
            ) : openTasks.length ? (
              <div className="grid gap-3">
                {openTasks.slice(0, 4).map((task) => (
                  <TaskCompactCard key={`${task.kind}-${task.id}`} task={task} />
                ))}
              </div>
            ) : (
              <EmptyState title="Không có việc đang mở cho khách hàng này" />
            )}
          </section>
          <section className={panelClass}>
            <PanelTitle title="Đầu mối liên hệ" subtitle={`${contacts.length}`} />
            <div className="grid gap-2 border-t border-border pt-3">
              {contacts.length ? contacts.map((contact) => (
                <article className="grid min-w-0 gap-1 rounded-xl border border-border bg-muted/20 p-3" key={contact.id}>
                  <div className="flex flex-wrap items-center gap-2"><strong className="[overflow-wrap:anywhere] text-sm">{contact.name}</strong>{contact.isPrimary ? <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-bold text-primary">Chính</span> : null}</div>
                  {contact.position ? <span className="text-xs text-muted-foreground">{contact.position}</span> : null}
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    {contact.phone ? <a className="inline-flex items-center gap-1.5 hover:text-primary" href={`tel:${contact.phone}`}><Phone size={13} />{contact.phone}</a> : null}
                    {contact.email ? <a className="inline-flex items-center gap-1.5 break-all hover:text-primary" href={`mailto:${contact.email}`}><Mail size={13} />{contact.email}</a> : null}
                  </div>
                </article>
              )) : <EmptyState title="Chưa có người liên hệ" />}
            </div>
          </section>
          </div>
        </div>
      ) : null}

      {customer.customerType === 'DISTRIBUTOR' ? (
        <section className={panelClass}>
          <PanelTitle
            title="Khách hàng cuối của đại lý"
            subtitle={`${customer._count?.dealerCustomers ?? customer.dealerCustomers?.length ?? 0} khách hàng`}
          />
          {customer.dealerCustomers?.length ? (
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {customer.dealerCustomers.map((downstreamCustomer) => (
                <Link
                  className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-[#e5e5e5] bg-white p-3 transition hover:border-[#d6a0a8] hover:bg-[#fffafa]"
                  key={downstreamCustomer.id}
                  to={`/customers/${downstreamCustomer.id}`}
                >
                  <span className="min-w-0">
                    <strong className="block truncate text-sm text-[#252c30]">{downstreamCustomer.name}</strong>
                    <span className="mt-1 block truncate text-xs text-[#737373]">
                      {[downstreamCustomer.customerCode, downstreamCustomer.province, downstreamCustomer.phone].filter(Boolean).join(' · ') || 'Chưa có thông tin liên hệ'}
                    </span>
                  </span>
                  <span className="shrink-0 text-xs font-bold text-[#666666]">{downstreamCustomer._count?.machines ?? 0} máy</span>
                </Link>
              ))}
            </div>
          ) : (
            <EmptyState title="Chưa gắn khách hàng cuối với đại lý này" />
          )}
          {(customer._count?.dealerCustomers ?? 0) > (customer.dealerCustomers?.length ?? 0) ? (
            <p className="mt-3 text-xs text-[#737373]">Đang hiển thị 100 khách hàng đầu tiên.</p>
          ) : null}
        </section>
      ) : null}

      {activeSection === 'machines' ? (
        <div className="grid min-w-0 gap-5">
        <section className={panelClass}>
          <PanelTitle title="Máy khách đang sử dụng" subtitle={`${customerMachines.length} máy`} />
          {detailLoading ? (
            <EmptyState title="Đang tải máy..." />
          ) : customerMachines.length ? (
            <div className="grid gap-3">
              {customerMachines.map((machine) => (
                <MachineCard customerId={customer.id} key={machine.id} machine={machine} returnTo={returnTo} />
              ))}
            </div>
          ) : (
            <EmptyState title="Chưa ghi nhận máy thuộc khách hàng này" />
          )}
        </section>
        {demoMachines.length ? (
          <section className={panelClass}>
            <PanelTitle title="Máy khách đang mượn demo" subtitle={`${demoMachines.length} máy`} />
            <div className="grid gap-3">
              {demoMachines.map((machine) => (
                <MachineCard customerId={customer.id} key={machine.id} machine={machine} returnTo={returnTo} demo />
              ))}
            </div>
          </section>
        ) : null}
        </div>
      ) : null}

      {activeSection === 'work' ? (
        <section className={panelClass}>
          <PanelTitle title="Lịch sử công việc" subtitle={`${timeline.length} phiếu`} />
          <div className="grid gap-2 rounded-2xl border border-[#e4e4e7] bg-[#fafafa] p-3">
            <Input
              className="h-10 font-normal"
              onChange={(event) => {
                setWorkSearch(event.target.value);
                setWorkPage(1);
                setExpandedWorkId(null);
              }}
              placeholder="Tìm theo mã phiếu, máy, kỹ sư, trạng thái, ghi chú..."
              value={workSearch}
            />
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-[#666666]">
              <span>{filteredTimeline.length} kết quả phù hợp</span>
              <span>{filteredTimeline.length ? `Hiển thị ${firstWorkIndex}-${lastWorkIndex}` : 'Không có kết quả'}</span>
            </div>
          </div>
          {detailLoading ? (
            <EmptyState title="Đang tải lịch sử..." />
          ) : pagedTimeline.length ? (
            <div className="grid gap-3">
              {pagedTimeline.map((item) => (
                <WorkHistoryCard
                  isExpanded={expandedWorkId === `${item.kind}-${item.id}`}
                  item={item}
                  key={`${item.kind}-${item.id}`}
                  onToggle={() =>
                    setExpandedWorkId((current) =>
                      current === `${item.kind}-${item.id}` ? null : `${item.kind}-${item.id}`,
                    )
                  }
                  returnTo={returnTo}
                />
              ))}
              <div className="grid grid-cols-2 gap-2">
                <Button
                  className="w-full"
                  variant="outline"
                  disabled={safeWorkPage <= 1}
                  onClick={() => {
                    setWorkPage((current) => Math.max(1, current - 1));
                    setExpandedWorkId(null);
                  }}
                  type="button"
                >
                  Trước
                </Button>
                <Button
                  className="w-full"
                  variant="outline"
                  disabled={safeWorkPage >= workTotalPages}
                  onClick={() => {
                    setWorkPage((current) => Math.min(workTotalPages, current + 1));
                    setExpandedWorkId(null);
                  }}
                  type="button"
                >
                  Sau
                </Button>
              </div>
              <div className="text-center text-xs font-bold text-[#8a8a8a]">
                Trang {safeWorkPage}/{workTotalPages}
              </div>
            </div>
          ) : (
            <EmptyState title={timeline.length ? 'Không tìm thấy công việc phù hợp' : 'Chưa có lịch sử công việc'} />
          )}
        </section>
      ) : null}

      {activeSection === 'accessories' ? (
      <section className={panelClass}>
        <PanelTitle title="Linh kiện và phụ kiện liên quan" />
        {detailLoading ? (
          <EmptyState title="Đang tải phụ kiện..." />
        ) : accessories.length || installationAccessories.length ? (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {accessories.map((accessory) => (
              <div className="grid min-w-0 gap-2 rounded-2xl border border-[#ededf0] bg-[#fafafa] p-3" key={accessory.id}>
                <span className="text-xs font-semibold text-[#18181b]">{accessory.componentAccessory?.component?.name || accessory.componentAccessory?.name || accessory.code || 'Phụ kiện máy'}</span>
                <strong className="[overflow-wrap:anywhere] text-sm text-[#1f1f1f]">{accessory.name}</strong>
                <span className="[overflow-wrap:anywhere] text-xs leading-5 text-[#666666]">{[machineTitle(accessory.machine), accessory.serialNumber ? `S/N ${accessory.serialNumber}` : ''].filter(Boolean).join(' - ')}</span>
              </div>
            ))}
            {installationAccessories.map((item) => (
              <div className="grid min-w-0 gap-2 rounded-2xl border border-[#e4e4e7] bg-[#fafafa] p-3" key={item.id}>
                <span className="text-xs font-semibold text-[#18181b]">Phụ kiện bàn giao</span>
                <strong className="[overflow-wrap:anywhere] text-sm text-[#1f1f1f]">{item.name}</strong>
                <span className="[overflow-wrap:anywhere] text-xs leading-5 text-[#666666]">{[machineTitle(item.machine), item.code, formatDate(item.installedAt)].filter(Boolean).join(' - ')}</span>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState title="Chưa ghi nhận phụ kiện hoặc linh kiện thay thế riêng cho khách hàng này" />
        )}
      </section>
      ) : null}
    </div>
  );
}

type ActivityKind = 'repair' | 'maintenance' | 'demo' | 'purchase';
type ActivityMonth = { key: string; label: string; repair: number; maintenance: number; demo: number; purchase: number };

function CustomerActivityChart({ machines, customer }: { machines: CustomerMachine[]; customer: CustomerSummary }) {
  const now = new Date();
  const months: ActivityMonth[] = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - 5 + index, 1);
    return { key: `${date.getFullYear()}-${date.getMonth()}`, label: date.toLocaleDateString('vi-VN', { month: 'short' }), repair: 0, maintenance: 0, demo: 0, purchase: 0 };
  });
  const monthMap = new Map(months.map((month) => [month.key, month]));
  const records: Array<{ kind: ActivityKind; date?: string | null }> = [
    ...uniqueHistory([...machines.flatMap((machine) => machine.repairs ?? []), ...(customer.directRepairs ?? [])]).map((item) => ({ kind: 'repair' as const, date: item.reportedAt || item.completedAt })),
    ...uniqueHistory([...machines.flatMap((machine) => machine.maintenances ?? []), ...(customer.directMaintenances ?? [])]).map((item) => ({ kind: 'maintenance' as const, date: item.completedAt || item.scheduledDate })),
    ...machines.flatMap((machine) => (machine.demoLoans ?? [])
      .filter((loan) => loan.status !== 'CANCELLED' && loan.status !== 'PLANNED')
      .map((loan) => ({ kind: 'demo' as const, date: loan.handedOverAt || loan.plannedHandoverAt }))),
    ...machines.flatMap((machine) => (machine.inventoryMovements ?? [])
      .filter((movement) => movement.type === 'SELL')
      .map((movement) => ({ kind: 'purchase' as const, date: movement.occurredAt }))),
  ];

  records.forEach(({ kind, date: value }) => {
    if (!value) return;
    const date = new Date(value);
    if (Number.isNaN(date.getTime()) || date > now) return;
    const month = monthMap.get(`${date.getFullYear()}-${date.getMonth()}`);
    if (month) month[kind] += 1;
  });

  const series: Array<{ key: ActivityKind; label: string; color: string }> = [
    { key: 'repair', label: 'Sửa chữa', color: '#991b2b' },
    { key: 'maintenance', label: 'Bảo trì', color: '#2563a6' },
    { key: 'demo', label: 'Demo', color: '#b7791f' },
    { key: 'purchase', label: 'Mua máy', color: '#27805a' },
  ];
  const maxValue = Math.max(1, ...months.flatMap((month) => series.map(({ key }) => month[key])));
  const total = months.reduce((sum, month) => sum + series.reduce((monthTotal, item) => monthTotal + month[item.key], 0), 0);

  return (
    <section className={panelClass}>
      <PanelTitle title="Hoạt động khách hàng" subtitle="6 tháng gần nhất" />
      <div className="flex flex-wrap gap-x-4 gap-y-2 border-b border-border pb-3" aria-label="Chú giải biểu đồ">
        {series.map((item) => <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground" key={item.key}><span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: item.color }} />{item.label}</span>)}
      </div>
      {total ? (
        <div aria-label={`Biểu đồ hoạt động sáu tháng: ${series.map((item) => `${item.label} ${months.reduce((sum, month) => sum + month[item.key], 0)} lượt`).join(', ')}`} className="grid grid-cols-6 gap-2 pt-2" role="img">
          {months.map((month) => (
            <div className="grid min-w-0 justify-items-center gap-2" key={month.key}>
              <div className="flex h-36 w-full items-end justify-center gap-1 border-b border-[#e4e4e7] px-1">
                {series.map((item) => {
                  const count = month[item.key];
                  return <span aria-hidden="true" className="min-h-1 w-full max-w-5 rounded-t-sm transition-[height]" key={item.key} style={{ backgroundColor: item.color, height: `${count ? Math.max(8, (count / maxValue) * 128) : 3}px`, opacity: count ? 1 : 0.15 }} title={`${item.label}: ${count} lượt`} />;
                })}
              </div>
              <span className="text-[11px] font-semibold text-muted-foreground">{month.label}</span>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState title="Chưa có hoạt động trong 6 tháng gần đây" />
      )}
      <div className="grid grid-cols-2 gap-2 border-t border-border pt-3 sm:grid-cols-4">
        {series.map((item) => <div className="grid gap-1 rounded-lg bg-muted/30 px-3 py-2" key={item.key}><span className="text-[11px] font-medium text-muted-foreground">{item.label}</span><strong className="text-sm font-bold">{months.reduce((sum, month) => sum + month[item.key], 0)} lượt</strong></div>)}
      </div>
    </section>
  );
}

type UpcomingMaintenance = { machine: CustomerMachine; date: string; status: string; code?: string | null };

function getUpcomingMaintenance(machines: CustomerMachine[], directMaintenances: MachineHistory[]): UpcomingMaintenance[] {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return machines.flatMap((machine) => {
    const histories = uniqueHistory([
      ...(machine.maintenances ?? []),
      ...directMaintenances.filter((item) => item.machine?.id === machine.id),
    ]);
    const planned = histories.filter((item) => !['COMPLETED', 'CANCELLED'].includes(item.status || '') && item.scheduledDate)
      .map((item) => ({ machine, date: item.scheduledDate as string, status: item.status === 'OVERDUE' || new Date(item.scheduledDate as string).getTime() < today.getTime() ? 'OVERDUE' : item.status || 'SCHEDULED', code: item.code }))
      .filter((item) => !Number.isNaN(new Date(item.date).getTime()));
    const nextDue = histories.filter((item) => item.status === 'COMPLETED' && item.nextDueDate)
      .map((item) => ({ machine, date: item.nextDueDate as string, status: new Date(item.nextDueDate as string).getTime() < today.getTime() ? 'OVERDUE' : 'SCHEDULED', code: item.code }))
      .filter((item) => !Number.isNaN(new Date(item.date).getTime()));
    const candidates = [...planned, ...nextDue].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    const next = candidates.find((item) => item.status === 'OVERDUE' || new Date(item.date).getTime() >= today.getTime()) || candidates.find((item) => item.status === 'OVERDUE');
    return next ? [next] : [];
  }).sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
}

function uniqueHistory(items: MachineHistory[]) {
  return [...new Map(items.map((item) => [item.id, item])).values()];
}

function UpcomingMaintenancePanel({ items, customerId, returnTo }: { items: UpcomingMaintenance[]; customerId: string; returnTo: string }) {
  return (
    <section className={`${panelClass} h-fit self-start`} style={{ alignSelf: 'start', height: 'fit-content' }}>
      <PanelTitle title="Bảo trì tiếp theo" subtitle={`${items.length} máy`} />
      {items.length ? (
        <div className="grid gap-2">
          {items.slice(0, 6).map((item) => {
            const overdue = item.status === 'OVERDUE' || new Date(item.date).getTime() < new Date(new Date().setHours(0, 0, 0, 0)).getTime();
            return (
              <article className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-border bg-background p-3" key={`${item.machine.id}-${item.code || item.date}`}>
                <div className="min-w-0"><Link className="block truncate text-sm font-bold text-foreground hover:text-primary" to={`/technical-machines/${item.machine.id}`}>{machineTitle(item.machine)}</Link><span className="mt-1 block truncate text-xs text-muted-foreground">{item.machine.serialNumber ? `S/N ${item.machine.serialNumber}` : item.code || 'Bảo trì định kỳ'}</span></div>
                <div className="text-right"><strong className={`block text-sm ${overdue ? 'text-destructive' : 'text-foreground'}`}>{formatDate(item.date)}</strong><span className={`text-[11px] font-semibold ${overdue ? 'text-destructive' : 'text-muted-foreground'}`}>{overdue ? 'Quá hạn' : 'Đã lên lịch'}</span></div>
                <Button asChild className="col-span-2 min-h-9 justify-center" variant="secondary"><Link to={`/service-tickets/create?kind=maintenance&machineId=${item.machine.id}&customerId=${customerId}&returnTo=${returnTo}`}><CalendarClock size={15} />Tạo phiếu bảo trì</Link></Button>
              </article>
            );
          })}
        </div>
      ) : (
        <EmptyState title="Chưa có lịch bảo trì tiếp theo cho máy khách" />
      )}
    </section>
  );
}

function WorkHistoryCard({
  isExpanded,
  item,
  onToggle,
  returnTo,
}: {
  isExpanded: boolean;
  item: TimelineItem;
  onToggle: () => void;
  returnTo: string;
}) {
  const machineLabel = item.machine ? machineTitle(item.machine) : item.machineLabel;
  const href = workItemHref(item, returnTo);
  const usedPartsText = formatUsedParts(item.usedParts);
  const workLogsText = formatWorkLogs(item.workLogs);
  const checklistText = formatChecklist(item.checklistItems);
  const detailRows = [
    { label: 'Mã phiếu', value: item.code },
    { label: 'Loại việc', value: item.type ? displayStatus(item.type) : taskKindLabel(item.kind) },
    { label: 'Ưu tiên', value: item.priority ? displayStatus(item.priority) : '' },
    { label: 'Ngày báo/lập', value: formatDate(item.reportedAt || item.installedAt || item.date) },
    { label: 'Lịch hẹn', value: formatDate(item.scheduledDate) },
    { label: 'Hoàn tất', value: formatDate(item.completedAt) },
    { label: 'Bảo hành đến', value: formatDate(item.warrantyEndDate) },
    { label: 'Kỹ sư/người tạo', value: item.person },
    { label: 'Thiết bị', value: machineLabel },
  ].filter((row) => row.value);
  const longNotes = [
    { label: 'Mô tả ban đầu', value: item.description },
    { label: 'Kết quả xử lý', value: item.resultNote },
    { label: 'Vật tư/phụ kiện đã dùng', value: usedPartsText },
    { label: 'Nhật ký xử lý', value: workLogsText },
    { label: 'Checklist công việc', value: checklistText },
    { label: 'Ghi chú', value: item.note && item.note !== item.description && item.note !== item.resultNote ? item.note : '' },
  ].filter((row) => row.value);

  return (
    <article className="grid min-w-0 gap-3 rounded-2xl border border-[#e4e4e7] bg-white p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
      <div className="grid min-w-0 grid-cols-[36px_minmax(0,1fr)] gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#f4f4f5] text-[#333333]">
          {item.kind === 'repair' ? <Wrench size={16} /> : item.kind === 'maintenance' ? <CalendarClock size={16} /> : item.kind === 'inventory' ? <ClipboardList size={16} /> : <Stethoscope size={16} />}
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <strong className="min-w-0 [overflow-wrap:anywhere] text-sm font-extrabold text-[#1f1f1f]">{item.code || item.title}</strong>
            <span className="rounded-md bg-[#f4f4f5] px-2 py-1 text-[11px] font-bold text-[#52525b]">{taskKindLabel(item.kind)}</span>
            <span className="rounded-md border border-[#e4e4e7] px-2 py-1 text-[11px] font-bold text-[#555555]">{displayStatus(item.status)}</span>
          </div>
          <span className="mt-1 block [overflow-wrap:anywhere] text-xs text-[#666666]">
            {[formatDate(item.date), machineLabel, item.person].filter(Boolean).join(' · ') || item.title}
          </span>
          {item.note ? <span className="mt-2 line-clamp-2 block [overflow-wrap:anywhere] text-xs leading-5 text-[#52525b]">{item.note}</span> : null}
        </div>
      </div>

      <div className="flex flex-wrap gap-2 pl-12 sm:pl-0">
        <Button onClick={onToggle} type="button" variant="secondary">
          {isExpanded ? 'Ẩn chi tiết' : 'Chi tiết'}
          <ChevronDown className={`transition ${isExpanded ? 'rotate-180' : ''}`} size={15} />
        </Button>
        {href ? <Button asChild variant="secondary"><Link to={href}>Mở phiếu<ArrowRight size={15} /></Link></Button> : null}
      </div>

      {isExpanded ? (
        <div className="grid gap-3 rounded-2xl border border-[#e4e4e7] bg-white p-3 sm:ml-[46px]">
          {detailRows.length ? (
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {detailRows.map((row) => (
                <div className="grid gap-1 rounded-xl bg-[#fafafa] px-3 py-2" key={row.label}>
                  <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#8a8a8a]">{row.label}</span>
                  <strong className="[overflow-wrap:anywhere] text-xs text-[#333333]">{row.value}</strong>
                </div>
              ))}
            </div>
          ) : null}
          {longNotes.length ? (
            <div className="grid gap-2">
              {longNotes.map((row) => (
                <div className="grid gap-1 rounded-xl border border-[#eeeeee] bg-white px-3 py-2" key={row.label}>
                  <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#8a8a8a]">{row.label}</span>
                  <p className="whitespace-pre-wrap [overflow-wrap:anywhere] text-xs font-medium leading-5 text-[#333333]">{row.value}</p>
                </div>
              ))}
            </div>
          ) : null}
          {!detailRows.length && !longNotes.length ? <EmptyState title="Phiếu này chưa có thông tin chi tiết bổ sung" /> : null}
        </div>
      ) : null}
    </article>
  );
}

function formatUsedParts(parts: TimelineItem['usedParts']) {
  return (parts ?? [])
    .map((part) =>
      [
        part.name,
        part.quantity ? `SL ${part.quantity}${part.unit ? ` ${part.unit}` : ''}` : '',
        part.serialNumber ? `S/N ${part.serialNumber}` : '',
        part.note,
      ]
        .filter(Boolean)
        .join(' - '),
    )
    .filter(Boolean)
    .join('\n');
}

function formatWorkLogs(logs: TimelineItem['workLogs']) {
  return (logs ?? [])
    .map((log) => [log.title, log.note].filter(Boolean).join(' - '))
    .filter(Boolean)
    .join('\n');
}

function formatChecklist(items: TimelineItem['checklistItems']) {
  return (items ?? [])
    .map((item) => [item.label, item.status ? displayStatus(item.status) : ''].filter(Boolean).join(' - '))
    .filter(Boolean)
    .join('\n');
}

function workItemHref(item: TimelineItem, returnTo: string) {
  if (item.kind === 'inventory') {
    return '';
  }

  if (item.kind === 'installation') {
    return `/installations/${item.id}/update?returnTo=${returnTo}`;
  }

  if (item.kind === 'maintenance') {
    return `/maintenance/${item.id}/update?returnTo=${returnTo}`;
  }

  return `/repairs/${item.id}/update?returnTo=${returnTo}`;
}

function matchWorkSearch(item: TimelineItem, search: string) {
  const keyword = search.trim().toLowerCase();
  if (!keyword) {
    return true;
  }

  const machineLabel = item.machine ? machineTitle(item.machine) : item.machineLabel;
  const haystack = [
    item.title,
    item.code,
    item.description,
    item.note,
    item.resultNote,
    item.person,
    item.priority,
    item.type,
    item.status,
    displayStatus(item.status),
    displayStatus(item.priority),
    displayStatus(item.type),
    machineLabel,
    item.machine?.machineCode,
    item.machine?.serialNumber,
    item.machine?.modelName,
    item.machine?.name,
    taskKindLabel(item.kind),
    formatDate(item.date),
    formatDate(item.reportedAt),
    formatDate(item.scheduledDate),
    formatDate(item.completedAt),
    formatDate(item.installedAt),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  return haystack.includes(keyword);
}

function TaskCompactCard({ task }: { task: OpenTaskItem }) {
  return (
    <div className="grid min-w-0 gap-3 rounded-2xl border border-[#e4e4e7] bg-[#fafafa] p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <span className="text-xs font-semibold text-[#18181b]">{taskKindLabel(task.kind)}</span>
          <strong className="mt-1 block [overflow-wrap:anywhere] text-sm text-[#1f1f1f]">{task.title}</strong>
        </div>
        <span className="rounded-lg border border-[#ededf0] bg-white px-2 py-1 text-[11px] font-bold text-[#555555]">{displayStatus(task.status)}</span>
      </div>
      <span className="min-w-0 [overflow-wrap:anywhere] text-xs leading-5 text-[#666666]">
        {[formatDate(task.date), task.machine ? machineTitle(task.machine) : task.machineLabel].filter(Boolean).join(' - ') || 'Chưa có thông tin máy'}
      </span>
      <Button asChild className="justify-center" variant="secondary">
        <Link to={task.href}>Cập nhật phiếu</Link>
      </Button>
    </div>
  );
}

function MachineCard({ customerId, machine, returnTo, demo = false }: { customerId: string; machine: CustomerMachine; returnTo: string; demo?: boolean }) {
  const demoLoan = machine.demoLoans?.[0];
  return (
    <article className="grid min-w-0 gap-3 rounded-[22px] border border-[#ededf0] bg-[#fafafa] p-4 transition hover:border-[#e4e4e7] hover:bg-[#fafafa]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <strong className="block [overflow-wrap:anywhere] text-sm text-[#1f1f1f]">{machineTitle(machine)}</strong>
          <span className="mt-1 block [overflow-wrap:anywhere] text-xs text-[#666666]">{[categoryLabels[machine.productCategory || ''], machine.manufacturer, machine.serialNumber ? `S/N ${machine.serialNumber}` : ''].filter(Boolean).join(' - ') || 'Chưa đủ thông tin máy'}</span>
        </div>
        <span className={`rounded-lg border px-2.5 py-1 text-xs font-bold ${demo ? 'border-[#efd8a8] bg-[#fff8ed] text-[#9b5a17]' : 'border-[#ededf0] bg-white text-[#333333]'}`}>{demo ? 'Đang demo' : displayStatus(machine.inventoryStatus || machine.status)}</span>
      </div>
      <div className="grid gap-2 text-xs text-[#666666] sm:grid-cols-3">
        {demo ? <span>Phiếu demo: <b className="font-semibold text-[#333333]">{demoLoan?.ticketCode || demoLoan?.code || '-'}</b></span> : <span>Lắp đặt: <b className="font-semibold text-[#333333]">{formatDate(machine.installDate) || '-'}</b></span>}
        {demo ? <span>Dự kiến thu hồi: <b className="font-semibold text-[#333333]">{formatDate(demoLoan?.expectedReturnAt) || '-'}</b></span> : <span>Bảo hành: <b className="font-semibold text-[#333333]">{formatDate(machine.warrantyEndDate) || '-'}</b></span>}
        <span>Kỹ sư máy: <b className="font-semibold text-[#333333]">{machine.primaryEngineer?.fullName || machine.installedBy?.fullName || '-'}</b></span>
      </div>
      <div className="flex flex-wrap gap-2">
        {demo ? (
          <Button asChild variant="secondary">
            <Link to="/service-tickets?type=demo">Xem phiếu demo</Link>
          </Button>
        ) : null}
        <Button asChild variant="secondary">
          <Link to={`/technical-machines/${machine.id}`}>
            Xem máy
            <ArrowRight size={15} />
          </Link>
        </Button>
        <Button asChild variant="secondary">
          <Link to={`/service-tickets/create?kind=repair&machineId=${machine.id}&customerId=${customerId}&returnTo=${returnTo}`}>Sửa chữa</Link>
        </Button>
        <Button asChild variant="secondary">
          <Link to={`/service-tickets/create?kind=maintenance&machineId=${machine.id}&customerId=${customerId}&returnTo=${returnTo}`}>Bảo trì</Link>
        </Button>
      </div>
    </article>
  );
}

function ProfileFact({ icon, label, value, hint }: { icon: ReactNode; label: string; value: string; hint?: string }) {
  return (
    <div className="flex min-w-0 items-start gap-2.5 border-b border-border px-3 py-3 last:border-b-0 sm:odd:border-r xl:border-b-0 xl:border-r xl:px-4">
      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-background text-primary">{icon}</span>
      <div className="min-w-0">
        <span className="block text-[11px] font-semibold text-muted-foreground">{label}</span>
        <strong className="mt-0.5 block truncate text-sm font-bold text-foreground" title={value}>{value}</strong>
        {hint ? <span className="mt-0.5 block truncate text-xs text-muted-foreground" title={hint}>{hint}</span> : null}
      </div>
    </div>
  );
}

export function Metric({ icon, label, value }: { icon: ReactNode; label: string; value: number }) {
  return (
    <Card className="grid grid-cols-[42px_minmax(0,1fr)] items-center gap-3 bg-muted/30 p-3 shadow-none">
      <div className="flex h-10 w-10 items-center justify-center rounded-md bg-card text-primary">{icon}</div>
      <div>
        <strong className="block text-xl font-extrabold leading-tight text-[#1f1f1f]">{value}</strong>
        <span className="text-xs font-bold text-[#666666]">{label}</span>
      </div>
    </Card>
  );
}

function InfoTile({ icon, label, value, hint }: { icon: ReactNode; label: string; value: string; hint?: string }) {
  return (
    <Card className="grid grid-cols-[38px_minmax(0,1fr)] gap-3 bg-muted/30 p-3 shadow-none">
      <div className="flex h-9 w-9 items-center justify-center rounded-md bg-card text-primary">{icon}</div>
      <div className="min-w-0">
        <span className="text-xs font-bold text-[#666666]">{label}</span>
        <strong className="block truncate text-sm font-extrabold text-[#1f1f1f]">{value}</strong>
        {hint ? <span className="block truncate text-xs text-[#8a8a8a]">{hint}</span> : null}
      </div>
    </Card>
  );
}

function PanelTitle({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h3 className="text-base font-extrabold text-[#1f1f1f]">{title}</h3>
      {subtitle ? <span className="text-xs font-semibold text-[#666666]">{subtitle}</span> : null}
    </div>
  );
}

export function EmptyState({ title }: { title: string }) {
  return <div className="rounded-2xl border border-dashed border-[#e4e4e7] bg-[#fafafa] px-4 py-6 text-center text-sm font-bold text-[#666666]">{title}</div>;
}

const panelClass = 'grid min-w-0 content-start gap-3 rounded-lg border border-border bg-card p-5 shadow-sm';
