import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { CalendarDays, ChevronLeft, ChevronRight, ClipboardCheck, Loader2, Save, Send, Sparkles } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { ApiUser, Paginated, apiFetch } from '../../api';
import { RoleName } from '../../auth/roles';
import { DateInput } from '../../components/DateInput';
import { Notice } from '../../components/Notice';
import { PageFrame } from '../../components/PageFrame';
import { queryKeys } from '../../lib/queryKeys';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { EngineerAvatar } from '../../components/EngineerAvatar';

type DailyReportsPageProps = {
  currentRole: RoleName;
  user: ApiUser;
};

type DailyReportStatus = 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'NEEDS_REVISION';

type DailyReport = {
  id: string;
  userId: string;
  reportDate: string;
  status: DailyReportStatus;
  summary?: string | null;
  pending?: string | null;
  proposal?: string | null;
  submittedAt?: string | null;
  reviewedAt?: string | null;
  reviewNote?: string | null;
  user?: { fullName?: string | null; email?: string | null } | null;
  reviewer?: { fullName?: string | null; email?: string | null } | null;
};

type SuggestedDailyReport = {
  reportDate: string;
  summary: string;
  pending: string;
  proposal: string;
  counts: {
    dailyNotes: number;
    repairs: number;
    maintenances: number;
    installations: number;
    demos: number;
  };
};

type DailyReportResponse = {
  report: DailyReport | null;
  suggested: SuggestedDailyReport;
};

const statusLabels: Record<DailyReportStatus, string> = {
  DRAFT: 'Nháp',
  SUBMITTED: 'Đã chốt',
  APPROVED: 'Đã phê duyệt',
  NEEDS_REVISION: 'Cần sửa',
};

const medicalEngineerTemplate = [
  '1. Lịch trình và khách hàng:',
  '- Thời gian đến/rời điểm làm việc:',
  '- Khoa/phòng sử dụng, người tiếp nhận:',
  '',
  '2. Thiết bị y tế xử lý:',
  '- Tên máy/model/serial:',
  '- Tình trạng ban đầu/cảnh báo lỗi:',
  '',
  '3. Công việc kỹ thuật:',
  '- Sửa chữa/bảo trì/lắp đặt/đào tạo:',
  '- Các bước kiểm tra, đo kiểm, hiệu chuẩn:',
  '- Linh kiện/vật tư sử dụng, serial nếu có:',
  '',
  '4. Kết quả và bàn giao:',
  '- Test chức năng/an toàn điện/chạy thử:',
  '- Ảnh trước/sau, biên bản, chữ ký:',
  '- Hướng dẫn người dùng và lưu ý vận hành:',
].join('\n');

const pendingTemplate = [
  '- Thiết bị/khách hàng còn tồn đọng:',
  '- Nguyên nhân chưa hoàn tất:',
  '- Linh kiện cần chờ hoặc báo giá cần theo dõi:',
  '- Lịch hẹn lại/dự kiến xử lý tiếp:',
].join('\n');

const proposalTemplate = [
  '- Hỗ trợ cần từ bộ phận điều phối, quản trị hoặc kho:',
  '- Vật tư/linh kiện cần chuẩn bị:',
  '- Rủi ro cần cảnh báo cho khách hàng:',
  '- Bài học kinh nghiệm cần lưu vào thư viện kinh nghiệm kỹ thuật:',
].join('\n');

export function DailyReportsPage({ currentRole, user }: DailyReportsPageProps) {
  const isAdmin = currentRole === 'admin';
  const queryClient = useQueryClient();
  const [reportDate, setReportDate] = useState(() => toDateInput(new Date()));
  const [selectedEngineerId, setSelectedEngineerId] = useState(isAdmin ? '' : user.id);
  const [summary, setSummary] = useState('');
  const [pending, setPending] = useState('');
  const [proposal, setProposal] = useState('');
  const [formError, setFormError] = useState('');
  const [success, setSuccess] = useState('');

  const engineersQuery = useQuery({
    enabled: isAdmin,
    queryKey: queryKeys.dailyReports.engineers,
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
    const params = new URLSearchParams({ date: reportDate });
    if (isAdmin && selectedEngineerId) params.set('userId', selectedEngineerId);
    return params.toString();
  }, [isAdmin, reportDate, selectedEngineerId]);

  const reportQuery = useQuery({
    enabled: !isAdmin || Boolean(selectedEngineerId),
    queryKey: queryKeys.dailyReports.report(reportParams),
    queryFn: async () => apiFetch<DailyReportResponse>(`/daily-reports?${reportParams}`),
    refetchOnWindowFocus: true,
  });

  const report = reportQuery.data?.report ?? null;
  const suggested = reportQuery.data?.suggested ?? null;
  const reportStatus = report?.status ?? 'DRAFT';
  const selectedEngineer = engineers.find((engineer) => engineer.id === selectedEngineerId);
  const canEdit = !isAdmin && (reportStatus === 'DRAFT' || reportStatus === 'NEEDS_REVISION');
  const hasReportContent = Boolean(summary.trim() || pending.trim() || proposal.trim());
  const canSubmit = canEdit && !reportQuery.isFetching && hasReportContent;

  useEffect(() => {
    if (!reportQuery.isSuccess) return;
    setSummary(report?.summary ?? suggested?.summary ?? '');
    setPending(report?.pending ?? suggested?.pending ?? '');
    setProposal(report?.proposal ?? suggested?.proposal ?? '');
  }, [report, reportQuery.isSuccess, suggested]);

  const saveMutation = useMutation({
    mutationFn: () =>
      apiFetch<DailyReport>('/daily-reports', {
        method: 'POST',
        body: JSON.stringify({
          userId: isAdmin ? selectedEngineerId : undefined,
          reportDate,
          summary,
          pending,
          proposal,
        }),
      }),
    onSuccess: async () => {
      setSuccess('Đã lưu nháp.');
      await queryClient.invalidateQueries({ queryKey: ['daily-reports', 'report'] });
      await queryClient.invalidateQueries({ queryKey: ['weekly-reports', 'report'] });
    },
  });

  const submitMutation = useMutation({
    mutationFn: (reportId: string) => apiFetch<DailyReport>(`/daily-reports/${reportId}/submit`, { method: 'POST' }),
    onSuccess: async (submitted) => {
      setSuccess('Đã chốt báo cáo ngày.');
      await queryClient.invalidateQueries({ queryKey: ['daily-reports', 'report'] });
      await queryClient.invalidateQueries({ queryKey: ['weekly-reports', 'report'] });
      setSummary(submitted.summary ?? '');
      setPending(submitted.pending ?? '');
      setProposal(submitted.proposal ?? '');
    },
  });

  const saving = saveMutation.isPending || submitMutation.isPending;
  const mutationError = saveMutation.error ?? submitMutation.error;
  const error =
    formError ||
    (engineersQuery.error instanceof Error ? engineersQuery.error.message : '') ||
    (reportQuery.error instanceof Error ? reportQuery.error.message : '') ||
    (mutationError instanceof Error ? mutationError.message : '');

  function useSuggested() {
    setSummary(suggested?.summary ?? '');
    setPending(suggested?.pending ?? '');
    setProposal(suggested?.proposal ?? '');
    setSuccess('Đã thêm dữ liệu gợi ý.');
  }

  function useMedicalEngineerTemplate() {
    setSummary((current) => current.trim() || medicalEngineerTemplate);
    setPending((current) => current.trim() || pendingTemplate);
    setProposal((current) => current.trim() || proposalTemplate);
    setSuccess('Đã áp dụng mẫu báo cáo.');
  }

  async function saveReport() {
    setFormError('');
    setSuccess('');
    try {
      await saveMutation.mutateAsync();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Không lưu được báo cáo ngày.');
    }
  }

  async function submitReport() {
    setFormError('');
    setSuccess('');
    try {
      const saved = await saveMutation.mutateAsync();
      await submitMutation.mutateAsync(saved.id);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Không chốt được báo cáo ngày.');
    }
  }

  return (
    <PageFrame>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#991b2b]">{isAdmin ? 'Rà soát báo cáo' : 'Kỹ sư thiết bị y tế'}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-[-0.025em] text-[#252c30]">Báo cáo ngày</h1>
        </div>
      </header>

      {error ? <Notice message={error} /> : null}
      {success ? <div className="success-notice">{success}</div> : null}

      <section className="relative grid gap-3 overflow-hidden rounded-xl border border-[#e8e3df] bg-white p-4 shadow-none before:absolute before:inset-y-0 before:left-0 before:w-1 before:bg-[#991b2b] sm:p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <span className="text-xs font-medium text-muted-foreground">Ngày báo cáo</span>
            <h2 className="mt-1 text-xl font-semibold text-foreground">{formatDate(reportDate)}</h2>
            <span className="mt-2 inline-flex max-w-full items-center gap-2 rounded-full border border-[#eee5e1] bg-[#fffaf8] py-1 pl-1 pr-3 text-xs font-semibold text-[#52525b]"><EngineerAvatar className="size-7 text-[9px]" name={isAdmin ? selectedEngineer?.fullName || selectedEngineer?.email || 'Kỹ sư' : user.fullName || user.email} photoUrl={isAdmin ? selectedEngineer?.engineerProfile?.photoUrl : user.engineerProfile?.photoUrl} /><span className="truncate">{isAdmin ? selectedEngineerName(engineers, selectedEngineerId) : user.fullName || user.email}</span></span>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setReportDate(toDateInput(addDays(new Date(`${reportDate}T00:00:00`), -1)))} type="button">
              <ChevronLeft size={16} />
              Hôm trước
            </Button>
            <DateInput className="min-w-[150px]" onChange={(value) => setReportDate(value || toDateInput(new Date()))} value={reportDate} />
            <Button variant="outline" onClick={() => setReportDate(toDateInput(new Date()))} type="button">
              Hôm nay
            </Button>
            <Button variant="outline" onClick={() => setReportDate(toDateInput(addDays(new Date(`${reportDate}T00:00:00`), 1)))} type="button">
              Hôm sau
              <ChevronRight size={16} />
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-end justify-between gap-3 border-t border-[#eeeeee] pt-3">
          {isAdmin ? (
            <label className="grid min-w-[280px] gap-1.5 text-sm font-medium text-[#333333]">
              Kỹ sư
              <NativeSelect className="min-h-10 rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/30" onChange={(event) => setSelectedEngineerId(event.target.value)} value={selectedEngineerId}>
                {engineers.map((engineer) => (
                  <option key={engineer.id} value={engineer.id}>{engineer.fullName || engineer.email}</option>
                ))}
              </NativeSelect>
            </label>
          ) : null}

          <div className="ml-auto flex flex-wrap gap-2 max-[760px]:ml-0">
            <span className="inline-flex min-h-9 items-center rounded-md border border-border bg-muted/50 px-3 text-sm font-medium text-foreground">{statusLabels[reportStatus]}</span>
            {!isAdmin ? (
              <>
                <Button variant="outline" disabled={saving} onClick={useMedicalEngineerTemplate} type="button">
                  <ClipboardCheck size={16} />
                  Mẫu kỹ sư y tế
                </Button>
                <Button variant="outline" disabled={saving || !suggested} onClick={useSuggested} type="button">
                  <Sparkles size={16} />
                  Lấy gợi ý
                </Button>
                <Button disabled={saving || !canEdit} onClick={saveReport} type="button" variant="outline">
                  {saving ? <Loader2 className="spin-icon" size={16} /> : <Save size={16} />}
                  Lưu nháp & cập nhật tuần
                </Button>
                <Button disabled={saving || !canSubmit} onClick={submitReport} type="button">
                  {saving ? <Loader2 className="spin-icon" size={16} /> : <Send size={16} />}
                  Chốt báo cáo
                </Button>
              </>
            ) : null}
          </div>
        </div>
      </section>

      <section className="grid gap-4 rounded-xl border border-[#e8e3df] bg-white p-4 shadow-none sm:p-5">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[#f4f4f5] text-[#18181b]">
              <CalendarDays size={18} />
            </span>
            <div>
              <span className="text-xs font-semibold text-[#18181b]">Dữ liệu tự gom</span>
              <h2 className="text-lg font-semibold text-[#1f1f1f]">Lịch, phiếu và hồ sơ thiết bị trong ngày</h2>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2.5 text-sm sm:grid-cols-3 xl:grid-cols-5">
          <DailyMetric label="Lịch" value={suggested?.counts.dailyNotes ?? 0} />
          <DailyMetric label="Sửa chữa" value={suggested?.counts.repairs ?? 0} />
          <DailyMetric label="Bảo trì" value={suggested?.counts.maintenances ?? 0} />
          <DailyMetric label="Lắp đặt" value={suggested?.counts.installations ?? 0} />
          <DailyMetric label="Demo / dùng thử" value={suggested?.counts.demos ?? 0} />
        </div>
      </section>

      <section className="grid gap-4 rounded-xl border border-[#e8e3df] bg-white p-4 shadow-none sm:p-5 md:grid-cols-2">
        <label className="grid gap-2 text-sm font-medium text-[#333333] md:col-span-2">
          Công việc kỹ thuật đã thực hiện
          <Textarea className="min-h-36 rounded-md border border-[#ded9d5] bg-white px-3 py-2.5 text-sm text-foreground outline-none transition-colors focus-visible:border-[#bb5964] focus-visible:ring-2 focus-visible:ring-[#991b2b]/15 disabled:bg-[#f7f5f3]" disabled={!canEdit} onChange={(event) => setSummary(event.target.value)} value={summary} />
        </label>
        <label className="grid gap-2 text-sm font-medium text-[#333333]">
          Tồn đọng, rủi ro, lịch hẹn lại
          <Textarea className="min-h-28 rounded-md border border-[#ded9d5] bg-white px-3 py-2.5 text-sm text-foreground outline-none transition-colors focus-visible:border-[#bb5964] focus-visible:ring-2 focus-visible:ring-[#991b2b]/15 disabled:bg-[#f7f5f3]" disabled={!canEdit} onChange={(event) => setPending(event.target.value)} value={pending} />
        </label>
        <label className="grid gap-2 text-sm font-medium text-[#333333]">
          Vật tư, đề xuất hỗ trợ, bài học kinh nghiệm
          <Textarea className="min-h-28 rounded-md border border-[#ded9d5] bg-white px-3 py-2.5 text-sm text-foreground outline-none transition-colors focus-visible:border-[#bb5964] focus-visible:ring-2 focus-visible:ring-[#991b2b]/15 disabled:bg-[#f7f5f3]" disabled={!canEdit} onChange={(event) => setProposal(event.target.value)} value={proposal} />
        </label>
      </section>
    </PageFrame>
  );
}

function DailyMetric({ label, value }: { label: string; value: number }) {
  return (
    <Card className="grid min-h-[76px] grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-[#eee5e1] bg-[#fffaf8] px-3.5 py-3 text-left shadow-none">
      <span className="min-w-0 text-[13px] font-medium leading-5 text-[#59514e]">{label}</span>
      <strong className="text-2xl font-semibold tabular-nums text-[#8f1d2c]">{value}</strong>
    </Card>
  );
}

function selectedEngineerName(engineers: ApiUser[], selectedEngineerId: string) {
  const engineer = engineers.find((item) => item.id === selectedEngineerId);
  return engineer?.fullName || engineer?.email || 'Chọn kỹ sư';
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
