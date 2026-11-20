import { CalendarCheck, ChevronLeft, ChevronRight, Download, Loader2, Plus, Save, Send, Sparkles, Trash2 } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ApiUser, Paginated, apiFetch, getApiBaseUrl, getToken } from '../../api';
import { RoleName } from '../../auth/roles';
import { Notice } from '../../components/Notice';
import { DateInput } from '../../components/DateInput';
import { PageFrame } from '../../components/PageFrame';
import { canAccessApplicationSupport } from '../../config/navigation';
import { queryKeys } from '../../lib/queryKeys';
import { exportReportXlsx } from '../../utils/xlsxExport';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';

type WeeklyReportsPageProps = {
  currentRole: RoleName;
  user: ApiUser;
};

type WeeklyReportStatus = 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'NEEDS_REVISION';

type WeeklyReportRow = {
  id?: string;
  workDate: string;
  customer: string;
  machine: string;
  content: string;
  result: string;
  pending: string;
  proposal: string;
  sortOrder?: number;
};

type WeeklyReport = {
  id: string;
  userId: string;
  weekStart: string;
  status: WeeklyReportStatus;
  note?: string | null;
  learnings?: string | null;
  accomplishments?: string | null;
  timeSummary?: string | null;
  blockers?: string | null;
  nextWeekPlan?: string | null;
  reviewNote?: string | null;
  submittedAt?: string | null;
  reviewedAt?: string | null;
  user?: { fullName?: string | null; email?: string | null } | null;
  reviewer?: { fullName?: string | null; email?: string | null } | null;
  rows: Array<WeeklyReportRow & { id: string }>;
};

type DailyWorkStatus = 'DRAFT' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
type DailyWorkType = 'WORK' | 'BUSINESS_TRIP' | 'LEAVE' | 'REPAIR' | 'INSTALLATION' | 'MAINTENANCE' | 'OTHER';

type DailyWorkRowsResponse = {
  counts: {
    total: number;
    byType: Partial<Record<DailyWorkType, number>>;
    byStatus: Partial<Record<DailyWorkStatus, number>>;
  };
  rows: Array<WeeklyReportRow & {
    sourceId: string;
    sourceType: 'DailyWorkNote';
  }>;
};

type TicketRowsResponse = {
  counts: {
    total: number;
    installations: number;
    repairs: number;
    maintenances: number;
    demos: number;
  };
  rows: Array<WeeklyReportRow & {
    sourceId: string;
    sourceType: 'MachineInstallation' | 'Repair' | 'Maintenance' | 'DemoLoan';
  }>;
};

type ApplicationSupportRowsResponse = {
  counts: {
    total: number;
    resolved: number;
    followUp: number;
    knowledgeCandidate: number;
  };
  rows: Array<WeeklyReportRow & {
    sourceId: string;
    sourceType: 'ApplicationSupportCase';
  }>;
};

const statusLabels: Record<WeeklyReportStatus, string> = {
  DRAFT: 'Nháp',
  SUBMITTED: 'Đã gửi',
  APPROVED: 'Đã phê duyệt',
  NEEDS_REVISION: 'Cần sửa',
};

const dailyWorkTypeLabels: Record<DailyWorkType, string> = {
  WORK: 'Công việc',
  BUSINESS_TRIP: 'Công tác',
  LEAVE: 'Nghỉ phép',
  REPAIR: 'Sửa chữa',
  INSTALLATION: 'Lắp đặt',
  MAINTENANCE: 'Bảo trì',
  OTHER: 'Khác',
};

export function WeeklyReportsPage({ currentRole, user }: WeeklyReportsPageProps) {
  const isAdmin = currentRole === 'admin';
  const canLoadApplicationSupport = currentRole !== 'engineer' || canAccessApplicationSupport(user, currentRole);
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialWeekStart = searchParams.get('weekStart') || toDateInput(startOfWeek(new Date()));
  const initialEngineerId = searchParams.get('engineerId') || searchParams.get('userId') || '';
  const [weekStart, setWeekStart] = useState(() => initialWeekStart);
  const [selectedEngineerId, setSelectedEngineerId] = useState(isAdmin ? initialEngineerId : user.id);
  const [report, setReport] = useState<WeeklyReport | null>(null);
  const [rows, setRows] = useState<WeeklyReportRow[]>(() => defaultRows(weekStart));
  const [note, setNote] = useState('');
  const [learnings, setLearnings] = useState('');
  const [accomplishments, setAccomplishments] = useState('');
  const [timeSummary, setTimeSummary] = useState('');
  const [blockers, setBlockers] = useState('');
  const [nextWeekPlan, setNextWeekPlan] = useState('');
  const [reviewNoteDraft, setReviewNoteDraft] = useState('');
  const [formError, setFormError] = useState('');
  const [success, setSuccess] = useState('');

  const engineersQuery = useQuery({
    enabled: isAdmin,
    queryKey: queryKeys.weeklyReports.engineers,
    queryFn: async () => {
      const result = await apiFetch<Paginated<ApiUser>>('/users?limit=100&roleName=engineer&status=ACTIVE');
      return result?.data ?? [];
    },
  });

  const engineers = engineersQuery.data ?? [];

  useEffect(() => {
    if (!isAdmin) return;
    setSelectedEngineerId((current) => current || engineers[0]?.id || '');
  }, [engineers, isAdmin]);

  const reportParams = useMemo(() => {
    const params = new URLSearchParams({ weekStart });
    if (isAdmin && selectedEngineerId) params.set('userId', selectedEngineerId);
    return params.toString();
  }, [isAdmin, selectedEngineerId, weekStart]);

  const reportQuery = useQuery({
    enabled: !isAdmin || Boolean(selectedEngineerId),
    queryKey: queryKeys.weeklyReports.report(reportParams),
    refetchOnWindowFocus: true,
    queryFn: async () => {
      const result = await apiFetch<WeeklyReport | null>(`/weekly-reports?${reportParams}`);
      return result ?? null;
    },
  });

  const dailyWorkRowsQuery = useQuery({
    enabled: !isAdmin || Boolean(selectedEngineerId),
    queryKey: queryKeys.weeklyReports.dailyRows(reportParams),
    refetchOnWindowFocus: true,
    queryFn: async () => {
      const result = await apiFetch<DailyWorkRowsResponse | null>(`/weekly-reports/daily-work-rows?${reportParams}`);
      return result ?? null;
    },
  });

  const ticketRowsQuery = useQuery({
    enabled: !isAdmin || Boolean(selectedEngineerId),
    queryKey: queryKeys.weeklyReports.ticketRows(reportParams),
    refetchOnWindowFocus: true,
    queryFn: async () => {
      const result = await apiFetch<TicketRowsResponse | null>(`/weekly-reports/ticket-rows?${reportParams}`);
      return result ?? null;
    },
  });

  const applicationSupportRowsQuery = useQuery({
    enabled: canLoadApplicationSupport && (!isAdmin || Boolean(selectedEngineerId)),
    queryKey: queryKeys.weeklyReports.applicationSupportRows(reportParams),
    refetchOnWindowFocus: true,
    queryFn: async () => {
      const result = await apiFetch<ApplicationSupportRowsResponse | null>(`/application-support/weekly-report-rows?${reportParams}`);
      return result ?? null;
    },
  });

  useEffect(() => {
    if (!reportQuery.isSuccess) return;
    const nextReport = reportQuery.data ?? null;
    setReport(nextReport);
    setNote(nextReport?.note ?? '');
    setLearnings(nextReport?.learnings ?? '');
    setAccomplishments(nextReport?.accomplishments ?? '');
    setTimeSummary(nextReport?.timeSummary ?? '');
    setBlockers(nextReport?.blockers ?? '');
    setNextWeekPlan(nextReport?.nextWeekPlan ?? '');
    setReviewNoteDraft(nextReport?.reviewNote ?? '');
    setRows(buildWeekRows(weekStart, nextReport?.rows ?? []));
  }, [reportQuery.data, reportQuery.isSuccess, weekStart]);

  const dailyWorkRows = dailyWorkRowsQuery.data ?? null;
  const ticketRows = ticketRowsQuery.data ?? null;
  const applicationSupportRows = applicationSupportRowsQuery.data ?? null;
  const loading = reportQuery.isLoading || reportQuery.isFetching || engineersQuery.isFetching;
  const loadingDailyWorkRows = dailyWorkRowsQuery.isLoading || dailyWorkRowsQuery.isFetching;
  const loadingTicketRows = ticketRowsQuery.isLoading || ticketRowsQuery.isFetching;
  const loadingApplicationSupportRows = applicationSupportRowsQuery.isLoading || applicationSupportRowsQuery.isFetching;

  useEffect(() => {
    if (isAdmin && !selectedEngineerId) return;
    const next = new URLSearchParams({ weekStart });
    if (isAdmin && selectedEngineerId) next.set('userId', selectedEngineerId);
    setSearchParams(next, { replace: true });
  }, [isAdmin, selectedEngineerId, setSearchParams, weekStart]);

  const reportStatus = report?.status ?? 'DRAFT';
  const hasWeeklySummary = Boolean(
    note.trim() || learnings.trim() || accomplishments.trim() || timeSummary.trim() || blockers.trim() || nextWeekPlan.trim(),
  );
  const canEdit = !isAdmin && (reportStatus === 'DRAFT' || reportStatus === 'NEEDS_REVISION');
  const canSubmit = canEdit && !loading && (hasWeeklySummary || rows.some(rowHasReportData));
  const canReview = isAdmin && report?.status === 'SUBMITTED';

  const saveReportMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        weekStart,
        userId: isAdmin ? selectedEngineerId : undefined,
        note: note.trim() || null,
        learnings: learnings.trim() || null,
        accomplishments: accomplishments.trim() || null,
        timeSummary: timeSummary.trim() || null,
        blockers: blockers.trim() || null,
        nextWeekPlan: nextWeekPlan.trim() || null,
        rows: rows.map((row, index) => ({ ...row, sortOrder: index })),
      };
      return report?.id
        ? apiFetch<WeeklyReport>(`/weekly-reports/${report.id}`, {
            method: 'PATCH',
            body: JSON.stringify(payload),
          })
        : apiFetch<WeeklyReport>('/weekly-reports', {
            method: 'POST',
            body: JSON.stringify(payload),
          });
    },
    onSuccess: async (saved) => {
      setReport(saved);
      setRows(buildWeekRows(weekStart, saved.rows));
      setNote(saved.note ?? '');
      setLearnings(saved.learnings ?? '');
      setAccomplishments(saved.accomplishments ?? '');
      setTimeSummary(saved.timeSummary ?? '');
      setBlockers(saved.blockers ?? '');
      setNextWeekPlan(saved.nextWeekPlan ?? '');
      setSuccess('Đã lưu nháp báo cáo tuần.');
      await queryClient.invalidateQueries({ queryKey: ['weekly-reports', 'report'] });
    },
  });

  const submitReportMutation = useMutation({
    mutationFn: (reportId: string) => apiFetch<WeeklyReport>(`/weekly-reports/${reportId}/submit`, { method: 'POST' }),
    onSuccess: async (submitted) => {
      setReport(submitted);
      setSuccess('Đã trình báo cáo tuần để quản trị viên phê duyệt.');
      await queryClient.invalidateQueries({ queryKey: ['weekly-reports', 'report'] });
    },
  });

  const reviewReportMutation = useMutation({
    mutationFn: ({ reportId, reviewNote, status }: { reportId: string; reviewNote: string; status: Extract<WeeklyReportStatus, 'APPROVED' | 'NEEDS_REVISION'> }) =>
      apiFetch<WeeklyReport>(`/weekly-reports/${reportId}/review`, {
        method: 'POST',
        body: JSON.stringify({ status, reviewNote: reviewNote || null }),
      }),
    onSuccess: async (reviewed) => {
      setReport(reviewed);
      setReviewNoteDraft(reviewed.reviewNote ?? '');
      setSuccess(reviewed.status === 'APPROVED' ? 'Đã phê duyệt báo cáo tuần.' : 'Đã yêu cầu bổ sung báo cáo.');
      await queryClient.invalidateQueries({ queryKey: ['weekly-reports', 'report'] });
    },
  });

  const saving = saveReportMutation.isPending || submitReportMutation.isPending || reviewReportMutation.isPending;
  const mutationError = saveReportMutation.error ?? submitReportMutation.error ?? reviewReportMutation.error;
  const error =
    formError ||
    (engineersQuery.error instanceof Error ? engineersQuery.error.message : '') ||
    (reportQuery.error instanceof Error ? reportQuery.error.message : '') ||
    (dailyWorkRowsQuery.error instanceof Error ? dailyWorkRowsQuery.error.message : '') ||
    (ticketRowsQuery.error instanceof Error ? ticketRowsQuery.error.message : '') ||
    (applicationSupportRowsQuery.error instanceof Error ? applicationSupportRowsQuery.error.message : '') ||
    (mutationError instanceof Error ? mutationError.message : '');

  function updateRow(index: number, patch: Partial<WeeklyReportRow>) {
    setRows((current) => current.map((row, rowIndex) => (rowIndex === index ? { ...row, ...patch } : row)));
  }

  function addRow() {
    setRows((current) => [...current, emptyRow(addDays(new Date(`${weekStart}T00:00:00`), current.length).toISOString())]);
  }

  function removeRow(index: number) {
    setRows((current) => (current.length <= 1 ? defaultRows(weekStart) : current.filter((_, rowIndex) => rowIndex !== index)));
  }

  function importDailyWorkRows() {
    if (!dailyWorkRows?.rows.length) return;
    mergeImportedRows(dailyWorkRows.rows);
    setSuccess('Đã thêm lịch vào báo cáo nháp.');
  }

  function importTicketRows() {
    if (!ticketRows?.rows.length) return;
    mergeImportedRows(ticketRows.rows);
    setSuccess('Đã thêm hoạt động kỹ thuật và demo vào báo cáo nháp.');
  }

  function importApplicationSupportRows() {
    if (!applicationSupportRows?.rows.length) return;
    mergeImportedRows(applicationSupportRows.rows);
    setSuccess('Đã thêm ca hỗ trợ xét nghiệm.');
  }

  function mergeImportedRows(imported: WeeklyReportRow[]) {
    setRows((current) => {
      const weekRows = buildWeekRows(weekStart, current);
      const existingKeys = new Set(weekRows.filter(rowHasReportData).map(rowKey));
      const importedRows = imported
        .map(normalizeRow)
        .filter((row) => !existingKeys.has(rowKey(row)));
      const importedDates = new Set(importedRows.map((row) => row.workDate));
      const rowsWithoutDuplicateEmptyDates = weekRows.filter((row) => rowHasReportData(row) || !importedDates.has(row.workDate));
      const nextRows = [...rowsWithoutDuplicateEmptyDates, ...importedRows].sort((a, b) => {
        const dateCompare = a.workDate.localeCompare(b.workDate);
        if (dateCompare !== 0) return dateCompare;
        return (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
      });
      return buildWeekRows(weekStart, nextRows);
    });
  }

  async function saveReport() {
    setFormError('');
    setSuccess('');

    try {
      await saveReportMutation.mutateAsync();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Không lưu được báo cáo tuần.');
    }
  }

  async function submitReport() {
    setFormError('');
    setSuccess('');

    try {
      const saved = await saveReportMutation.mutateAsync();
      await submitReportMutation.mutateAsync(saved.id);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Không gửi được báo cáo tuần.');
    }
  }

  async function reviewReport(status: Extract<WeeklyReportStatus, 'APPROVED' | 'NEEDS_REVISION'>) {
    if (!report?.id) return;
    const reviewNote = reviewNoteDraft.trim();

    if (status === 'NEEDS_REVISION' && !reviewNote) {
      setFormError('Vui lòng nhập nội dung cần sửa.');
      return;
    }

    setFormError('');
    setSuccess('');

    try {
      await reviewReportMutation.mutateAsync({ reportId: report.id, reviewNote, status });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Không cập nhật được báo cáo tuần.');
    }
  }

  function exportCsv() {
    exportReportXlsx({
      columns: ['Nhóm', 'Ngày', 'Khách hàng', 'Máy', 'Nội dung', 'Kết quả', 'Tồn đọng', 'Đề xuất'],
      filename: `bao-cao-tuan-${weekStart}.xlsx`,
      rows: [
        ['Tổng kết tuần', '', '', '', 'Tóm tắt', note, '', ''],
        ['Tổng kết tuần', '', '', '', 'Kết quả đã làm', accomplishments, '', ''],
        ['Tổng kết tuần', '', '', '', 'Tiến độ & thời gian', timeSummary, '', ''],
        ['Tổng kết tuần', '', '', '', 'Kiến thức đã học', learnings, '', ''],
        ['Tổng kết tuần', '', '', '', 'Khó khăn / hỗ trợ', blockers, '', ''],
        ['Tổng kết tuần', '', '', '', 'Kế hoạch tuần tới', nextWeekPlan, '', ''],
        ...rows
          .filter((row) => [row.customer, row.machine, row.content, row.result, row.pending, row.proposal].some((value) => value.trim()))
          .map((row) => ['Nhật ký', formatDate(row.workDate), row.customer, row.machine, row.content, row.result, row.pending, row.proposal]),
      ],
      sheetName: 'Bao cao tuan',
      subtitle: `${formatDate(weekStart)} - ${formatDate(weekEnd)}`,
      title: 'BÁO CÁO TUẦN',
    });
  }

  async function exportWord() {
    if (!report?.id) {
      setFormError('Hãy lưu bản nháp trước khi xuất Word.');
      return;
    }
    setFormError('');
    try {
      const response = await fetch(`${getApiBaseUrl()}/weekly-reports/${report.id}/docx`, {
        credentials: 'include',
        headers: getToken() ? { Authorization: `Bearer ${getToken()}` } : undefined,
      });
      if (!response.ok) throw new Error('Không xuất được file Word.');
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `bao-cao-tuan-${weekStart}.docx`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Không xuất được file Word.');
    }
  }

  const selectedEngineer = engineers.find((engineer) => engineer.id === selectedEngineerId);
  const weekEnd = useMemo(() => toDateInput(addDays(new Date(`${weekStart}T00:00:00`), 5)), [weekStart]);
  const currentWeekStart = useMemo(() => toDateInput(startOfWeek(new Date())), []);

  return (
    <PageFrame>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#991b2b]">{isAdmin ? 'Rà soát báo cáo' : 'Kỹ sư thiết bị y tế'}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-[-0.025em] text-[#252c30]">Báo cáo tuần</h1>
        </div>
      </header>

      {error ? <Notice message={error} /> : null}
      {success ? <div className="success-notice">{success}</div> : null}

      <Card className="grid min-w-0 gap-5 p-4 shadow-none sm:p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <span className="text-xs font-medium text-[#18181b]">Tuần báo cáo</span>
            <h2 className="mt-1 text-xl text-[#1f1f1f]">
              {formatDate(weekStart)} - {formatDate(weekEnd)}
            </h2>
            {!isAdmin ? <span className="mt-1 inline-flex w-fit items-center rounded-md bg-[#f8ecee] px-2 py-1 text-xs font-semibold text-[#991b2b]">{user.fullName || user.email}</span> : null}
          </div>
          <div className="flex min-w-0 flex-wrap gap-2.5">
            <Button variant="outline" onClick={() => setWeekStart(toDateInput(addDays(new Date(`${weekStart}T00:00:00`), -7)))} type="button">
              <ChevronLeft size={16} />
              Tuần trước
            </Button>
            <DateInput className="min-w-[160px]" onChange={(value) => setWeekStart(value ? toDateInput(startOfWeek(new Date(`${value}T00:00:00`))) : '')} value={weekStart} />
            <Button variant="outline" onClick={() => setWeekStart(currentWeekStart)} type="button">
              Tuần này
            </Button>
            <Button variant="outline" onClick={() => setWeekStart(toDateInput(addDays(new Date(`${weekStart}T00:00:00`), 7)))} type="button">
              Tuần sau
              <ChevronRight size={16} />
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-end justify-between gap-4 border-t border-[#eee9e5] pt-4">
          {isAdmin ? (
            <label className="grid min-w-[280px] gap-1.5 text-sm font-medium text-[#333333]">
              Kỹ sư
              <select
                className="h-10 rounded-md border border-input bg-background px-3 text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:ring-offset-1"
                onChange={(event) => setSelectedEngineerId(event.target.value)}
                value={selectedEngineerId}
              >
                {engineers.map((engineer) => (
                  <option key={engineer.id} value={engineer.id}>
                    {engineer.fullName || engineer.email}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <div className="ml-auto flex min-w-0 flex-wrap gap-2.5 max-[760px]:ml-0">
            <span className="inline-flex min-h-10 items-center rounded-lg border border-[#e5e5e5] bg-[#fafafa] px-3 text-sm font-medium text-[#333333]">
              {statusLabels[reportStatus]}
            </span>
            <Button variant="outline" onClick={exportWord} type="button">
              <Download size={16} />
              Xuất Word
            </Button>
            <Button variant="outline" onClick={exportCsv} type="button">
              <Download size={16} />
              Xuất Excel
            </Button>
            {!isAdmin ? (
              <>
                <Button variant="outline" disabled={saving || !canEdit} onClick={saveReport} type="button">
                  {saving ? <Loader2 className="spin-icon" size={16} /> : <Save size={16} />}
                  {saving ? 'Đang lưu' : 'Lưu bản nháp'}
                </Button>
                <Button disabled={saving || !canSubmit} onClick={submitReport} type="button">
                  <Send size={16} />
                  Trình phê duyệt
                </Button>
              </>
            ) : null}
            {canReview ? (
              <Button disabled={saving} onClick={() => reviewReport('APPROVED')} type="button">
                <Send size={16} />
                Duyệt báo cáo
              </Button>
            ) : null}
          </div>
        </div>
      </Card>

      {(report?.reviewNote || canReview) ? (
        <Card className="grid gap-5 p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <span className="text-xs font-semibold text-[#18181b]">Phản hồi báo cáo</span>
              <h2 className="mt-1 text-lg font-semibold text-[#1f1f1f]">
                {canReview ? 'Phê duyệt báo cáo tuần' : 'Ý kiến của quản trị viên'}
              </h2>
              {report?.reviewedAt ? (
                <p className="mt-1 text-sm text-[#666666]">
                  {report.reviewer?.fullName || report.reviewer?.email || 'Quản trị viên'} · {formatDate(report.reviewedAt)}
                </p>
              ) : null}
            </div>
            {report?.status === 'NEEDS_REVISION' ? (
              <span className="rounded-lg border border-[#efd8a8] bg-[#fffaeb] px-3 py-2 text-sm font-medium text-[#9b5a17]">
                Cần kỹ sư chỉnh lại
              </span>
            ) : null}
            {report?.status === 'APPROVED' ? (
              <span className="rounded-lg border border-[#b9e8ca] bg-[#eefaf3] px-3 py-2 text-sm font-medium text-[#177245]">
                Đã hoàn tất duyệt
              </span>
            ) : null}
          </div>

          {canReview ? (
            <label className="grid gap-2 text-sm font-medium text-[#333333]">
              Nội dung cần chỉnh nếu trả báo cáo
              <textarea
                className="min-h-28 rounded-lg border border-[#ded9d5] bg-white px-3.5 py-3 leading-6 text-foreground outline-none transition-colors focus-visible:border-[#bb5964] focus-visible:ring-2 focus-visible:ring-[#991b2b]/15 disabled:bg-[#f7f5f3]"
                onChange={(event) => setReviewNoteDraft(event.target.value)}
                placeholder="Ví dụ: bổ sung kết quả sửa chữa tại khách hàng A và ghi rõ tồn đọng còn lại."
                value={reviewNoteDraft}
              />
            </label>
          ) : report?.reviewNote ? (
            <div className="rounded-lg border border-[#eee9e5] bg-[#faf8f6] p-4 text-sm leading-7 text-[#333333]">
              {report.reviewNote}
            </div>
          ) : null}

          {canReview ? (
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="outline" disabled={saving} onClick={() => reviewReport('NEEDS_REVISION')} type="button">
                Yêu cầu sửa
              </Button>
            </div>
          ) : null}
        </Card>
      ) : null}

      <Card className="overflow-hidden shadow-none">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#e9e4e0] bg-[#fffdfc] px-5 py-5 sm:px-6">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#991b2b]">BÁO CÁO DẠNG TÀI LIỆU</span>
            <h2 className="mt-1 text-xl font-semibold tracking-[-0.02em] text-[#252c30]">Nội dung báo cáo</h2>
          </div>
          <span className="rounded-md border border-[#e5e5e5] bg-white px-2.5 py-1.5 text-xs font-medium text-[#666666]">
            {isAdmin ? selectedEngineer?.fullName || selectedEngineer?.email || 'Kỹ sư' : user.fullName || user.email}
          </span>
        </div>
        <div className="grid gap-5 bg-[#faf8f6] p-4 sm:gap-6 sm:p-5 lg:p-6">
          <WeeklyReflectionField
            index="01" label="Tóm tắt tuần" value={note}
            disabled={!canEdit || isAdmin} placeholder="Tóm tắt kết quả tuần…" onChange={setNote}
          />
          <WeeklyReflectionField
            index="02"
            label="Công việc đã thực hiện và kết quả"
            value={accomplishments}
            disabled={!canEdit || isAdmin}
            placeholder="Công việc, kết quả, số liệu…"
            onChange={setAccomplishments}
          />
          <WeeklyReflectionField
            index="03"
            label="Tiến độ và thời gian hoàn thành"
            value={timeSummary}
            disabled={!canEdit || isAdmin}
            placeholder="Tiến độ và thời gian thực tế..."
            onChange={setTimeSummary}
          />
          <WeeklyReflectionField
            index="04"
            label="Kiến thức và kinh nghiệm đã học"
            value={learnings}
            disabled={!canEdit || isAdmin}
            placeholder="Kiến thức và kinh nghiệm..."
            onChange={setLearnings}
          />
          <WeeklyReflectionField
            index="05" label="Khó khăn và nội dung cần hỗ trợ" value={blockers}
            disabled={!canEdit || isAdmin}
            placeholder="Khó khăn và hỗ trợ cần thiết..." onChange={setBlockers}
          />
          <WeeklyReflectionField
            index="06" label="Kế hoạch tuần tiếp theo" value={nextWeekPlan}
            disabled={!canEdit || isAdmin}
            placeholder="Kế hoạch công việc..." onChange={setNextWeekPlan}
          />
        </div>
      </Card>

      <Card className="grid gap-5 border-l-4 border-l-[#991b2b] bg-[#fffdfc] p-5 shadow-none md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[#f4f4f5] text-[#18181b]">
              <CalendarCheck size={18} />
            </span>
            <div>
              <span className="text-xs font-semibold text-[#18181b]">Dữ liệu trong tuần</span>
              <h2 className="text-lg font-semibold text-[#1f1f1f]">Hoạt động ghi nhận trong tuần</h2>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2.5 text-sm leading-5">
            <span className="rounded-lg border border-[#e5e0dc] bg-white px-3.5 py-2.5 font-medium text-[#333333]">
              {loadingDailyWorkRows ? 'Đang tải lịch...' : `${dailyWorkRows?.counts.total ?? 0} lịch`}
            </span>
            <span className="rounded-lg border border-[#e5e0dc] bg-white px-3.5 py-2.5 font-medium text-[#333333]">
              {loadingTicketRows ? 'Đang tải hoạt động...' : `${ticketRows?.counts.total ?? 0} hoạt động kỹ thuật & demo`}
            </span>
            {canLoadApplicationSupport ? (
              <span className="rounded-lg border border-[#e5e0dc] bg-white px-3.5 py-2.5 font-medium text-[#333333]">
                {loadingApplicationSupportRows ? 'Đang tải ứng dụng xét nghiệm...' : `${applicationSupportRows?.counts.total ?? 0} ca ứng dụng xét nghiệm`}
              </span>
            ) : null}
            <span className="rounded-lg border border-[#b9e8ca] bg-[#eefaf3] px-3.5 py-2.5 font-medium text-[#177245]">
              Đã phê duyệt: {dailyWorkRows?.counts.byStatus.APPROVED ?? 0}
            </span>
            <span className="rounded-lg border border-[#efd8a8] bg-[#fffaeb] px-3.5 py-2.5 font-medium text-[#9b5a17]">
              Chờ phê duyệt: {dailyWorkRows?.counts.byStatus.PENDING ?? 0}
            </span>
            <span className="rounded-lg border border-[#e5e0dc] bg-white px-3.5 py-2.5 text-[#59514e]">
              Lắp đặt: {ticketRows?.counts.installations ?? 0}
            </span>
            <span className="rounded-lg border border-[#e5e0dc] bg-white px-3.5 py-2.5 text-[#59514e]">
              Sửa chữa: {ticketRows?.counts.repairs ?? 0}
            </span>
            <span className="rounded-lg border border-[#e5e0dc] bg-white px-3.5 py-2.5 text-[#59514e]">
              Bảo trì: {ticketRows?.counts.maintenances ?? 0}
            </span>
            <span className="rounded-lg border border-[#ead5dd] bg-[#fff7fa] px-3.5 py-2.5 font-medium text-[#8d3155]">
              Demo / dùng thử: {ticketRows?.counts.demos ?? 0}
            </span>
            {canLoadApplicationSupport ? (
              <>
                <span className="rounded-lg border border-[#eeeeee] bg-white px-3 py-2 text-[#666666]">
                  Đã xử lý xét nghiệm: {applicationSupportRows?.counts.resolved ?? 0}
                </span>
                <span className="rounded-lg border border-[#eeeeee] bg-white px-3 py-2 text-[#666666]">
                  Theo dõi xét nghiệm: {applicationSupportRows?.counts.followUp ?? 0}
                </span>
              </>
            ) : null}
            {Object.entries(dailyWorkRows?.counts.byType ?? {}).slice(0, 4).map(([type, count]) => (
              <span className="rounded-lg border border-[#e5e0dc] bg-white px-3.5 py-2.5 text-[#59514e]" key={type}>
                {dailyWorkTypeLabels[type as DailyWorkType] || type}: {count}
              </span>
            ))}
          </div>
        </div>
        {!isAdmin ? (
          <div className="grid gap-2">
            <Button variant="outline" className="justify-center" disabled={saving || !canEdit || !dailyWorkRows?.rows.length} onClick={importDailyWorkRows} type="button">
              <CalendarCheck size={16} />
              Lấy từ lịch tuần, giữ đủ ngày
            </Button>
            <Button className="justify-center" disabled={saving || !canEdit || !ticketRows?.rows.length} onClick={importTicketRows} type="button">
              <Sparkles size={16} />
              Lấy hoạt động kỹ thuật & demo
            </Button>
            {canLoadApplicationSupport ? (
              <Button variant="outline" className="justify-center" disabled={saving || !canEdit || !applicationSupportRows?.rows.length} onClick={importApplicationSupportRows} type="button">
                <Sparkles size={16} />
                Lấy ứng dụng xét nghiệm
              </Button>
            ) : null}
          </div>
        ) : null}
      </Card>

      <Card className="min-w-0 overflow-hidden">
        {loading ? (
          <div className="grid min-h-36 place-items-center text-[#666666]">
            <span className="inline-flex items-center gap-2">
              <Loader2 className="spin-icon" size={18} />
              Đang tải báo cáo...
            </span>
          </div>
        ) : (
          <>
          <div className="hidden overflow-x-auto md:block">
            <table className="min-w-[1120px] border-collapse text-left text-sm">
              <thead>
                <tr className="bg-[#fafafa] text-xs text-[#666666]">
                  <th className="w-[140px] border-b border-[#eeeeee] px-4 py-3.5">Ngày</th>
                  <th className="w-[180px] border-b border-[#eeeeee] px-4 py-3.5">Khách hàng</th>
                  <th className="w-[170px] border-b border-[#eeeeee] px-4 py-3.5">Máy</th>
                  <th className="border-b border-[#eeeeee] px-4 py-3.5">Nội dung</th>
                  <th className="border-b border-[#eeeeee] px-4 py-3.5">Kết quả</th>
                  <th className="border-b border-[#eeeeee] px-4 py-3.5">Tồn đọng</th>
                  <th className="border-b border-[#eeeeee] px-4 py-3.5">Đề xuất</th>
                  <th className="w-[54px] border-b border-[#eeeeee] p-3"></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => (
                  <tr className="align-top" key={`${row.id || 'new'}-${index}`}>
                    <td className="border-b border-[#eeeeee] p-3">
                      <DateInput className="min-w-[150px]" disabled={!canEdit || isAdmin} onChange={(value) => updateRow(index, { workDate: value })} value={toDateInput(new Date(row.workDate))} />
                    </td>
                    <td className="border-b border-[#eeeeee] p-3">
                      <textarea className="weekly-cell" disabled={!canEdit || isAdmin} onChange={(event) => updateRow(index, { customer: event.target.value })} value={row.customer} />
                    </td>
                    <td className="border-b border-[#eeeeee] p-3">
                      <textarea className="weekly-cell" disabled={!canEdit || isAdmin} onChange={(event) => updateRow(index, { machine: event.target.value })} value={row.machine} />
                    </td>
                    <td className="border-b border-[#eeeeee] p-3">
                      <textarea className="weekly-cell min-h-[72px]" disabled={!canEdit || isAdmin} onChange={(event) => updateRow(index, { content: event.target.value })} value={row.content} />
                    </td>
                    <td className="border-b border-[#eeeeee] p-3">
                      <textarea className="weekly-cell min-h-[72px]" disabled={!canEdit || isAdmin} onChange={(event) => updateRow(index, { result: event.target.value })} value={row.result} />
                    </td>
                    <td className="border-b border-[#eeeeee] p-3">
                      <textarea className="weekly-cell min-h-[72px]" disabled={!canEdit || isAdmin} onChange={(event) => updateRow(index, { pending: event.target.value })} value={row.pending} />
                    </td>
                    <td className="border-b border-[#eeeeee] p-3">
                      <textarea className="weekly-cell min-h-[72px]" disabled={!canEdit || isAdmin} onChange={(event) => updateRow(index, { proposal: event.target.value })} value={row.proposal} />
                    </td>
                    <td className="border-b border-[#eeeeee] p-2">
                      {!isAdmin ? (
                        <button className="icon-button" disabled={!canEdit} onClick={() => removeRow(index)} title="Xóa dòng" type="button">
                          <Trash2 size={15} />
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="grid gap-3 p-3 md:hidden">
            {rows.map((row, index) => (
              <article className="grid min-w-0 gap-3 rounded-lg border border-[#e7e3df] bg-white p-3" key={`mobile-${row.id || 'new'}-${index}`}>
                <div className="flex items-center justify-between gap-3 border-b border-[#eeeeee] pb-2">
                  <strong className="text-sm font-semibold text-[#252c30]">Ngày {formatDate(row.workDate)}</strong>
                  {!isAdmin ? <button aria-label={`Xóa dòng ${index + 1}`} className="icon-button" disabled={!canEdit} onClick={() => removeRow(index)} title="Xóa dòng" type="button"><Trash2 size={15} /></button> : null}
                </div>
                <DateInput label="Ngày thực hiện" disabled={!canEdit || isAdmin} onChange={(value) => updateRow(index, { workDate: value })} value={toDateInput(new Date(row.workDate))} />
                <div className="grid gap-3 sm:grid-cols-2">
                  {([
                    ['Khách hàng', 'customer'], ['Thiết bị', 'machine'], ['Nội dung', 'content'], ['Kết quả', 'result'], ['Tồn đọng', 'pending'], ['Đề xuất', 'proposal'],
                  ] as const).map(([label, key]) => (
                    <label className="grid min-w-0 gap-1.5 text-sm font-medium text-[#333333]" key={key}>
                      {label}
                      <textarea className="weekly-cell min-h-[72px] w-full" disabled={!canEdit || isAdmin} onChange={(event) => updateRow(index, { [key]: event.target.value })} value={row[key]} />
                    </label>
                  ))}
                </div>
              </article>
            ))}
          </div>
          </>
        )}
      </Card>

      {!isAdmin ? (
        <div className="flex min-w-0 flex-wrap justify-between gap-3">
          <button className="secondary-button" disabled={!canEdit} onClick={addRow} type="button">
            <Plus size={16} />
            Thêm dòng
          </button>
        </div>
      ) : null}
    </PageFrame>
  );
}

function WeeklyReflectionField({
  index,
  label,
  value,
  disabled,
  placeholder,
  onChange,
}: {
  index: string;
  label: string;
  value: string;
  disabled: boolean;
  placeholder: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="grid content-start gap-4 rounded-xl border border-[#e8e3df] bg-white p-5 sm:p-6">
      <span className="flex items-start gap-3">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#f8ecee] text-[11px] font-semibold tabular-nums text-[#991b2b]">{index}</span>
        <span className="pt-1 text-sm font-semibold leading-5 text-[#252c30]">{label}</span>
      </span>
      <textarea
        className="min-h-40 w-full resize-y rounded-lg border border-[#ded9d5] bg-[#fffefd] px-4 py-3.5 text-sm leading-6 text-[#252c30] outline-none transition placeholder:text-[#85807d] focus:border-[#a94b57] focus:bg-white focus:ring-2 focus:ring-[#991b2b]/10 disabled:bg-[#f8f6f4] disabled:text-[#666666]"
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        value={value}
      />
    </label>
  );
}

function defaultRows(weekStart: string): WeeklyReportRow[] {
  const start = new Date(`${weekStart}T00:00:00`);
  return Array.from({ length: 6 }, (_, index) => emptyRow(addDays(start, index).toISOString()));
}

function buildWeekRows(weekStart: string, savedRows: Array<WeeklyReportRow & { id?: string }>) {
  const normalizedRows = savedRows.map(normalizeRow);
  const savedDates = new Set(normalizedRows.map((row) => row.workDate));
  const missingDefaultRows = defaultRows(weekStart).filter((row) => !savedDates.has(row.workDate));

  return [...normalizedRows, ...missingDefaultRows].sort((a, b) => {
    const dateCompare = a.workDate.localeCompare(b.workDate);
    if (dateCompare !== 0) return dateCompare;
    return (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
  });
}

function emptyRow(workDate: string): WeeklyReportRow {
  return {
    workDate: toDateInput(new Date(workDate)),
    customer: '',
    machine: '',
    content: '',
    result: '',
    pending: '',
    proposal: '',
  };
}

function normalizeRow(row: WeeklyReportRow & { id?: string }): WeeklyReportRow {
  return {
    id: row.id,
    workDate: toDateInput(new Date(row.workDate)),
    customer: row.customer ?? '',
    machine: row.machine ?? '',
    content: row.content ?? '',
    result: row.result ?? '',
    pending: row.pending ?? '',
    proposal: row.proposal ?? '',
    sortOrder: row.sortOrder,
  };
}

function rowHasReportData(row: WeeklyReportRow) {
  return [row.customer, row.machine, row.content, row.result, row.pending, row.proposal].some((value) => value.trim());
}

function rowKey(row: WeeklyReportRow) {
  return [row.workDate, row.customer.trim(), row.machine.trim(), row.content.trim()].join('|');
}

function startOfWeek(value: Date) {
  const date = new Date(value);
  const day = date.getDay() || 7;
  date.setDate(date.getDate() - day + 1);
  date.setHours(0, 0, 0, 0);
  return date;
}

function addDays(value: Date, days: number) {
  const date = new Date(value);
  date.setDate(date.getDate() + days);
  return date;
}

function toDateInput(value: Date) {
  if (Number.isNaN(value.getTime())) return '';
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, '0');
  const day = String(value.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatDate(value: string) {
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('vi-VN').format(date);
}
