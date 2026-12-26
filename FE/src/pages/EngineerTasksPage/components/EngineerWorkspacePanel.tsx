import { Input } from '@/components/ui/input';
import { PaginationBar } from '@/components/DataListControls';
import { SearchField } from '@/components/DataListControls';
import { NativeSelect } from '@/components/ui/native-select';
import { FileText, Loader2, Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { ReactNode } from 'react';
import { businessTabs, dailyWorkStatusMeta, dailyWorkTypeLabels } from '../constants';
import type { BusinessTab, DailyWorkNote, EngineerTask, KindFilter, TaskFilter } from '../types';
import { formatDailyWorkDate, formatDailyWorkTime, weeklyReportHrefForDailyWork } from '../utils';
import { EngineerTaskRow } from './EngineerTaskRow';
import { EngineerAvatar } from '../../../components/EngineerAvatar';
import '../../DailyWorkCalendarPage/calendar.css';

type TaskGroup = {
  key: string;
  label: string;
  items: EngineerTask[];
};

type EngineerWorkspacePanelProps = {
  businessTab: BusinessTab;
  businessTabCounts: Record<BusinessTab, number>;
  currentPage: number;
  filter: TaskFilter;
  groupedTasks: TaskGroup[];
  kindFilter: KindFilter;
  loading: boolean;
  loadingDailyWork: boolean;
  tasksUnavailable: boolean;
  notesUnavailable: boolean;
  notes: DailyWorkNote[];
  engineerName: string;
  engineerPhotoUrl?: string | null;
  onBusinessTabChange: (tab: BusinessTab) => void;
  onFilterChange: (filter: TaskFilter) => void;
  onKindFilterChange: (filter: KindFilter) => void;
  onOpenTask: (task: EngineerTask) => void;
  onPageChange: (page: number) => void;
  onQueryChange: (query: string) => void;
  query: string;
  pageCount: number;
  pageSize: number;
  totalCount: number;
};

export function EngineerWorkspacePanel({
  businessTab,
  businessTabCounts,
  currentPage,
  filter,
  groupedTasks,
  kindFilter,
  loading,
  loadingDailyWork,
  tasksUnavailable,
  notesUnavailable,
  notes,
  engineerName,
  engineerPhotoUrl,
  onBusinessTabChange,
  onFilterChange,
  onKindFilterChange,
  onOpenTask,
  onPageChange,
  onQueryChange,
  query,
  pageCount,
  pageSize,
  totalCount,
}: EngineerWorkspacePanelProps) {
  return (
    <section className="engineer-task-panel">
      <BusinessTabBar activeTab={businessTab} counts={businessTabCounts} loading={loading || tasksUnavailable} loadingDailyWork={loadingDailyWork || notesUnavailable} onChange={onBusinessTabChange} />

      <TaskToolbar
        businessTab={businessTab}
        filter={filter}
        kindFilter={kindFilter}
        onFilterChange={onFilterChange}
        onKindFilterChange={onKindFilterChange}
        onQueryChange={onQueryChange}
        query={query}
      />

      <div className="task-list">
        {loading && businessTab !== 'calendar' ? <TaskLoadingState label="Đang tải việc được giao..." /> : null}

        {!notesUnavailable && businessTab === 'calendar' ? (
          <DailyWorkNotesList engineerName={engineerName} engineerPhotoUrl={engineerPhotoUrl} loading={loadingDailyWork} notes={notes} />
        ) : null}

        {!loading && !tasksUnavailable && businessTab !== 'calendar' && groupedTasks.length === 0 ? (
          <TaskEmptyState
            title={businessTabCounts[businessTab] > 0 ? 'Không có việc khớp với bộ lọc hiện tại' : 'Chưa có công việc được giao'}
            action={filter !== 'all' || kindFilter !== 'all' || query ? (
              <button className="secondary-button compact" onClick={() => { onFilterChange('all'); onKindFilterChange('all'); onQueryChange(''); }} type="button">
                Xem tất cả công việc
              </button>
            ) : null}
          />
        ) : null}

        {businessTab !== 'calendar'
          ? groupedTasks.map((group) => (
              <section className="engineer-day-group" key={group.key}>
                <div className="engineer-day-group__head">
                  <div>
                    <span>Ngày hẹn</span>
                    <strong>{group.label}</strong>
                  </div>
                  <em>{group.items.length} phiếu</em>
                </div>
                <div className="grid">
                  {group.items.map((task) => (
                    <EngineerTaskRow key={`${task.kind}-${task.id}`} onOpen={onOpenTask} task={task} />
                  ))}
                </div>
              </section>
            ))
          : null}

        {!(businessTab === 'calendar' ? loadingDailyWork : loading) && totalCount > pageSize ? (
          <PaginationBar
            count={totalCount}
            itemLabel={businessTab === 'calendar' ? 'lịch công việc' : 'phiếu'}
            onPageChange={onPageChange}
            page={currentPage}
            pageSize={pageSize}
            totalPages={pageCount}
          />
        ) : null}
      </div>
    </section>
  );
}

function BusinessTabBar({
  activeTab,
  counts,
  loading,
  loadingDailyWork,
  onChange,
}: {
  activeTab: BusinessTab;
  counts: Record<BusinessTab, number>;
  loading: boolean;
  loadingDailyWork: boolean;
  onChange: (tab: BusinessTab) => void;
}) {
  return (
    <div className="engineer-business-tabs" aria-label="Nhóm công việc">
      {businessTabs.map((tab) => (
        <button className={activeTab === tab.value ? 'active' : ''} key={tab.value} onClick={() => onChange(tab.value)} type="button">
          <span>{tab.label}</span>
          <strong>{tab.value === 'calendar' ? (loadingDailyWork ? '—' : counts[tab.value]) : (loading ? '—' : counts[tab.value])}</strong>
        </button>
      ))}
    </div>
  );
}

function TaskToolbar({
  businessTab,
  filter,
  kindFilter,
  onFilterChange,
  onKindFilterChange,
  onQueryChange,
  query,
}: {
  businessTab: BusinessTab;
  filter: TaskFilter;
  kindFilter: KindFilter;
  onFilterChange: (filter: TaskFilter) => void;
  onKindFilterChange: (filter: KindFilter) => void;
  onQueryChange: (query: string) => void;
  query: string;
}) {
  return (
    <div className="task-toolbar">
      <SearchField ariaLabel="Tìm công việc" className="task-search" onChange={onQueryChange} onClear={() => onQueryChange('')} placeholder="Phiếu, máy, serial, khách hàng" value={query} />
      <div className="task-toolbar__filters">
        <label className="task-filter-select task-status-select">
          <span>Trạng thái</span>
          <NativeSelect onChange={(event) => onFilterChange(event.target.value as TaskFilter)} value={filter}>
            <option value="action">Cần xử lý</option>
            <option value="revision">Cần bổ sung</option>
            <option value="review">Chờ duyệt</option>
            <option value="progress">Đang làm</option>
            <option value="done">Hoàn tất</option>
            <option value="all">Tất cả</option>
          </NativeSelect>
        </label>
        {businessTab === 'all' || businessTab === 'warranty' ? (
          <label className="task-filter-select">
            <span>Loại công việc</span>
            <NativeSelect onChange={(event) => onKindFilterChange(event.target.value as KindFilter)} value={kindFilter}>
              {businessTab === 'all' ? (
                <>
                  <option value="all">Tất cả</option>
                  <option value="repair">Sửa chữa</option>
                  <option value="maintenance">Bảo trì</option>
                  <option value="installation">Lắp đặt</option>
                </>
              ) : (
                <>
                  <option value="all">Tất cả</option>
                  <option value="repair">Sửa chữa</option>
                  <option value="maintenance">Bảo trì</option>
                </>
              )}
            </NativeSelect>
          </label>
        ) : null}
      </div>
    </div>
  );
}

function DailyWorkNotesList({ loading, notes, engineerName, engineerPhotoUrl }: { loading: boolean; notes: DailyWorkNote[]; engineerName: string; engineerPhotoUrl?: string | null }) {
  if (loading) {
    return <TaskLoadingState label="Đang tải lịch công việc..." />;
  }

  if (notes.length === 0) {
    return <TaskEmptyState title="Chưa có lịch công việc phù hợp" />;
  }

  const todayKey = new Date().toISOString().slice(0, 10);
  const lanes = [
    { id: 'pending', title: 'Chờ xác nhận', notes: notes.filter((note) => note.status === 'DRAFT' || note.status === 'PENDING') },
    { id: 'today', title: 'Hôm nay', notes: notes.filter((note) => (note.status || 'APPROVED') === 'APPROVED' && note.workDate.slice(0, 10) === todayKey) },
    { id: 'upcoming', title: 'Sắp tới', notes: notes.filter((note) => (note.status || 'APPROVED') === 'APPROVED' && note.workDate.slice(0, 10) > todayKey) },
    { id: 'history', title: 'Cần xem lại', notes: notes.filter((note) => note.status === 'REJECTED' || note.status === 'CANCELLED' || note.workDate.slice(0, 10) < todayKey) },
  ];
  return <div aria-label="Bảng to-do lịch công việc" className="calendar-kanban engineer-calendar-kanban" role="region">
    {lanes.map((lane) => <section className={`calendar-kanban-lane lane-${lane.id}`} key={lane.id}>
      <header><span><strong>{lane.title}</strong><small>{lane.notes.length} lịch</small></span><em>{lane.notes.length}</em></header>
      <div className="calendar-kanban-cards">{lane.notes.length ? lane.notes.map((note) => {
        const status = dailyWorkStatusMeta[note.status || 'APPROVED'];
        return <article className="calendar-kanban-card" key={note.id}>
          <span className="calendar-kanban-card-date">{formatDailyWorkDate(note.workDate)} · {dailyWorkTypeLabels[note.type || 'WORK']}</span>
          <strong>{note.title}</strong>
          {note.note ? <span className="calendar-kanban-card-note">{note.note}</span> : null}
          {note.rejectReason ? <span className="calendar-kanban-card-note">Lý do: {note.rejectReason}</span> : null}
          <span className={`rounded-full border px-2 py-1 text-[11px] font-semibold ${status.className}`}>{status.label}</span>
          <span className="calendar-kanban-card-footer"><EngineerAvatar className="size-7 text-[9px]" name={engineerName} photoUrl={engineerPhotoUrl} /><span>{engineerName}</span><i>{formatDailyWorkTime(note)}</i></span>
          {note.status === 'REJECTED' || note.status === 'CANCELLED' ? null : <Link className="secondary-button compact justify-center" to={weeklyReportHrefForDailyWork(note)}><FileText size={15} />Báo cáo tuần</Link>}
        </article>;
      }) : <p className="calendar-kanban-empty">Không có lịch trong nhóm này</p>}</div>
    </section>)}
  </div>;
}

function TaskLoadingState({ label }: { label: string }) {
  return (
    <div className="flex min-h-40 items-center justify-center gap-2 p-6 text-[#666666]">
      <Loader2 className="spin-icon" size={18} />
      {label}
    </div>
  );
}

function TaskEmptyState({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div className="grid min-h-28 place-items-center gap-3 p-6 text-center text-[#666666]">
      <strong className="text-[#1f1f1f]">{title}</strong>
      {action}
    </div>
  );
}
