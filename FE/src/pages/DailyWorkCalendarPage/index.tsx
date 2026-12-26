import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { CalendarDays, ChevronLeft, ChevronRight, Loader2, Plus, X } from 'lucide-react';
import { QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Dispatch, FormEvent, SetStateAction, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ApiUser, apiFetchAllPages, apiFetch } from '../../api';
import { createPortal } from 'react-dom';
import { RoleName } from '../../auth/roles';
import { Notice } from '../../components/Notice';
import { DateInput } from '../../components/DateInput';
import { PageFrame } from '../../components/PageFrame';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { EngineerAvatar } from '../../components/EngineerAvatar';
import './calendar.css';
import { queryKeys } from '../../lib/queryKeys';

type DailyWorkCalendarPageProps = {
  currentRole: RoleName;
  user: ApiUser;
};

type DailyWorkNote = {
  id: string;
  title: string;
  note?: string | null;
  workDate: string;
  startTime?: string | null;
  endTime?: string | null;
  color?: string | null;
  type?: DailyWorkType;
  status?: DailyWorkStatus;
  rejectReason?: string | null;
  reviewer?: Pick<ApiUser, 'id' | 'email' | 'fullName'> | null;
  user?: ApiUser;
};

type DailyWorkType =
  | 'WORK'
  | 'BUSINESS_TRIP'
  | 'LEAVE'
  | 'UNPAID_LEAVE'
  | 'REPAIR'
  | 'INSTALLATION'
  | 'MAINTENANCE'
  | 'OTHER';
type DailyWorkStatus = 'DRAFT' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';

type NoteForm = {
  title: string;
  note: string;
  workDate: string;
  startTime: string;
  endTime: string;
  color: string;
  type: DailyWorkType;
};

type DailyWorkPayload = {
  title: string;
  note: string | null;
  workDate: string;
  startTime: string | null;
  endTime: string | null;
  color: string;
  type: DailyWorkType;
  userId?: string;
};

const scheduleTypeOptions = [
  { label: 'Văn phòng', type: 'WORK', title: 'Làm việc tại văn phòng', color: '#991b2b' },
  { label: 'Công tác', type: 'BUSINESS_TRIP', title: 'Công tác', color: '#475569' },
  { label: 'Nghỉ phép', type: 'LEAVE', title: 'Nghỉ phép', color: '#b45309' },
  { label: 'Nghỉ không phép', type: 'UNPAID_LEAVE', title: 'Nghỉ không phép', color: '#b5121b' },
  { label: 'Sửa chữa', type: 'REPAIR', title: 'Sửa chữa', color: '#991b2b' },
  { label: 'Lắp đặt', type: 'INSTALLATION', title: 'Lắp đặt', color: '#177245' },
  { label: 'Bảo trì', type: 'MAINTENANCE', title: 'Bảo trì/Bảo dưỡng', color: '#2563eb' },
  { label: 'Demo / dùng thử', type: 'OTHER', title: 'Demo / dùng thử', color: '#9a4261' },
] satisfies Array<{
  label: string;
  type: DailyWorkType;
  title: string;
  color: string;
}>;

const workTypeLabels: Record<DailyWorkType, string> = {
  WORK: 'Làm việc tại văn phòng',
  BUSINESS_TRIP: 'Công tác',
  LEAVE: 'Nghỉ phép',
  UNPAID_LEAVE: 'Nghỉ không phép',
  REPAIR: 'Sửa chữa',
  INSTALLATION: 'Lắp đặt',
  MAINTENANCE: 'Bảo trì',
  OTHER: 'Khác',
};

const statusMeta: Record<DailyWorkStatus, { label: string; className: string }> = {
  DRAFT: { label: 'Nháp', className: 'border-[#e5e5e5] bg-white text-[#666666]' },
  PENDING: { label: 'Chờ phê duyệt', className: 'border-[#efd8a8] bg-[#fffaeb] text-[#9b5a17]' },
  APPROVED: { label: 'Đã phê duyệt', className: 'border-[#b9e8ca] bg-[#eefaf3] text-[#177245]' },
  REJECTED: { label: 'Từ chối', className: 'border-[#fecdd3] bg-[#fff1f3] text-[#b5121b]' },
  CANCELLED: { label: 'Đã hủy', className: 'border-[#e5e5e5] bg-[#fafafa] text-[#666666]' },
};

export function DailyWorkCalendarPage({ currentRole, user }: DailyWorkCalendarPageProps) {
  const queryClient = useQueryClient();
  const [viewDate, setViewDate] = useState(() => startOfMonth(new Date()));
  const [todayJumpKey, setTodayJumpKey] = useState(0);
  const [agendaView, setAgendaView] = useState<'month' | 'timeline' | 'board'>('month');
  const [selectedEngineerId, setSelectedEngineerId] = useState(currentRole === 'admin' ? '' : user.id);
  const [selectedDayDate, setSelectedDayDate] = useState(() => toDateInput(new Date()));
  const dayPanel = useRef<HTMLElement>(null);
  const [editingNote, setEditingNote] = useState<DailyWorkNote | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [form, setForm] = useState<NoteForm>(() => emptyForm(toDateInput(new Date())));
  const [formError, setFormError] = useState('');
  const [success, setSuccess] = useState('');
  const isAdmin = currentRole === 'admin';
  const canEditExisting = !isAdmin;
  const canCreate = !isAdmin || Boolean(selectedEngineerId);

  const engineersQuery = useQuery({
    enabled: isAdmin,
    queryKey: queryKeys.dailyWork.engineers,
    queryFn: ({ signal }) => apiFetchAllPages<ApiUser>('/users?status=ACTIVE', 100, signal),
  });

  const engineers = engineersQuery.data ?? [];

  useEffect(() => {
    if (!isAdmin) return;
    setSelectedEngineerId((current) => current || engineers[0]?.id || '');
  }, [engineers, isAdmin]);

  const yearNotesParams = useMemo(() => {
    const year = viewDate.getFullYear();
    const params = new URLSearchParams({ from: `${year}-01-01`, to: `${year}-12-31` });
    if (isAdmin && selectedEngineerId) params.set('userId', selectedEngineerId);
    return params.toString();
  }, [isAdmin, selectedEngineerId, viewDate]);

  const yearNotesQuery = useQuery({
    enabled: !isAdmin || Boolean(selectedEngineerId),
    queryKey: queryKeys.dailyWork.notes(yearNotesParams),
    queryFn: ({ signal }) => apiFetch<DailyWorkNote[]>(`/daily-work-notes?${yearNotesParams}`, { signal }),
  });

  const yearNotes = yearNotesQuery.data ?? [];
  const notes = useMemo(() => {
    const month = toDateInput(startOfMonth(viewDate)).slice(0, 7);
    return yearNotes
      .filter((note) => toDateInput(note.workDate).startsWith(month))
      .sort(
        (a, b) =>
          toDateInput(a.workDate).localeCompare(toDateInput(b.workDate)) ||
          (a.startTime || '').localeCompare(b.startTime || ''),
      );
  }, [viewDate, yearNotes]);

  const saveNoteMutation = useMutation({
    mutationFn: async ({ noteId, payload }: { noteId?: string; payload: DailyWorkPayload }) => {
      return noteId
        ? apiFetch(`/daily-work-notes/${noteId}`, {
            method: 'PATCH',
            body: JSON.stringify(payload),
          })
        : apiFetch('/daily-work-notes', {
            method: 'POST',
            body: JSON.stringify(payload),
          });
    },
    onSuccess: async (_result, variables) => {
      setSuccess(
        variables.noteId ? 'Đã cập nhật lịch.' : isAdmin ? 'Đã thêm việc cho kỹ sư.' : 'Đã đăng ký lịch.',
      );
      setEditingNote(null);
      setIsFormOpen(false);
      setForm(emptyForm(variables.payload.workDate));
      setSelectedDayDate(variables.payload.workDate);
      setViewDate(startOfMonth(dateFromInput(variables.payload.workDate)));
      await invalidateDailyWorkData(queryClient);
    },
  });

  const deleteNoteMutation = useMutation({
    mutationFn: (noteId: string) => apiFetch(`/daily-work-notes/${noteId}`, { method: 'DELETE' }),
    onSuccess: async () => {
      setSuccess('Đã xóa lịch.');
      setIsFormOpen(false);
      setEditingNote(null);
      await invalidateDailyWorkData(queryClient);
    },
  });

  const reviewNoteMutation = useMutation({
    mutationFn: ({
      note,
      status,
    }: {
      note: DailyWorkNote;
      status: Extract<DailyWorkStatus, 'APPROVED' | 'REJECTED'>;
    }) =>
      apiFetch(`/daily-work-notes/${note.id}/review`, {
        method: 'POST',
        body: JSON.stringify({ status }),
      }).then(() => status),
    onSuccess: async (status) => {
      setSuccess(status === 'APPROVED' ? 'Đã phê duyệt lịch công việc.' : 'Đã từ chối lịch công việc.');
      await invalidateDailyWorkData(queryClient);
    },
  });

  const calendarDays = useMemo(() => buildCalendarDays(viewDate), [viewDate]);
  const notesByDate = useMemo(() => {
    return notes.reduce<Record<string, DailyWorkNote[]>>((map, note) => {
      const key = toDateInput(note.workDate);
      map[key] = [...(map[key] || []), note];
      return map;
    }, {});
  }, [notes]);

  const bulkOfficeMutation = useMutation({
    mutationFn: async () => {
      const monthWorkDays = calendarDays
        .filter((day) => day.inMonth && day.date.getDay() !== 0)
        .map((day) => toDateInput(day.date))
        .filter((dateKey) => !(notesByDate[dateKey] || []).some(isActiveSchedule));

      const results = await Promise.allSettled(
        monthWorkDays.map((workDate) =>
          apiFetch('/daily-work-notes', {
            method: 'POST',
            body: JSON.stringify({
              color: '#991b2b',
              endTime: null,
              note: null,
              startTime: null,
              title: 'Làm việc tại văn phòng',
              type: 'WORK',
              userId: isAdmin ? selectedEngineerId : undefined,
              workDate,
            }),
          }),
        ),
      );

      const failed = results.filter((result) => result.status === 'rejected').length;
      if (failed) {
        await invalidateDailyWorkData(queryClient);
        throw new Error(`Đã tạo ${results.length - failed} ngày. Không tạo được ${failed} ngày.`);
      }
      return monthWorkDays.length;
    },
    onSuccess: async (createdCount) => {
      setSuccess(createdCount ? `Đã tạo ${createdCount} ngày làm việc văn phòng.` : 'Tháng này đã có lịch.');
      await invalidateDailyWorkData(queryClient);
    },
  });

  const saving =
    saveNoteMutation.isPending ||
    deleteNoteMutation.isPending ||
    reviewNoteMutation.isPending ||
    bulkOfficeMutation.isPending;
  const mutationError =
    saveNoteMutation.error ?? deleteNoteMutation.error ?? reviewNoteMutation.error ?? bulkOfficeMutation.error;
  const error =
    formError ||
    (engineersQuery.error instanceof Error ? engineersQuery.error.message : '') ||
    (yearNotesQuery.error instanceof Error ? yearNotesQuery.error.message : '') ||
    (mutationError instanceof Error ? mutationError.message : '');

  function resetFeedback() {
    setSuccess('');
    setFormError('');
    saveNoteMutation.reset();
    deleteNoteMutation.reset();
    reviewNoteMutation.reset();
    bulkOfficeMutation.reset();
  }

  function selectMonth(date: Date) {
    resetFeedback();
    setViewDate(startOfMonth(date));
    setSelectedDayDate(toDateInput(date));
    setTodayJumpKey((key) => key + 1);
  }

  function openCreate(date: Date, preset = scheduleTypeOptions[0]) {
    if (!canCreate || saving) return;
    resetFeedback();
    const dateKey = toDateInput(date);
    setEditingNote(null);
    setIsFormOpen(true);
    setForm({ ...emptyForm(dateKey), type: preset.type, title: preset.title, color: preset.color });
    setSelectedDayDate(dateKey);
  }

  function applySchedulePreset(preset: (typeof scheduleTypeOptions)[number]) {
    const dayNotes = yearNotes.filter((item) => toDateInput(item.workDate) === form.workDate);
    if (!isLeaveType(preset.type) && hasActiveLeave(dayNotes, editingNote?.id)) {
      setFormError('Ngày đã đăng ký nghỉ, không thêm lịch khác.');
      return;
    }
    setFormError('');
    setForm((current) => ({
      ...current,
      title: shouldReplacePresetTitle(current.title) ? preset.title : current.title,
      color: preset.color,
      type: preset.type,
    }));
  }

  function openEdit(note: DailyWorkNote) {
    if (!canEditExisting) {
      setSelectedDayDate(toDateInput(note.workDate));
      return;
    }
    resetFeedback();
    setEditingNote(note);
    setIsFormOpen(true);
    setForm({
      title: note.title,
      note: note.note || '',
      workDate: toDateInput(note.workDate),
      startTime: note.startTime || '',
      endTime: note.endTime || '',
      color: note.color || scheduleTypeOptions[0].color,
      type: note.type || 'WORK',
    });
    setSelectedDayDate(toDateInput(note.workDate));
    setFormError('');
    setSuccess('');
  }

  function openDay(date: Date) {
    if (saving) return;
    const dateKey = toDateInput(date);
    setSelectedDayDate(dateKey);
    setIsFormOpen(false);
    setEditingNote(null);
    resetFeedback();
    if (window.matchMedia?.('(max-width: 959px)').matches) {
      requestAnimationFrame(() => {
        const panel = dayPanel.current;
        if (!panel) return;
        if (agendaView !== 'month') panel.scrollIntoView({ block: 'start' });
        else {
          const bounds = panel.getBoundingClientRect();
          const overflow = bounds.top + Math.min(bounds.height, 200) + 80 - window.innerHeight;
          if (overflow > 0) window.scrollBy(0, overflow);
        }
      });
    }
  }

  async function createOfficeMonth() {
    if (
      !window.confirm(
        `Tạo lịch văn phòng cho ${selectedEngineer?.fullName || selectedEngineer?.email} vào các ngày trống trong ${monthLabel(viewDate)}, trừ Chủ nhật?`,
      )
    )
      return;
    setFormError('');
    setSuccess('');

    try {
      await bulkOfficeMutation.mutateAsync();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Không tạo được lịch văn phòng tháng.');
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !canCreate) return;
    if (!form.workDate) {
      setFormError('Chọn ngày làm việc.');
      return;
    }
    if (form.startTime && form.endTime && form.startTime >= form.endTime) {
      setFormError('Giờ kết thúc phải sau giờ bắt đầu.');
      return;
    }
    setFormError('');
    setSuccess('');

    try {
      const dayNotes = yearNotes.filter((item) => toDateInput(item.workDate) === form.workDate);
      const hasLeaveConflict = isLeaveType(form.type)
        ? hasActiveWork(dayNotes, editingNote?.id)
        : hasActiveLeave(dayNotes, editingNote?.id);

      if (hasLeaveConflict) {
        setFormError(
          isLeaveType(form.type)
            ? 'Ngày này đã có lịch. Hãy chọn ngày khác để đăng ký nghỉ.'
            : 'Ngày này đã đăng ký nghỉ. Hãy chọn ngày khác.',
        );
        return;
      }

      const payload: DailyWorkPayload = {
        title: form.title.trim() || workTypeLabels[form.type],
        note: form.note.trim() || null,
        workDate: form.workDate,
        startTime: form.startTime || null,
        endTime: form.endTime || null,
        color: form.color,
        type: form.type,
        userId: isAdmin ? selectedEngineerId : undefined,
      };

      await saveNoteMutation.mutateAsync({ noteId: editingNote?.id, payload });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Không lưu được lịch.');
    }
  }

  async function removeNote(noteToDelete = editingNote) {
    if (
      !noteToDelete ||
      !window.confirm(
        `Xóa lịch “${noteToDelete.title}” ngày ${formatDateTitle(toDateInput(noteToDelete.workDate))}?`,
      )
    )
      return;
    setFormError('');

    try {
      await deleteNoteMutation.mutateAsync(noteToDelete.id);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Không xóa được lịch.');
    }
  }

  async function reviewNote(note: DailyWorkNote, status: Extract<DailyWorkStatus, 'APPROVED' | 'REJECTED'>) {
    setFormError('');
    setSuccess('');

    try {
      await reviewNoteMutation.mutateAsync({ note, status });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Không cập nhật được trạng thái lịch.');
    }
  }

  const selectedEngineer = engineers.find((engineer) => engineer.id === selectedEngineerId);
  const leaveSummary = useMemo(() => buildLeaveSummary(viewDate, notes, yearNotes), [notes, viewDate, yearNotes]);

  const ready = canCreate && Boolean(yearNotesQuery.data);
  const dayNotes = notesByDate[selectedDayDate] ?? [];
  const selectedDay = dateFromInput(selectedDayDate);
  const pending = notes.filter((note) => note.status === 'PENDING');
  const showPending = () => {
    const next = pending.find((note) => toDateInput(note.workDate) > selectedDayDate) ?? pending[0];
    openDay(dateFromInput(toDateInput(next.workDate)));
    dayPanel.current?.scrollIntoView({ block: 'nearest' });
  };

  return (
    <PageFrame className="work-calendar !pt-0 !gap-3">
      <header className="work-calendar-heading">
        <h1>{isAdmin ? 'Lịch làm việc' : 'Lịch làm việc của tôi'}</h1>
        {isAdmin && (
          <NativeSelect
            aria-label="Chọn nhân sự"
            disabled={saving || !engineers.length}
            value={selectedEngineerId}
            onChange={(event) => {
              resetFeedback();
              setSelectedEngineerId(event.target.value);
            }}
          >
            {!engineers.length && (
              <option value="">{engineersQuery.isLoading ? 'Đang tải nhân sự…' : 'Chưa có nhân sự'}</option>
            )}
            {engineers.map((engineer) => (
              <option key={engineer.id} value={engineer.id}>
                {engineer.fullName || engineer.email}
              </option>
            ))}
          </NativeSelect>
        )}
        <Button type="button" disabled={!ready || saving} onClick={() => openCreate(selectedDay)}>
          <Plus /> {isAdmin ? 'Thêm lịch' : 'Đăng ký lịch'}
        </Button>
      </header>

      {error && !isFormOpen && (
        <div className="flex flex-wrap items-center gap-2">
          <Notice message={error} />
          {(engineersQuery.isError || yearNotesQuery.isError) && (
            <Button
              variant="outline"
              onClick={() => void (engineersQuery.isError ? engineersQuery.refetch() : yearNotesQuery.refetch())}
            >
              Thử lại
            </Button>
          )}
        </div>
      )}
      {success && (
        <div className="success-notice" role="status">
          {success}
        </div>
      )}

      <div className="work-calendar-layout">
        <Card className="min-w-0 overflow-hidden shadow-none">
          <div className="work-calendar-tools">
            <div className="work-month-controls">
              <Button
                variant="ghost"
                aria-label="Tháng trước"
                disabled={saving}
                onClick={() => selectMonth(addMonths(viewDate, -1))}
              >
                <ChevronLeft />
              </Button>
              <h2 aria-live="polite">{monthLabel(viewDate)}</h2>
              <Button
                variant="ghost"
                aria-label="Tháng sau"
                disabled={saving}
                onClick={() => selectMonth(addMonths(viewDate, 1))}
              >
                <ChevronRight />
              </Button>
              <Button variant="outline" disabled={saving} onClick={() => selectMonth(new Date())}>
                Hôm nay
              </Button>
            </div>
            <div className="work-views" role="group" aria-label="Kiểu hiển thị lịch">
              {(['month', 'board', 'timeline'] as const).map((mode) => (
                <button
                  type="button"
                  aria-pressed={agendaView === mode}
                  key={mode}
                  disabled={saving}
                  onClick={() => setAgendaView(mode)}
                >
                  {{ month: 'Tháng', board: 'Trạng thái', timeline: 'Theo ngày' }[mode]}
                </button>
              ))}
            </div>
          </div>
          {agendaView === 'month' ? (
            <MonthGrid
              days={calendarDays}
              notesByDate={notesByDate}
              selected={selectedDayDate}
              onSelect={openDay}
              disabled={saving}
            />
          ) : (
            <MonthAgendaBoard
              calendarDays={calendarDays}
              jumpToTodayKey={todayJumpKey}
              notesByDate={notesByDate}
              onSelectDay={openDay}
              selectedDate={selectedDayDate}
              view={agendaView}
            />
          )}
          <div className="work-calendar-summary">
            <span>
              Công dự kiến <b>{ready ? formatWorkCount(leaveSummary.actualWork) : '—'}</b>
            </span>
            <span>
              Phép tháng <b>{ready ? formatWorkCount(leaveSummary.monthlyLeaveUsed) + '/1' : '—'}</b>
            </span>
            <span>
              Phép năm <b>{ready ? formatWorkCount(leaveSummary.yearlyLeaveUsed) + '/12' : '—'}</b>
            </span>
          </div>
        </Card>

        <aside ref={dayPanel} className="work-day-panel" aria-label="Lịch trong ngày">
          <div className="flex items-center justify-between gap-2">
            <div aria-live="polite">
              <h2>
                {selectedDay.toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit' })}
              </h2>
              {ready && (
                <p className="text-sm text-muted-foreground">
                  {dayNotes.length ? dayNotes.length + ' lịch' : 'Chưa có lịch'}
                </p>
              )}
            </div>
            <Button
              aria-label="Thêm lịch trong ngày"
              variant="outline"
              disabled={!ready || saving}
              onClick={() => openCreate(selectedDay)}
            >
              <Plus /> Thêm
            </Button>
          </div>
          {(engineersQuery.isLoading || yearNotesQuery.isLoading) && <div role="status">Đang tải lịch…</div>}
          {ready &&
            dayNotes.map((note) => {
              const status = statusMeta[note.status || 'APPROVED'];
              return (
                <article key={note.id} className="work-day-entry">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong className="text-sm">
                      {[note.startTime, note.endTime].filter(Boolean).join(' – ') || 'Cả ngày'}
                    </strong>
                    <span
                      className={`whitespace-nowrap rounded-md border px-2 py-1 text-xs font-semibold ${status.className}`}
                    >
                      {status.label}
                    </span>
                  </div>
                  <h3>{note.title}</h3>
                  {note.title !== getWorkTypeLabel(note) && <p>{getWorkTypeLabel(note)}</p>}
                  {note.note && <p className="whitespace-pre-wrap">{note.note}</p>}
                  {note.rejectReason && <p className="text-destructive">{note.rejectReason}</p>}
                  {canEditExisting && (
                    <div className="flex gap-2">
                      <Button variant="outline" disabled={saving} onClick={() => openEdit(note)}>
                        Sửa
                      </Button>
                      <Button
                        variant="ghost"
                        className="text-destructive"
                        disabled={saving}
                        onClick={() => void removeNote(note)}
                      >
                        Xóa
                      </Button>
                    </div>
                  )}
                  {isAdmin && note.status === 'PENDING' && (
                    <div className="flex gap-2">
                      <Button disabled={saving} onClick={() => void reviewNote(note, 'APPROVED')}>
                        Duyệt
                      </Button>
                      <Button
                        variant="outline"
                        disabled={saving}
                        onClick={() => void reviewNote(note, 'REJECTED')}
                      >
                        Từ chối
                      </Button>
                    </div>
                  )}
                </article>
              );
            })}
          {ready && !dayNotes.some(isActiveSchedule) && (
            <div className="work-quick">
              {scheduleTypeOptions.slice(0, 3).map((preset) => (
                <button key={preset.type} disabled={saving} onClick={() => openCreate(selectedDay, preset)}>
                  <Plus size={15} /> {preset.label}
                </button>
              ))}
            </div>
          )}
          {pending.length > 0 && (
            <button className="work-pending" onClick={showPending} disabled={saving}>
              {pending.length} lịch chờ duyệt trong tháng <ChevronRight size={16} />
            </button>
          )}
          {isAdmin && (
            <Button
              variant="outline"
              disabled={!ready || saving || yearNotesQuery.isFetching}
              onClick={() => void createOfficeMonth()}
            >
              Tạo lịch văn phòng cả tháng
            </Button>
          )}
        </aside>
      </div>

      {isFormOpen && (
        <ScheduleDialog
          owner={isAdmin ? selectedEngineer?.fullName || selectedEngineer?.email : undefined}
          editing={Boolean(editingNote)}
          error={formError}
          form={form}
          saving={saving}
          onChange={(change) => {
            setFormError('');
            setForm(change);
          }}
          onPreset={applySchedulePreset}
          onSubmit={handleSubmit}
          onClose={() => {
            setIsFormOpen(false);
            setEditingNote(null);
            resetFeedback();
          }}
        />
      )}
    </PageFrame>
  );
}

function MonthGrid({
  days,
  notesByDate,
  selected,
  onSelect,
  disabled,
}: {
  days: ReturnType<typeof buildCalendarDays>;
  notesByDate: Record<string, DailyWorkNote[]>;
  selected: string;
  onSelect: (date: Date) => void;
  disabled: boolean;
}) {
  const today = toDateInput(new Date());
  return (
    <div className="work-month" role="group" aria-label="Lịch tháng">
      {['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((label) => (
        <span key={label}>{label}</span>
      ))}
      {days.map(({ date, inMonth }) => {
        const key = toDateInput(date);
        if (!inMonth) return <div key={key} aria-hidden="true" />;
        const entries = notesByDate[key] ?? [];
        return (
          <button
            type="button"
            key={key}
            disabled={disabled}
            aria-label={`${formatDateTitle(key)}, ${entries.length} lịch`}
            aria-current={today === key ? 'date' : undefined}
            aria-pressed={key === selected}
            tabIndex={key === selected ? 0 : -1}
            onClick={() => onSelect(date)}
            onKeyDown={(event) => {
              const steps: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
              const step = steps[event.key];
              if (!step) return;
              event.preventDefault();
              const target =
                event.currentTarget.parentElement?.querySelectorAll('button')[date.getDate() - 1 + step];
              target?.focus();
            }}
          >
            <span className="work-number">{date.getDate()}</span>
            <span className="work-events">
              {entries.slice(0, 2).map((entry) => (
                <span
                  key={entry.id}
                  className="work-event"
                  data-status={entry.status}
                  title={entry.title + ' · ' + statusMeta[entry.status || 'APPROVED'].label}
                >
                  <i style={{ background: entry.color || scheduleTypeOptions[0].color }} />
                  <span>
                    {entry.startTime && entry.startTime + ' '}
                    {entry.title === scheduleTypeOptions[0].title ? scheduleTypeOptions[0].label : entry.title}
                  </span>
                </span>
              ))}
              {entries.length > 2 && <small>+{entries.length - 2}</small>}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function emptyForm(workDate: string): NoteForm {
  return {
    title: 'Làm việc tại văn phòng',
    note: '',
    workDate,
    startTime: '',
    endTime: '',
    color: '#991b2b',
    type: 'WORK',
  };
}

function shouldReplacePresetTitle(title: string) {
  const normalized = title.trim();
  if (!normalized) return true;
  return (
    scheduleTypeOptions.some((option) => option.title === normalized) ||
    Object.values(workTypeLabels).includes(normalized)
  );
}

function getWorkTypeLabel(note: DailyWorkNote) {
  if (note.type === 'OTHER' && note.title.trim().toLocaleLowerCase('vi') === 'demo / dùng thử')
    return 'Demo / dùng thử';
  return workTypeLabels[note.type || 'WORK'];
}

function MonthAgendaBoard({
  calendarDays,
  jumpToTodayKey,
  notesByDate,
  onSelectDay,
  selectedDate,
  view,
}: {
  calendarDays: Array<{ date: Date; inMonth: boolean }>;
  jumpToTodayKey: number;
  notesByDate: Record<string, DailyWorkNote[]>;
  onSelectDay: (date: Date) => void;
  selectedDate: string;
  view: 'timeline' | 'board';
}) {
  const todayKey = toDateInput(new Date());
  const todayRef = useRef<HTMLElement>(null);
  const monthDays = calendarDays.filter(({ inMonth }) => inMonth);
  const allNotes = monthDays.flatMap(({ date }) => notesByDate[toDateInput(date)] || []);
  const lanes = [
    {
      id: 'pending',
      title: 'Chờ duyệt',
      notes: allNotes.filter((note) => note.status === 'PENDING' || note.status === 'DRAFT'),
    },
    {
      id: 'upcoming',
      title: 'Sắp tới',
      notes: allNotes.filter(
        (note) => (note.status || 'APPROVED') === 'APPROVED' && toDateInput(note.workDate) > todayKey,
      ),
    },
    {
      id: 'today',
      title: 'Hôm nay',
      notes: allNotes.filter(
        (note) => (note.status || 'APPROVED') === 'APPROVED' && toDateInput(note.workDate) === todayKey,
      ),
    },
    {
      id: 'history',
      title: 'Đã qua / cần xem lại',
      notes: allNotes.filter(
        (note) =>
          ((note.status || 'APPROVED') === 'APPROVED' && toDateInput(note.workDate) < todayKey) ||
          note.status === 'REJECTED' ||
          note.status === 'CANCELLED',
      ),
    },
  ];

  useEffect(() => {
    todayRef.current?.scrollIntoView({
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      block: 'nearest',
      inline: 'center',
    });
  }, [calendarDays, jumpToTodayKey, view]);

  if (view === 'board')
    return (
      <div aria-label="Bảng trạng thái lịch" className="calendar-kanban" role="region" tabIndex={0}>
        {lanes.map((lane) => (
          <section className={`calendar-kanban-lane lane-${lane.id}`} key={lane.id}>
            <header>
              <span>
                <strong>{lane.title}</strong>
              </span>
              <em>{lane.notes.length}</em>
            </header>
            <div className="calendar-kanban-cards">
              {lane.notes.length ? (
                lane.notes.map((note) => {
                  const noteDate = toDateInput(note.workDate);
                  const owner = note.user?.fullName || note.user?.email || 'Kỹ sư';
                  return (
                    <button
                      className="calendar-kanban-card"
                      key={note.id}
                      onClick={() => onSelectDay(new Date(`${noteDate}T00:00:00`))}
                      type="button"
                    >
                      <span className="calendar-kanban-card-date">
                        {formatDateTitle(noteDate)} · {getWorkTypeLabel(note)}
                      </span>
                      <strong>{note.title}</strong>
                      {note.note ? <span className="calendar-kanban-card-note">{note.note}</span> : null}
                      <span className="calendar-kanban-card-footer">
                        <EngineerAvatar
                          className="size-7 text-[9px]"
                          name={owner}
                          photoUrl={note.user?.engineerProfile?.photoUrl}
                        />
                        <span>{owner}</span>
                        <i>{[note.startTime, note.endTime].filter(Boolean).join(' – ') || 'Cả ngày'}</i>
                      </span>
                    </button>
                  );
                })
              ) : (
                <p className="calendar-kanban-empty">Chưa có lịch công việc</p>
              )}
            </div>
          </section>
        ))}
      </div>
    );

  return (
    <div
      aria-label="Danh sách công việc trong tháng, vuốt ngang giữa các ngày"
      className="calendar-todo-strip"
      role="region"
      tabIndex={0}
    >
      {monthDays.map(({ date }) => {
        const dateKey = toDateInput(date);
        const dayNotes = (notesByDate[dateKey] || []).filter(isActiveSchedule);
        const isToday = dateKey === todayKey;
        return (
          <article
            aria-current={isToday ? 'date' : undefined}
            className={`calendar-todo-day ${isToday ? 'is-today' : ''} ${selectedDate === dateKey ? 'is-selected' : ''}`}
            key={dateKey}
            ref={isToday ? todayRef : undefined}
          >
            <button
              aria-pressed={selectedDate === dateKey}
              className="calendar-todo-day-head"
              onClick={() => onSelectDay(date)}
              type="button"
            >
              <span className="calendar-todo-date">
                <strong>{date.getDate()}</strong>
                <span>{date.toLocaleDateString('vi-VN', { weekday: 'short' })}</span>
              </span>
              <span className="calendar-todo-day-title">
                <strong>{isToday ? 'Hôm nay' : date.toLocaleDateString('vi-VN', { weekday: 'long' })}</strong>
                <span>
                  {date.toLocaleDateString('vi-VN', { day: 'numeric', month: 'long' })} · {dayNotes.length} việc
                </span>
              </span>
              {isToday ? <span className="calendar-today-pill">HÔM NAY</span> : null}
            </button>
            <div className="calendar-todo-day-list">
              {dayNotes.length ? (
                dayNotes.map((note) => {
                  const engineerName = note.user?.fullName || note.user?.email || 'Kỹ sư';
                  const noteStatus = note.status || 'APPROVED';
                  return (
                    <article className="calendar-todo-task" key={note.id}>
                      <span
                        aria-hidden="true"
                        className="calendar-todo-task-dot"
                        style={{ backgroundColor: note.color || scheduleTypeOptions[0].color }}
                      />
                      <div className="calendar-todo-task-content">
                        <div className="calendar-todo-task-title">
                          <strong title={note.title}>{note.title}</strong>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${statusMeta[noteStatus].className}`}
                          >
                            {statusMeta[noteStatus].label}
                          </span>
                        </div>
                        <span className="calendar-todo-task-meta">
                          {getWorkTypeLabel(note)} ·{' '}
                          {[note.startTime, note.endTime].filter(Boolean).join(' – ') || 'Cả ngày'}
                        </span>
                        {note.note ? <span className="calendar-todo-task-note">{note.note}</span> : null}
                        <span className="calendar-todo-task-engineer">
                          <EngineerAvatar
                            className="size-6 text-[8px]"
                            name={engineerName}
                            photoUrl={note.user?.engineerProfile?.photoUrl}
                          />
                          <span>{engineerName}</span>
                        </span>
                      </div>
                    </article>
                  );
                })
              ) : (
                <button type="button" className="calendar-todo-empty" onClick={() => onSelectDay(date)}>
                  Chọn ngày này
                </button>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}

const timePresets = [
  { label: 'Cả ngày', startTime: '', endTime: '' },
  { label: 'Buổi sáng', startTime: '08:00', endTime: '12:00' },
  { label: 'Buổi chiều', startTime: '13:00', endTime: '17:00' },
];

function ScheduleDialog({
  editing,
  owner,
  form,
  saving,
  error,
  onSubmit,
  onClose,
  onChange,
  onPreset,
}: {
  editing: boolean;
  owner?: string;
  form: NoteForm;
  saving: boolean;
  error: string;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onClose: () => void;
  onChange: Dispatch<SetStateAction<NoteForm>>;
  onPreset: (option: (typeof scheduleTypeOptions)[number]) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  const update = (patch: Partial<NoteForm>) => onChange((current) => ({ ...current, ...patch }));
  const needsReview = !owner && (isLeaveType(form.type) || form.type === 'BUSINESS_TRIP');
  return createPortal(
    <dialog
      ref={dialog}
      aria-labelledby="schedule-heading"
      className="schedule-dialog"
      onCancel={(event) => {
        event.preventDefault();
        if (!saving) onClose();
      }}
    >
      <form onSubmit={onSubmit}>
        <header>
          <div>
            <h2 id="schedule-heading">{editing ? 'Sửa lịch' : owner ? 'Thêm lịch' : 'Đăng ký lịch'}</h2>
            {owner && <p className="text-sm text-muted-foreground">{owner}</p>}
          </div>
          <Button variant="ghost" type="button" aria-label="Đóng" disabled={saving} onClick={onClose}>
            <X />
          </Button>
        </header>
        <div className="schedule-fields">
          <DateInput
            label="Ngày làm việc"
            value={form.workDate}
            disabled={saving}
            onChange={(workDate) => update({ workDate })}
          />
          <fieldset disabled={saving}>
            <legend>Loại lịch</legend>
            <div className="schedule-kinds">
              {scheduleTypeOptions.map((option) => (
                <button
                  key={option.type}
                  type="button"
                  aria-pressed={form.type === option.type}
                  onClick={() => onPreset(option)}
                >
                  <i style={{ background: option.color }} />
                  {option.label}
                </button>
              ))}
            </div>
          </fieldset>
          <label>
            Nội dung
            <Input
              disabled={saving}
              value={form.title}
              placeholder={workTypeLabels[form.type]}
              onChange={(event) => update({ title: event.target.value })}
            />
          </label>
          <fieldset disabled={saving}>
            <legend>Thời gian</legend>
            <div className="schedule-times">
              {timePresets.map(({ label, startTime, endTime }) => (
                <button
                  type="button"
                  key={label}
                  aria-pressed={form.startTime === startTime && form.endTime === endTime}
                  onClick={() => update({ startTime, endTime })}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <label>
                Bắt đầu
                <Input
                  type="time"
                  value={form.startTime}
                  onChange={(event) => update({ startTime: event.target.value })}
                />
              </label>
              <label>
                Kết thúc
                <Input
                  type="time"
                  value={form.endTime}
                  onChange={(event) => update({ endTime: event.target.value })}
                />
              </label>
            </div>
          </fieldset>
          <label>
            Ghi chú
            <Textarea
              disabled={saving}
              rows={2}
              value={form.note}
              onChange={(event) => update({ note: event.target.value })}
            />
          </label>
        </div>
        <footer>
          {error && <Notice message={error} />}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={saving} onClick={onClose}>
              Hủy
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? (
                <>
                  <Loader2 className="spin-icon" /> Đang lưu
                </>
              ) : editing ? (
                'Cập nhật'
              ) : needsReview ? (
                'Gửi duyệt'
              ) : (
                'Lưu lịch'
              )}
            </Button>
          </div>
        </footer>
      </form>
    </dialog>,
    document.body,
  );
}

function buildLeaveSummary(viewDate: Date, monthNotes: DailyWorkNote[], yearNotes: DailyWorkNote[]) {
  const standardWork = countStandardWork(startOfMonth(viewDate), endOfMonth(viewDate));
  const approvedMonthlyLeaveNotes = monthNotes.filter(isCountableLeave);
  const approvedYearlyLeaveNotes = yearNotes.filter(isCountableLeave);
  const approvedMonthlyUnpaidLeaveNotes = monthNotes.filter(isCountableUnpaidLeave);
  const monthlyLeaveUsed = sumLeaveDays(approvedMonthlyLeaveNotes);
  const yearlyLeaveUsed = sumLeaveDays(approvedYearlyLeaveNotes);
  const monthlyUnpaidLeaveUsed = sumLeaveDays(approvedMonthlyUnpaidLeaveNotes);
  const accruedLeave = Math.min(viewDate.getMonth() + 1, 12);
  const yearlyLeaveRemaining = Math.max(12 - yearlyLeaveUsed, 0);
  const monthlyLeaveRemaining = Math.max(1 - monthlyLeaveUsed, 0);
  const actualWork = Math.max(standardWork - monthlyLeaveUsed - monthlyUnpaidLeaveUsed, 0);

  return {
    accruedLeave,
    actualWork,
    monthlyLeaveRemaining,
    monthlyLeaveUsed,
    monthlyUnpaidLeaveUsed,
    standardWork,
    yearlyLeaveRemaining,
    yearlyLeaveUsed,
  };
}

function isCountableLeave(note: DailyWorkNote) {
  return note.type === 'LEAVE' && note.status !== 'REJECTED' && note.status !== 'CANCELLED';
}

function isCountableUnpaidLeave(note: DailyWorkNote) {
  return note.type === 'UNPAID_LEAVE' && note.status !== 'REJECTED' && note.status !== 'CANCELLED';
}

function sumLeaveDays(notes: DailyWorkNote[]) {
  return notes.reduce((total, note) => total + countLeaveValue(note), 0);
}

function countLeaveValue(note: DailyWorkNote) {
  const date = dateFromInput(toDateInput(note.workDate));
  const workValue = workDayValue(date);
  if (!note.startTime || !note.endTime || workValue === 0) return workValue;

  const timedValue = timeRangeWorkValue(date, note.startTime, note.endTime);
  return Math.min(workValue, timedValue || workValue);
}

function countStandardWork(from: Date, to: Date) {
  let total = 0;
  const cursor = new Date(from);
  while (cursor <= to) {
    total += workDayValue(cursor);
    cursor.setDate(cursor.getDate() + 1);
  }
  return total;
}

function workDayValue(date: Date) {
  const weekday = date.getDay();
  if (weekday === 0) return 0;
  return 1;
}

function timeRangeWorkValue(date: Date, startTime: string, endTime: string) {
  const start = parseTimeToMinutes(startTime);
  const end = parseTimeToMinutes(endTime);
  if (start === null || end === null || end <= start) return 0;

  const morning = overlapMinutes(start, end, 8 * 60, 12 * 60);
  const afternoon = overlapMinutes(start, end, 13 * 60, 17 * 60);
  return (morning + afternoon) / (8 * 60);
}

function parseTimeToMinutes(value: string) {
  const [hour, minute] = value.split(':').map(Number);
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) return null;
  return hour * 60 + minute;
}

function overlapMinutes(start: number, end: number, rangeStart: number, rangeEnd: number) {
  return Math.max(0, Math.min(end, rangeEnd) - Math.max(start, rangeStart));
}

function formatWorkCount(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function isLeaveType(type: DailyWorkType) {
  return type === 'LEAVE' || type === 'UNPAID_LEAVE';
}

function isActiveSchedule(note: DailyWorkNote) {
  return note.status !== 'REJECTED' && note.status !== 'CANCELLED';
}

function hasActiveLeave(notes: DailyWorkNote[], excludeId?: string) {
  return notes.some((note) => note.id !== excludeId && isActiveSchedule(note) && isLeaveType(note.type || 'WORK'));
}

function hasActiveWork(notes: DailyWorkNote[], excludeId?: string) {
  return notes.some((note) => note.id !== excludeId && isActiveSchedule(note));
}

function buildCalendarDays(date: Date) {
  const start = startOfMonth(date);
  const firstDay = (start.getDay() + 6) % 7;
  const gridStart = new Date(start);
  gridStart.setDate(start.getDate() - firstDay);

  return Array.from({ length: Math.ceil((firstDay + endOfMonth(date).getDate()) / 7) * 7 }, (_, index) => {
    const current = new Date(gridStart);
    current.setDate(gridStart.getDate() + index);
    return {
      date: current,
      inMonth: current.getMonth() === date.getMonth(),
    };
  });
}

function startOfMonth(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function endOfMonth(date: Date) {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0);
}

function addMonths(date: Date, count: number) {
  return new Date(date.getFullYear(), date.getMonth() + count, 1);
}

async function invalidateDailyWorkData(queryClient: QueryClient) {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ['daily-work', 'notes'] }),
    queryClient.invalidateQueries({ queryKey: ['weekly-reports', 'daily-rows'] }),
    queryClient.invalidateQueries({ queryKey: ['reports', 'business-trip-days'] }),
    queryClient.invalidateQueries({ queryKey: ['reports', 'engineer-workdays'] }),
  ]);
}

function toDateInput(value: Date | string) {
  const date = typeof value === 'string' ? new Date(value) : value;
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function dateFromInput(value: string) {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function monthLabel(date: Date) {
  return `Tháng ${date.getMonth() + 1}/${date.getFullYear()}`;
}

function formatDateTitle(value: string) {
  return dateFromInput(value).toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}
