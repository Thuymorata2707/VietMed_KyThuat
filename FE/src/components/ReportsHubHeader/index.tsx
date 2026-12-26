import { ChartColumn, BarChart3, BriefcaseBusiness, Users } from 'lucide-react';
import { ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { RoleName } from '../../auth/roles';

type ReportsHubSection = 'statistics' | 'overview' | 'operations' | 'customers';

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
  const [currentParams] = useSearchParams();
  const sections: Array<{ key: ReportsHubSection; label: string; path: string; view: string; focus?: string; icon: ReactNode; roles: RoleName[] }> = [
    { key: 'overview', label: currentRole === 'engineer' ? 'Cá nhân' : 'Tổng quan', path: '/reports', view: 'summary', icon: <BarChart3 size={16} />, roles: ['admin', 'manager', 'engineer'] },
    { key: 'statistics', label: 'Thống kê', path: '/reports', view: 'statistics', icon: <ChartColumn size={16} />, roles: ['admin', 'manager', 'engineer'] },
    { key: 'operations', label: 'Vận hành', path: '/reports', view: 'operations', focus: 'engineers', icon: <BriefcaseBusiness size={16} />, roles: ['admin', 'manager', 'engineer'] },
    { key: 'customers', label: 'Khách hàng', path: '/reports', view: 'customers', icon: <Users size={16} />, roles: ['admin', 'manager', 'engineer'] },
  ];

  function sectionHref(section: (typeof sections)[number]) {
    const params = new URLSearchParams();
    for (const key of ['scope', 'basis', 'customer', 'model', 'province']) {
      if (key === 'scope' && section.key === 'statistics') continue;
      const value = currentParams.get(key);
      if (value) params.set(key, value);
    }
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    if (engineerId) params.set('engineerId', engineerId);
    params.set('view', section.view);
    if (section.focus) params.set('focus', section.focus);
    const query = params.toString();
    return query ? `${section.path}?${query}` : section.path;
  }

  return (
    <header className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-semibold tracking-[-0.025em] text-[#252c30]">{currentRole === 'engineer' ? 'Báo cáo cá nhân' : 'Báo cáo & phân tích'}</h1>
        </div>
        {actions ? <div className="shrink-0">{actions}</div> : null}
      </div>
      <nav aria-label="Góc nhìn báo cáo kỹ thuật" className="flex min-w-0 gap-1.5 overflow-x-auto max-sm:grid max-sm:grid-cols-2 max-sm:gap-1 rounded-xl border border-[#e8e3df] bg-white p-1.5">
        {sections.filter((section) => section.roles.includes(currentRole)).map((section) => {
          const selected = active === section.key;
          return (
            <Link
              aria-current={selected ? 'page' : undefined}
              className={`inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg px-3.5 text-sm font-medium transition-colors max-sm:justify-center max-sm:px-0 max-sm:text-[13px] max-sm:[&>svg]:hidden ${selected ? 'bg-[#f8ecee] text-[#8f1d2c]' : 'text-[#5d5855] hover:bg-[#f7f5f3] hover:text-[#252c30]'}`}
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
