import { CalendarDays, ClipboardCheck, FileBarChart2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ApiUser } from '../../api';
import { RoleName } from '../../auth/roles';
import { PageFrame } from '../../components/PageFrame';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { DailyReportsPage } from '../DailyReportsPage';
import { DailyWorkCalendarPage } from '../DailyWorkCalendarPage';
import { WeeklyReportsPage } from '../WeeklyReportsPage';

type WorkReportsPageProps = {
  currentRole: RoleName;
  initialTab?: WorkReportTab;
  user: ApiUser;
};

type WorkReportTab = 'calendar' | 'daily' | 'weekly';

const tabs: Array<{ value: WorkReportTab; label: string; icon: ReactNode }> = [
  {
    value: 'calendar',
    label: 'Lịch công việc',
    icon: <CalendarDays size={17} />,
  },
  {
    value: 'daily',
    label: 'Xác nhận cuối ngày',
    icon: <ClipboardCheck size={17} />,
  },
  {
    value: 'weekly',
    label: 'Báo cáo tuần',
    icon: <FileBarChart2 size={17} />,
  },
];

export function WorkReportsPage({ currentRole, initialTab = 'calendar', user }: WorkReportsPageProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const currentTab = normalizeTab(searchParams.get('tab') || initialTab);

  function selectTab(tab: WorkReportTab) {
    const next = new URLSearchParams(searchParams);
    next.set('tab', tab);
    setSearchParams(next, { replace: true });
  }

  return (
    <>
      <PageFrame className="!pb-3">
        <Card className="rounded-lg p-1 shadow-none">
          <div aria-label="Chọn lịch hoặc báo cáo" className="grid grid-cols-3 gap-1" role="group">
            {tabs.map((tab) => {
              const active = tab.value === currentTab;
              return (
                <Button
                  aria-label={tab.label}
                  aria-pressed={active}
                  className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-2 text-sm font-semibold transition-colors max-sm:!px-1 max-sm:!text-xs max-sm:[&>svg]:hidden ${
                    active
                      ? 'bg-brand-soft text-primary shadow-none hover:bg-brand-soft'
                      : 'text-muted-foreground shadow-none hover:bg-background hover:text-foreground'
                  }`}
                  key={tab.value}
                  onClick={() => selectTab(tab.value)}
                  type="button"
                  variant="ghost"
                >
                  {tab.icon}
                  <span className="max-sm:hidden">{tab.label}</span>
                  <span className="sm:hidden">
                    {tab.value === 'calendar' ? 'Lịch' : tab.value === 'daily' ? 'Cuối ngày' : 'Báo cáo tuần'}
                  </span>
                </Button>
              );
            })}
          </div>
        </Card>
      </PageFrame>

      {currentTab === 'calendar' ? <DailyWorkCalendarPage currentRole={currentRole} user={user} /> : null}
      {currentTab === 'daily' ? <DailyReportsPage currentRole={currentRole} user={user} /> : null}
      {currentTab === 'weekly' ? <WeeklyReportsPage currentRole={currentRole} user={user} /> : null}
    </>
  );
}

function normalizeTab(value: string): WorkReportTab {
  if (value === 'daily' || value === 'weekly' || value === 'calendar') return value;
  return 'calendar';
}
