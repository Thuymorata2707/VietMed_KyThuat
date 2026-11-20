import { CalendarDays, ClipboardCheck, FileBarChart2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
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
  const [currentTab, setCurrentTab] = useState<WorkReportTab>(() => normalizeTab(searchParams.get('tab') || initialTab));

  useEffect(() => {
    setCurrentTab(normalizeTab(searchParams.get('tab') || initialTab));
  }, [initialTab]);

  function selectTab(tab: WorkReportTab) {
    setCurrentTab(tab);
    const next = new URLSearchParams(searchParams);
    next.set('tab', tab);
    setSearchParams(next, { replace: true });
  }

  return (
    <>
      <PageFrame className="pb-0">
        <Card className="rounded-lg p-1 shadow-none">
            <div aria-label="Chọn lịch hoặc báo cáo" className="grid gap-1 rounded-md bg-muted p-1 md:grid-cols-3" role="group">
              {tabs.map((tab) => {
                const active = tab.value === currentTab;
                return (
                  <Button
                    aria-pressed={active}
                    className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-[11px] px-3 text-sm font-bold transition ${
                      active
                        ? 'bg-primary text-primary-foreground shadow-sm hover:bg-primary/90'
                        : 'text-muted-foreground shadow-none hover:bg-background hover:text-foreground'
                    }`}
                    key={tab.value}
                    onClick={() => selectTab(tab.value)}
                    type="button"
                    variant={active ? 'default' : 'ghost'}
                  >
                    {tab.icon}
                    {tab.label}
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
