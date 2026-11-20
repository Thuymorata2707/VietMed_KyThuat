import { BarChart3, BriefcaseBusiness, Users } from 'lucide-react';
import { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { RoleName } from '../../auth/roles';

type ReportsHubSection = 'overview' | 'operations' | 'customers';

const sectionCopy: Record<ReportsHubSection, string> = {
  overview: 'Theo dõi hoạt động, khách hàng và thiết bị của phòng kỹ thuật trong kỳ.',
  operations: 'Phân tích tải công việc theo kỹ sư, máy và model trong kỳ.',
  customers: 'Tra cứu lịch sử dịch vụ, thiết bị và mức độ hoạt động theo khách hàng.',
};

export function ReportsHubHeader({
  active,
  currentRole,
  from,
  to,
  engineerId,
  actions,
}: {
  active: ReportsHubSection;
  currentRole: RoleName;
  from: string;
  to: string;
  engineerId?: string;
  actions?: ReactNode;
}) {
  const sections: Array<{ key: ReportsHubSection; label: string; path: string; view: string; focus?: string; icon: ReactNode; roles: RoleName[] }> = [
    { key: 'overview', label: currentRole === 'engineer' ? 'Cá nhân' : 'Tổng quan', path: '/reports', view: 'summary', icon: <BarChart3 size={16} />, roles: ['admin', 'manager', 'engineer'] },
    { key: 'operations', label: 'Vận hành', path: '/reports', view: 'operations', focus: 'engineers', icon: <BriefcaseBusiness size={16} />, roles: ['admin', 'manager', 'engineer'] },
    { key: 'customers', label: 'Khách hàng', path: '/reports', view: 'customers', icon: <Users size={16} />, roles: ['admin', 'manager', 'engineer'] },
  ];

  function sectionHref(section: (typeof sections)[number]) {
    const params = new URLSearchParams();
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    if (engineerId) params.set('engineerId', engineerId);
    params.set('view', section.view);
    if (section.focus) params.set('focus', section.focus);
    const query = params.toString();
    return query ? `${section.path}?${query}` : section.path;
  }

  return (
    <header className="grid gap-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#991b2b]">{currentRole === 'engineer' ? 'BÁO CÁO CÁ NHÂN' : 'PHÒNG KỸ THUẬT'}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-[-0.025em] text-[#252c30]">Báo cáo &amp; phân tích</h1>
          <p className="mt-1.5 max-w-3xl text-sm leading-6 text-[#68615e]">{active === 'overview' && currentRole === 'engineer' ? 'Theo dõi hoạt động, khách hàng và thiết bị được phân công cho bạn trong kỳ.' : sectionCopy[active]}</p>
        </div>
        {actions ? <div className="shrink-0">{actions}</div> : null}
      </div>
      <nav aria-label="Góc nhìn báo cáo kỹ thuật" className="flex min-w-0 gap-1.5 overflow-x-auto rounded-xl border border-[#e8e3df] bg-white p-1.5">
        {sections.filter((section) => section.roles.includes(currentRole)).map((section) => {
          const selected = active === section.key;
          return (
            <Link
              aria-current={selected ? 'page' : undefined}
              className={`inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg px-3.5 text-sm font-medium transition-colors ${selected ? 'bg-[#f8ecee] text-[#8f1d2c]' : 'text-[#5d5855] hover:bg-[#f7f5f3] hover:text-[#252c30]'}`}
              key={section.key}
              to={sectionHref(section)}
            >
              {section.icon}
              {section.label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
