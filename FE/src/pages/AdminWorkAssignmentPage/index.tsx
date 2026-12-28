import { TicketPreviewModal } from '@/components/TicketPreviewModal';
import { NativeSelect } from '@/components/ui/native-select';
import { PaginationBar, SearchField } from '@/components/DataListControls';
import { Textarea } from '@/components/ui/textarea';
import { Archive, CheckCircle2, ClipboardCheck, Eye, Loader2, PackageCheck, RefreshCw, Search, UserCheck, Wrench } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ApiUser, Paginated, apiFetch, apiFetchAllPages, getApiBaseUrl, getToken } from '../../api';
import { Notice } from '../../components/Notice';
import { PageFrame } from '../../components/PageFrame';
import { DateInput } from '../../components/DateInput';
import './work-assignment.css';
import { PageTitle } from '../../components/PageTitle';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { checklistForCategory } from '../../config/medicalDeviceChecklists';
import { queryKeys } from '../../lib/queryKeys';
import { technicalOptions } from '../../lib/technicalOptions';
import { technicalUserName } from '../../utils/technicalUsers';
import { hasDeleteRequestNote } from '../../utils/workDeleteRequests';

type WorkKind = 'repair' | 'maintenance' | 'installation';
type WorkFilter = 'action' | 'unassigned' | 'review' | 'active' | 'closed' | 'all';
type KindFilter = WorkKind | 'all';
type WorkReviewStatus = 'NOT_REQUIRED' | 'PENDING' | 'APPROVED' | 'NEEDS_REVISION';
type Tone = 'good' | 'warn' | 'danger' | 'neutral';
type WorkArea = 'dispatch' | 'approval' | 'machines';

type WorkMachine = {
  machineCode?: string | null;
  serialNumber?: string | null;
  modelName?: string | null;
  productCategory?: string | null;
  customer?: {
    name?: string | null;
    province?: string | null;
  } | null;
};

type RepairAssignment = {
  id: string;
  code: string;
  title: string;
  status: string;
  reviewStatus?: WorkReviewStatus | null;
  reviewNote?: string | null;
  priority?: string | null;
  reportedAt?: string | null;
  scheduledDate?: string | null;
  completedAt?: string | null;
  engineer?: ApiUser | null;
  assignments?: Array<{ isLead?: boolean; engineer: ApiUser }>;
  createdBy?: ApiUser | null;
  machine?: WorkMachine | null;
};

type MaintenanceAssignment = {
  id: string;
  code: string;
  title: string;
  status: string;
  reviewStatus?: WorkReviewStatus | null;
  reviewNote?: string | null;
  type?: string | null;
  scheduledDate?: string | null;
  completedAt?: string | null;
  engineer?: ApiUser | null;
  assignments?: Array<{ isLead?: boolean; engineer: ApiUser }>;
  machine?: WorkMachine | null;
};

type InstallationAssignment = {
  id: string;
  code: string;
  status: string;
  reviewStatus?: WorkReviewStatus | null;
  reviewNote?: string | null;
  installedAt?: string | null;
  completedAt?: string | null;
  installedBy?: ApiUser | null;
  assignments?: Array<{ isLead?: boolean; engineer: ApiUser }>;
  plannedModelName?: string | null;
  plannedMachineModel?: {
    name?: string | null;
    displayName?: string | null;
  } | null;
  installedDeviceItems?: Array<{
    itemName?: string | null;
    model?: string | null;
    serialNumber?: string | null;
  }> | null;
  machine?: WorkMachine | null;
  customer?: {
    name?: string | null;
    province?: string | null;
  } | null;
};

type WorkItem = {
  key: string;
  id: string;
  kind: WorkKind;
  code: string;
  title: string;
  status: string;
  date?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  engineer?: ApiUser | null;
  engineers?: ApiUser[];
  createdBy?: ApiUser | null;
  machine?: WorkMachine | null;
  customer?: { name?: string | null; province?: string | null } | null;
  reviewStatus?: WorkReviewStatus | null;
  reviewNote?: string | null;
};

type AssignmentDates = { startDate: string; endDate: string };

type ReviewAttachment = {
  id: string;
  type: string;
  title?: string | null;
  originalName: string;
  size: number;
  url: string;
  uploadedBy?: {
    fullName?: string | null;
    email?: string | null;
  } | null;
  createdAt?: string | null;
};

type WorkAssignmentsData = {
  repairs: RepairAssignment[];
  maintenances: MaintenanceAssignment[];
  installations: InstallationAssignment[];
};

type ReviewMachine = {
  id: string;
  machineCode?: string | null;
  serialNumber: string;
  modelName: string;
  manufacturer?: string | null;
  productCategory?: string | null;
  inventoryStatus?: string | null;
  dataStatus?: string | null;
  createdSource?: string | null;
  customer?: {
    name?: string | null;
    hospitalName?: string | null;
    province?: string | null;
  } | null;
  primaryEngineer?: ApiUser | null;
  installedBy?: ApiUser | null;
  createdAt?: string | null;
};

export function AdminWorkAssignmentPage() {
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const [assignmentByKey, setAssignmentByKey] = useState<Record<string, string>>({});
  const [assignmentDatesByKey, setAssignmentDatesByKey] = useState<Record<string, AssignmentDates>>({});
  const [workArea, setWorkArea] = useState<WorkArea>(() => searchParams.get('area') === 'dispatch' ? 'dispatch' : 'approval');
  const [kindFilter, setKindFilter] = useState<KindFilter>('all');
  const [engineerFilter, setEngineerFilter] = useState('');
  const [workPage, setWorkPage] = useState(1);
  const [workPageSize, setWorkPageSize] = useState(20);
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [pendingMachinePage, setPendingMachinePage] = useState(1);
  const [pendingMachineSearch, setPendingMachineSearch] = useState('');
  const [debouncedPendingMachineSearch, setDebouncedPendingMachineSearch] = useState('');
  const [assigningKey, setAssigningKey] = useState('');
  const [reviewingKey, setReviewingKey] = useState('');
  const [reviewNoteByKey, setReviewNoteByKey] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [success, setSuccess] = useState('');

  const [showHistory, setShowHistory] = useState(false);
  const history = workArea === 'approval' && showHistory;
  const queue = history ? 'history' : 'active';
  const engineersQuery = useQuery({ ...technicalOptions, enabled: workArea !== 'machines' });
  const workAssignmentsQuery = useQuery({
    enabled: workArea !== 'machines',
    queryKey: [...queryKeys.workAssignments.dashboard(debouncedQuery), queue],
    queryFn: async ({ signal }): Promise<WorkAssignmentsData> => {
      const filters = { search: debouncedQuery, queue, view: 'dispatch' };
      const [repairs, maintenances, installations] = await Promise.all([
        apiFetchAllPages<RepairAssignment>(withQueryParams('/repairs', filters), 100, signal),
        apiFetchAllPages<MaintenanceAssignment>(withQueryParams('/maintenance', filters), 100, signal),
        apiFetchAllPages<InstallationAssignment>(withQueryParams('/installations', filters), 100, signal),
      ]);
      return { repairs, maintenances, installations };
    },
  });

  const machineLimit = workArea === 'machines' ? 12 : 1;
  const pendingMachinesQuery = useQuery({
    queryKey: ['work-assignments', 'pending-machines', machineLimit, debouncedPendingMachineSearch, pendingMachinePage],
    queryFn: ({ signal }) => apiFetch<Paginated<ReviewMachine> | ReviewMachine[]>(
      withQueryParams(`/machines?limit=${machineLimit}&page=${pendingMachinePage}&dataStatus=PENDING_REVIEW`, {
        search: debouncedPendingMachineSearch,
        countOnly: workArea === 'machines' ? '' : '1',
      }),
      { signal },
    ),
  });

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setDebouncedPendingMachineSearch(pendingMachineSearch.trim());
      setPendingMachinePage(1);
    }, 300);
    return () => window.clearTimeout(timeout);
  }, [pendingMachineSearch]);

  const engineers = engineersQuery.data ?? [];
  const pendingMachinesResult = pendingMachinesQuery.data;
  const pendingMachines = pendingMachinesResult ? unpack(pendingMachinesResult) : [];
  const pendingMachinesTotal = pendingMachinesResult
    ? Array.isArray(pendingMachinesResult) ? pendingMachinesResult.length : pendingMachinesResult.meta.total
    : 0;
  const pendingMachinePageCount = pendingMachinesResult && !Array.isArray(pendingMachinesResult)
    ? pendingMachinesResult.meta.totalPages
    : Math.max(1, Math.ceil(pendingMachinesTotal / 12));
  const repairs = workAssignmentsQuery.data?.repairs ?? [];
  const maintenances = workAssignmentsQuery.data?.maintenances ?? [];
  const installations = workAssignmentsQuery.data?.installations ?? [];
  const loading = workAssignmentsQuery.isLoading;
  const refreshing = pendingMachinesQuery.isFetching || workAssignmentsQuery.isFetching || engineersQuery.isFetching;
  const error = formError || (engineersQuery.error instanceof Error ? engineersQuery.error.message : '') || (workAssignmentsQuery.error instanceof Error ? workAssignmentsQuery.error.message : '');

  useEffect(() => {
    if (!workAssignmentsQuery.data) return;
    setAssignmentByKey(buildAssignmentMap(repairs, maintenances, installations));
    setAssignmentDatesByKey(Object.fromEntries(buildWorkItems(repairs, maintenances, installations).map((item) => [item.key, {
      startDate: dateInputValue(item.startDate),
      endDate: dateInputValue(item.endDate),
    }])));
  }, [installations, maintenances, repairs]);

  const assignMutation = useMutation({
    mutationFn: async ({ engineerId, item, dates }: { engineerId: string; item: WorkItem; dates: AssignmentDates }) => {
      const endpoint =
        item.kind === 'repair'
          ? `/repairs/${item.id}/assign`
          : item.kind === 'maintenance'
            ? `/maintenance/${item.id}/assign`
            : `/installations/${item.id}`;

      await apiFetch(endpoint, {
        method: 'PATCH',
        body: JSON.stringify(
          item.kind === 'installation'
            ? { installedById: engineerId, installedAt: dates.startDate || undefined, completedAt: dates.endDate || null }
            : { engineerId, scheduledDate: dates.startDate || undefined, completedAt: dates.endDate || null },
        ),
      });

      return item;
    },
    onSuccess: async (item) => {
      setSuccess(`Đã phân ${kindLabel(item.kind).toLowerCase()} ${item.code} cho kỹ sư.`);
      await Promise.all(['work-assignments', 'dashboard', 'reports', 'service-tickets'].map((key) =>
        queryClient.invalidateQueries({ queryKey: [key] }),
      ));
    },
    onSettled: () => setAssigningKey(''),
  });

  const reviewMutation = useMutation({
    mutationFn: async ({ item, reviewNote, status }: { item: WorkItem; reviewNote: string; status: Extract<WorkReviewStatus, 'APPROVED' | 'NEEDS_REVISION'> }) => {
      const endpoint =
        item.kind === 'repair'
          ? `/repairs/${item.id}/review`
          : item.kind === 'maintenance'
            ? `/maintenance/${item.id}/review`
            : `/installations/${item.id}/review`;

      await apiFetch(endpoint, {
        method: 'POST',
        body: JSON.stringify({ status, reviewNote: reviewNote || null }),
      });

      return { item, status };
    },
    onSuccess: async ({ item, status }) => {
      const deleteRequest = isDeleteRequest(item);
      setSuccess(
        status === 'APPROVED'
          ? deleteRequest
            ? `Đã phê duyệt yêu cầu xóa phiếu ${item.code}.`
            : `Đã phê duyệt hồ sơ ${item.code}.`
          : deleteRequest
            ? `Đã từ chối yêu cầu xóa ${item.code}.`
            : `Đã trả ${item.code} về kỹ sư bổ sung.`,
      );
      setReviewNoteByKey((current) => ({ ...current, [item.key]: '' }));
      await Promise.all(['work-assignments', 'dashboard', 'reports', 'service-tickets'].map((key) =>
        queryClient.invalidateQueries({ queryKey: [key] }),
      ));
    },
    onSettled: () => setReviewingKey(''),
  });

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setDebouncedQuery(query.trim());
    }, 300);

    return () => window.clearTimeout(timeout);
  }, [query]);

  useEffect(() => {
    setPendingMachinePage(1);
  }, [debouncedQuery]);

  const allItems = useMemo(() => buildWorkItems(repairs, maintenances, installations), [installations, maintenances, repairs]);

  const items = useMemo(() => {
    return allItems
      .filter((item) => {
        if (workArea === 'approval') return history ? item.reviewStatus !== 'PENDING' && isCompleted(item.status) : item.reviewStatus === 'PENDING';
        if (workArea === 'dispatch') return !isClosed(item.status) && item.reviewStatus !== 'PENDING';
        return false;
      })
      .filter((item) => kindFilter === 'all' || item.kind === kindFilter)
      .filter((item) => {
        if (!engineerFilter) return true;
        if (engineerFilter === '__unassigned') return workItemEngineers(item).length === 0;
        return workItemEngineers(item).some((engineer) => engineer.id === engineerFilter);
      })
      .sort((left, right) => urgencyRank(left) - urgencyRank(right) || dateRank(right) - dateRank(left) || left.code.localeCompare(right.code));
  }, [allItems, engineerFilter, kindFilter, workArea, history]);

  useEffect(() => {
    setWorkPage(1);
  }, [debouncedQuery, engineerFilter, kindFilter, workArea, history]);

  async function assignWork(item: WorkItem) {
    const engineerId = assignmentByKey[item.key];
    if (!engineerId) {
      setFormError('Vui lòng chọn kỹ sư trước khi phân việc.');
      return;
    }

    setAssigningKey(item.key);
    setFormError('');
    setSuccess('');

    try {
      await assignMutation.mutateAsync({ engineerId, item, dates: assignmentDatesByKey[item.key] ?? { startDate: '', endDate: '' } });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Không phân việc được.');
    }
  }

  async function reviewWork(item: WorkItem, status: Extract<WorkReviewStatus, 'APPROVED' | 'NEEDS_REVISION'>) {
    const reviewNote = (reviewNoteByKey[item.key] || '').trim();
    if (status === 'NEEDS_REVISION' && !reviewNote) {
      setFormError('Vui lòng nhập nội dung cần kỹ sư bổ sung.');
      return;
    }

    setReviewingKey(item.key);
    setFormError('');
    setSuccess('');

    try {
      await reviewMutation.mutateAsync({ item, reviewNote, status });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Lỗi không xác định.';
      setFormError(`Không duyệt được phiếu ${item.code}: ${message}`);
    }
  }

  const activeData = history ? queryClient.getQueryData<WorkAssignmentsData>([...queryKeys.workAssignments.dashboard(debouncedQuery), 'active']) : workAssignmentsQuery.data;
  const activeItems = !history ? allItems : activeData ? buildWorkItems(activeData.repairs, activeData.maintenances, activeData.installations) : [];
  const dispatchCount = activeItems.filter((item) => !isClosed(item.status) && item.reviewStatus !== 'PENDING').length;
  const unassignedCount = activeItems.filter((item) => !workItemEngineers(item).length && !isClosed(item.status) && item.reviewStatus !== 'PENDING').length;
  const pendingReviewCount = activeItems.filter((item) => item.reviewStatus === 'PENDING').length;
  const workPageCount = Math.max(1, Math.ceil(items.length / workPageSize));
  const visibleWorkItems = items.slice((workPage - 1) * workPageSize, workPage * workPageSize);
  useEffect(() => {
    setWorkPage((current) => Math.min(current, workPageCount));
  }, [workPageCount]);
  const groupedItems = useMemo(
    () => groupWorkItems(visibleWorkItems, workArea === 'approval' ? 'review' : 'all'),
    [visibleWorkItems, workArea],
  );
  const engineerLoads = useMemo(
    () => workArea === 'dispatch' ? buildEngineerLoads(engineers, allItems) : [],
    [allItems, engineers, workArea],
  );
  const busiestEngineerCount = Math.max(engineerLoads[0]?.active ?? 0, 1);

  return (
    <PageFrame>
      <div className="dispatch-page">
      <header className="dispatch-header flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <PageTitle eyebrow="TRUNG TÂM VẬN HÀNH" title="Điều phối & duyệt" />
        </div>
        <Button
          className="secondary-button bg-white"
          disabled={refreshing}
          onClick={() => {
            setFormError('');
            setSuccess('');
            void pendingMachinesQuery.refetch();
            if (workArea !== 'machines') {
              void workAssignmentsQuery.refetch();
              void engineersQuery.refetch();
            }
          }}
          type="button"
          variant="outline"
        >
          {refreshing ? <Loader2 className="spin-icon" size={17} /> : <RefreshCw size={17} />}
          Làm mới dữ liệu
        </Button>
      </header>

      {error ? <Notice message={error} /> : null}
      {success ? <Notice message={success} /> : null}

      <section aria-label="Khu vực công việc" className="dispatch-modes grid gap-3">
        <Button aria-pressed={workArea === 'dispatch'} className={`dispatch-mode-card h-auto min-h-[84px] justify-start gap-3 rounded-xl border p-4 text-left shadow-none ${workArea === 'dispatch' ? 'is-selected' : ''}`} onClick={() => { setWorkArea('dispatch'); setEngineerFilter(''); }} type="button" variant="outline">
          <span className="dispatch-mode-icon"><Wrench size={19} /></span>
          <span className="grid min-w-0 flex-1 gap-1"><strong>Điều phối & tải kỹ sư</strong><span>{activeData ? `${unassignedCount} chưa phân công · ${dispatchCount} việc đang mở` : 'Công việc đang mở'}</span></span>
          <span className="dispatch-mode-count">{activeData ? dispatchCount : '—'}</span>
        </Button>
        <Button aria-pressed={workArea === 'approval'} className={`dispatch-mode-card h-auto min-h-[84px] justify-start gap-3 rounded-xl border p-4 text-left shadow-none ${workArea === 'approval' ? 'is-selected' : ''}`} onClick={() => { setShowHistory(false); setWorkArea('approval'); setEngineerFilter(''); }} type="button" variant="outline">
          <span className="dispatch-mode-icon"><ClipboardCheck size={19} /></span>
          <span className="grid min-w-0 flex-1 gap-1"><strong>Duyệt phiếu kỹ thuật</strong><span>{activeData ? `${pendingReviewCount} chờ duyệt` : 'Chờ duyệt'}</span></span>
          <span className="dispatch-mode-count">{activeData ? pendingReviewCount : '—'}</span>
        </Button>
        <Button aria-pressed={workArea === 'machines'} className={`dispatch-mode-card h-auto min-h-[84px] justify-start gap-3 rounded-xl border p-4 text-left shadow-none ${workArea === 'machines' ? 'is-selected' : ''}`} onClick={() => { setWorkArea('machines'); setPendingMachinePage(1); }} type="button" variant="outline">
          <span className="dispatch-mode-icon"><PackageCheck size={19} /></span>
          <span className="grid min-w-0 flex-1 gap-1"><strong>Xác minh dữ liệu máy</strong><span>Hồ sơ máy chờ kiểm tra</span></span>
          <span className="dispatch-mode-count">{pendingMachinesResult ? pendingMachinesTotal.toLocaleString('vi-VN') : '—'}</span>
        </Button>
      </section>

      {workArea === 'machines' ? (
        <section aria-label="Xác minh dữ liệu thiết bị" className="dispatch-machine-workspace">
          <PendingMachineReviewPanel
            machines={pendingMachines}
            totalCount={pendingMachinesTotal}
            loading={pendingMachinesQuery.isLoading || pendingMachinesQuery.isFetching}
            error={pendingMachinesQuery.error instanceof Error ? pendingMachinesQuery.error.message : ''}
            page={pendingMachinePage}
            pageCount={pendingMachinePageCount}
            search={pendingMachineSearch}
            onSearchChange={setPendingMachineSearch}
            onPageChange={setPendingMachinePage}
            onRetry={() => void pendingMachinesQuery.refetch()}
          />
        </section>
      ) : (
        <section className={`dispatch-workspace ${workArea === 'approval' ? 'is-approval' : ''}`} id="work-assignment-list">
          <Card className="dispatch-queue-card min-w-0 overflow-hidden rounded-xl border-[#e5e1dc] bg-card shadow-none">
            <div className="grid gap-3 border-b border-[#e9e5e1] bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-semibold text-[#30383c]">{workArea === 'approval' ? history ? 'Phiếu đã hoàn thành' : 'Phiếu chờ duyệt' : 'Công việc đang mở'}</h2>
                {workArea === 'approval' && <button className="secondary-button" type="button" onClick={() => setShowHistory((value) => !value)}>
                  {history ? 'Về hàng chờ duyệt' : 'Xem lịch sử hoàn thành'}
                </button>}
                <Badge className="font-medium" variant="secondary">{loading ? 'Đang tải' : `${items.length} việc`}</Badge>
              </div>
              <div className={`dispatch-search-grid grid gap-2 ${workArea === 'dispatch' ? 'is-dispatch' : 'is-approval'}`}>
                <SearchField ariaLabel="Tìm phiếu và thiết bị" className="min-h-11" onChange={setQuery} onClear={() => setQuery('')} placeholder="Phiếu, máy, khách hàng" value={query} />
                <NativeSelect aria-label="Loại công việc" className="form-input h-11" onChange={(event) => setKindFilter(event.target.value as KindFilter)} value={kindFilter}>
                  <option value="all">Tất cả loại việc</option><option value="installation">Lắp đặt</option><option value="repair">Sửa chữa</option><option value="maintenance">Bảo trì</option>
                </NativeSelect>
                {workArea === 'dispatch' ? (
                  <NativeSelect aria-label="Lọc theo kỹ sư" className="form-input h-11" onChange={(event) => setEngineerFilter(event.target.value)} value={engineerFilter}>
                    <option value="">Tất cả kỹ sư</option><option value="__unassigned">Chưa phân công</option>
                    {engineers.map((engineer) => <option key={engineer.id} value={engineer.id}>{technicalUserName(engineer)}</option>)}
                  </NativeSelect>
                ) : null}
              </div>
            </div>
            <div className="grid">
              {loading ? <div className="flex min-h-32 items-center justify-center gap-2 p-6 text-sm text-muted-foreground"><Loader2 className="spin-icon" size={18} />Đang tải danh sách</div> : null}
              {!loading && !workAssignmentsQuery.isError && !items.length ? (
                <div className="grid min-h-40 place-items-center gap-2 p-6 text-center text-muted-foreground">
                  <UserCheck size={20} />
                  <strong className="text-sm text-foreground">{workArea === 'approval' ? history ? 'Chưa có phiếu hoàn thành' : 'Không còn phiếu chờ duyệt' : 'Không có công việc phù hợp'}</strong>
                </div>
              ) : null}
              {!loading ? groupedItems.map((group) => (
                <section className="dispatch-date-group border-b border-[#e7edef] last:border-b-0" key={group.key}>
                  <div className="dispatch-date-heading flex flex-wrap items-center justify-between gap-2 px-4 py-3"><h3 className="text-sm font-semibold">{group.title}</h3><Badge variant="outline">{group.items.length}</Badge></div>
                  {groupWorkItemsByDay(group.items).map((dayGroup) => (
                    <div className="border-t border-[#f0eeeb] first:border-t-0" key={dayGroup.key}>
                      <div className="flex items-center justify-between gap-2 bg-[#fcfbfa] px-4 py-2 text-xs text-[#68645f]"><h4 className="font-semibold">{dayGroup.title}</h4><span>{dayGroup.items.length} phiếu</span></div>
                      <div className="grid gap-2 p-3">{dayGroup.items.map((item) => (
                        <WorkDispatchRow assigningKey={assigningKey} assignmentByKey={assignmentByKey} assignmentDates={assignmentDatesByKey[item.key] ?? { startDate: '', endDate: '' }} engineers={engineers} item={item} key={item.key} onAssign={assignWork} onDateChange={(field, value) => setAssignmentDatesByKey((current) => ({ ...current, [item.key]: { ...(current[item.key] ?? { startDate: '', endDate: '' }), [field]: value } }))} onReview={reviewWork} onReviewNoteChange={(value) => setReviewNoteByKey((current) => ({ ...current, [item.key]: value }))} onSelectEngineer={(value) => setAssignmentByKey((current) => ({ ...current, [item.key]: value }))} reviewNote={reviewNoteByKey[item.key] ?? ''} reviewingKey={reviewingKey} />
                      ))}</div>
                    </div>
                  ))}
                </section>
              )) : null}
            </div>
            {!loading ? (
              <PaginationBar
                count={items.length}
                itemLabel="phiếu"
                onPageChange={setWorkPage}
                onPageSizeChange={(size) => { setWorkPageSize(size); setWorkPage(1); }}
                page={workPage}
                pageSize={workPageSize}
                pageSizeOptions={[20, 50, 100]}
                totalPages={workPageCount}
              />
            ) : null}
          </Card>
          {workArea === 'dispatch' ? (
            <Card className="dispatch-load-card min-w-0 rounded-xl border-[#e5e1dc] bg-card p-4 shadow-none">
              <div className="flex items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Phân bổ nguồn lực</p><h2 className="mt-1 text-base font-semibold">Tải công việc theo kỹ sư</h2></div><Badge variant="secondary">{engineersQuery.data ? engineerLoads.length : '—'} kỹ sư</Badge></div>
              <p className="mt-1 text-xs text-muted-foreground">Chọn kỹ sư để lọc danh sách công việc.</p>
              <div className="mt-3 grid gap-1.5">
                {engineerLoads.slice(0, 8).map((engineer) => (
                  <button aria-pressed={engineerFilter === engineer.id} className={`dispatch-engineer-load grid min-w-0 grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1.5 rounded-lg px-2.5 py-2 text-left hover:bg-muted/50 ${engineerFilter === engineer.id ? 'is-selected' : ''}`} key={engineer.id} onClick={() => setEngineerFilter((current) => current === engineer.id ? '' : engineer.id)} type="button">
                    <strong className="truncate text-xs font-semibold">{engineer.name}</strong><span className="text-xs tabular-nums">{engineer.active} đang mở</span>
                    <span className="col-span-2 h-1.5 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-[#8d1825]" style={{ width: `${Math.min(100, (engineer.active / busiestEngineerCount) * 100)}%` }} /></span>
                    <span className="col-span-2 text-[11px] text-muted-foreground">{engineer.review} chờ duyệt · {engineer.total} phiếu</span>
                  </button>
                ))}
              </div>
            </Card>
          ) : null}
        </section>
      )}
      </div>
    </PageFrame>
  );
}

function PendingMachineReviewPanel({ machines, totalCount, loading, error, page, pageCount, search, onSearchChange, onPageChange, onRetry }: {
  machines: ReviewMachine[];
  totalCount: number;
  loading: boolean;
  error: string;
  page: number;
  pageCount: number;
  search: string;
  onSearchChange: (value: string) => void;
  onPageChange: (page: number) => void;
  onRetry: () => void;
}) {
  return (
    <Card className="min-w-0 overflow-hidden rounded-xl border-[#e4e1dc] bg-card p-4 shadow-sm" id="pending-machine-review">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Hàng đợi xác minh</span>
          <h2 className="mt-1 text-lg font-semibold text-foreground">Máy cần kiểm tra</h2>
        </div>
        <Badge variant="secondary">{totalCount.toLocaleString('vi-VN')} máy chờ</Badge>
      </div>

      <SearchField ariaLabel="Tìm máy cần kiểm tra" className="mt-4 w-full max-w-xl" onChange={onSearchChange} onClear={() => onSearchChange('')} placeholder="Tìm serial, mã máy, model, khách hàng" value={search} />

      {error ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#f4c7c3] bg-white px-3 py-2.5 text-sm text-[#b42318]" role="alert">
          <span>{error}</span>
          <button className="secondary-button compact" disabled={loading} onClick={onRetry} type="button">Thử lại</button>
        </div>
      ) : null}

      <div className="pending-machine-grid mt-4 grid min-w-0 gap-3">
        {machines.map((machine) => {
          const gaps = machineReviewGaps(machine);
          const customerName = machine.customer?.name || machine.customer?.hospitalName;
          return (
            <article className="pending-machine-card grid min-w-0 content-start gap-3 overflow-hidden rounded-lg border border-border bg-background p-3" key={machine.id}>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-[#9b5a17]">
                  <span>{machine.createdSource === 'ENGINEER' ? 'Kỹ sư tạo' : machine.createdSource || 'Chờ xác minh'}</span>
                  {machine.createdAt ? <span>{formatDate(machine.createdAt)}</span> : null}
                </div>
                <h3 className="mt-1 break-words text-sm font-semibold leading-snug text-[#1f1f1f]">{machine.serialNumber}</h3>
                <p className="mt-1 break-words text-xs leading-5 text-[#666666]">
                  {[machine.machineCode, machine.modelName, customerName, machine.customer?.province].filter(Boolean).join(' - ') || 'Chưa có thông tin khách hàng'}
                </p>
              </div>
              {gaps.length ? (
                <div className="flex flex-wrap gap-1.5">
                  {gaps.slice(0, 3).map((gap) => (
                    <span className="rounded-full bg-[#fff8ed] px-2 py-1 text-[11px] font-semibold text-[#9b5a17]" key={gap}>{gap}</span>
                  ))}
                  {gaps.length > 3 ? <span className="rounded-full bg-[#f4f4f5] px-2 py-1 text-[11px] font-semibold text-[#666666]">+{gaps.length - 3}</span> : null}
                </div>
              ) : (
                <span className="rounded-full bg-[#eefaf3] px-2 py-1 text-[11px] font-semibold text-[#177245]">Đủ thông tin chính</span>
              )}
              <div className="flex min-w-0 flex-wrap gap-2 border-t border-border pt-3 [&>*]:max-w-full [&>*]:min-w-0">
                <Button asChild size="sm">
                  <Link to={`/technical-machines/${machine.id}`}>
                  <Eye size={15} />
                  Mở hồ sơ
                  </Link>
                </Button>
                <Button asChild size="sm" variant="outline">
                  <Link to={`/technical-machines/${machine.id}/edit`}>
                  <ClipboardCheck size={15} />
                  Xác minh
                  </Link>
                </Button>
              </div>
            </article>
          );
        })}
        {loading && !machines.length ? (
          <div className="flex items-center justify-center gap-2 rounded-2xl border border-dashed border-[#efd8a8] bg-white/70 px-3 py-4 text-sm text-[#9b5a17]"><Loader2 className="h-4 w-4 animate-spin" />Đang tải danh sách máy...</div>
        ) : null}
        {!error && !loading && !machines.length ? (
          <div className="col-span-full rounded-lg border border-dashed border-border bg-muted/30 px-3 py-8 text-center text-sm text-muted-foreground">
            Không có máy nào đang chờ xác minh.
          </div>
        ) : null}
        {totalCount > machines.length ? (
          <p className="col-span-full text-xs text-muted-foreground">
            Đang hiển thị {machines.length} trong {totalCount} máy chờ duyệt.
          </p>
        ) : null}
        {pageCount > 1 ? (
          <div className="col-span-full flex items-center justify-between gap-2 border-t border-border pt-3">
            <Button variant="outline" size="sm" disabled={page <= 1 || loading} onClick={() => onPageChange(page - 1)} type="button">Trước</Button>
            <span className="text-xs font-medium text-muted-foreground">Trang {page}/{pageCount}</span>
            <Button variant="outline" size="sm" disabled={page >= pageCount || loading} onClick={() => onPageChange(page + 1)} type="button">Sau</Button>
          </div>
        ) : null}
      </div>
    </Card>
  );
}

const metaClass = 'flex flex-wrap items-center gap-[7px] text-[13px] text-[#666666] [&>span]:[overflow-wrap:anywhere]';

function WorkDispatchRow({
  assigningKey,
  assignmentByKey,
  assignmentDates,
  engineers,
  item,
  onAssign,
  onDateChange,
  onReview,
  onReviewNoteChange,
  onSelectEngineer,
  reviewNote,
  reviewingKey,
}: {
  assigningKey: string;
  assignmentByKey: Record<string, string>;
  assignmentDates: AssignmentDates;
  engineers: ApiUser[];
  item: WorkItem;
  onAssign: (item: WorkItem) => void;
  onDateChange: (field: keyof AssignmentDates, value: string) => void;
  onReview: (item: WorkItem, status: Extract<WorkReviewStatus, 'APPROVED' | 'NEEDS_REVISION'>) => void;
  onReviewNoteChange: (value: string) => void;
  onSelectEngineer: (value: string) => void;
  reviewNote: string;
  reviewingKey: string;
}) {
  const [previewOpen, setPreviewOpen] = useState(false);
  const closed = isClosed(item.status);
  const pendingReview = item.reviewStatus === 'PENDING';
  const deleteRequest = isDeleteRequest(item);
  const lockedAssignment = closed || pendingReview;
  const workflowTone = workTone(item);
  const workflowLabel = closed ? 'Hoàn tất' : deleteRequest ? 'Chờ phê duyệt yêu cầu xóa' : pendingReview ? 'Chờ phê duyệt' : 'Đang xử lý';

  return (
    <article className={`dispatch-work-row ${pendingReview ? 'dispatch-review-row' : ''} grid min-w-0 items-start gap-3 rounded-lg border p-3 transition-colors hover:shadow-sm ${pendingReview
      ? 'grid-cols-[42px_minmax(0,1fr)]'
      : '[grid-template-columns:42px_minmax(0,1fr)] min-[821px]:[grid-template-columns:42px_minmax(0,1fr)_minmax(220px,300px)] min-[1181px]:[grid-template-columns:42px_minmax(0,1fr)_minmax(130px,190px)_minmax(220px,280px)]'
    } ${pendingReview ? 'border-[#e6c5c8] bg-[#fffafa]' : 'border-border bg-card'} ${workRowClass(workflowTone)}`}>
      <div className={kindIconClass(item.kind)}>{kindIcon(item.kind)}</div>
      <div className="grid min-w-0 gap-[7px]">
        <div className={metaClass}>
          <span>{kindLabel(item.kind)}</span>
          <button type="button" aria-label={`Xem chi tiết ${item.code}`} className="inline-flex items-center gap-1 font-semibold text-primary [overflow-wrap:anywhere] hover:underline" onClick={() => setPreviewOpen(true)}>
            <Eye size={14} />{item.code}
          </button>
          {previewOpen && <TicketPreviewModal item={item} onClose={() => setPreviewOpen(false)} />}
          {item.date ? <span>{formatDate(item.date)}</span> : null}
          {item.createdBy?.fullName ? <span>Người tạo: {item.createdBy.fullName}</span> : null}
        </div>
        <h2 className="[overflow-wrap:anywhere] text-[17px] font-semibold text-[#1f1f1f]">{item.title}</h2>
        <div className={metaClass}>
          <span>{machineText(item)}</span>
          <span>{customerText(item)}</span>
        </div>
      </div>
      <div className={`${pendingReview ? 'col-start-2 flex min-w-0 flex-wrap items-center gap-2' : 'col-span-full grid min-w-0 justify-items-start gap-2 min-[821px]:col-start-2 min-[821px]:col-span-1 min-[1181px]:col-auto'}`}>
        {actionLabel(item) ? (
          <span className={badgeClass(actionTone(item))}>
            <span className={badgeDotClass(actionTone(item))} />
            {actionLabel(item)}
          </span>
        ) : null}
        <span className={badgeClass(statusTone(item.status, item.reviewStatus))}>
          <span className={badgeDotClass(statusTone(item.status, item.reviewStatus))} />
          {statusLabel(item.status)}
        </span>
        {item.reviewStatus && item.reviewStatus !== 'NOT_REQUIRED' ? (
          <span className={badgeClass(reviewStatusTone(item.reviewStatus))}>
            <span className={badgeDotClass(reviewStatusTone(item.reviewStatus))} />
            {reviewStatusLabel(item.reviewStatus)}
          </span>
        ) : null}
        <span className="[overflow-wrap:anywhere] text-[13px] font-semibold text-[#333333]">
          {workItemEngineers(item).map((engineer) => engineer.fullName || engineer.email).filter(Boolean).join(', ') || 'Chưa có kỹ sư'}
        </span>
      </div>
      <div className={`${pendingReview ? 'col-span-full grid min-w-0 gap-3' : 'col-span-full grid gap-2.5 min-[821px]:col-start-3 min-[821px]:col-span-1 min-[821px]:row-span-2 min-[821px]:row-start-1 min-[1181px]:col-auto min-[1181px]:row-auto'}`}>
        {pendingReview ? null : lockedAssignment ? (
          <div className={`grid gap-2 rounded-2xl border px-3 py-3 ${closed ? 'border-[#c9ead6] bg-[#eefaf3]' : 'border-[#efd8a8] bg-[#fff8ed]'}`}>
            <div className="flex items-center gap-2">
              <span className={`inline-flex h-7 w-7 items-center justify-center rounded-full bg-white ${closed ? 'text-[#177245]' : 'text-[#9b5a17]'}`}>
                {closed ? <CheckCircle2 size={15} /> : <Archive size={15} />}
              </span>
              <div className="min-w-0">
                <p className={`text-sm font-semibold ${closed ? 'text-[#177245]' : 'text-[#9b5a17]'}`}>{workflowLabel}</p>
                <p className="text-[11px] leading-4 text-[#7b7b7b]">
                  {closed ? 'Đã khóa thao tác' : deleteRequest ? 'Đang chờ quản trị viên phê duyệt yêu cầu xóa' : 'Đang chờ phê duyệt hồ sơ kỹ thuật'}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <span className={`inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold ${closed ? 'text-[#177245]' : 'text-[#9b5a17]'}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${closed ? 'bg-[#12b76a]' : 'bg-[#f79009]'}`} />
                {workflowLabel}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-[#666666]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#8a8a8a]" />
                {closed ? 'Khoá phân công' : 'Tạm khoá'}
              </span>
            </div>
          </div>
        ) : (
          <div className="grid min-w-0 gap-2">
            <DateInput className="grid min-w-0 gap-1 text-xs font-semibold text-[#4e4945]" label={workStartDateLabel(item.kind)} onChange={(value) => onDateChange('startDate', value)} value={assignmentDates.startDate} />
            <DateInput className="grid min-w-0 gap-1 text-xs font-semibold text-[#4e4945]" label={workEndDateLabel(item.kind)} onChange={(value) => onDateChange('endDate', value)} value={assignmentDates.endDate} />
            <NativeSelect
              aria-label={`Chọn kỹ sư cho ${item.code}`}
              className="form-input h-10 min-w-0"
              onChange={(event) => onSelectEngineer(event.target.value)}
              value={assignmentByKey[item.key] ?? ''}
            >
              <option value="">Chọn kỹ sư</option>
              {engineers.map((engineer) => (
                <option key={engineer.id} value={engineer.id}>
                  {technicalUserName(engineer)}
                </option>
              ))}
            </NativeSelect>
            <Button
              className="primary-button w-full min-[561px]:w-auto min-[821px]:w-full min-[1181px]:w-auto"
              disabled={!engineers.some((engineer) => engineer.id === assignmentByKey[item.key]) || assigningKey === item.key}
              onClick={() => onAssign(item)}
              type="button"
              variant="default"
            >
              {assigningKey === item.key ? <Loader2 className="spin-icon" size={16} /> : <UserCheck size={16} />}
              Phân công
            </Button>
          </div>
        )}
        {pendingReview ? (
          <div className="col-span-full grid min-w-0 gap-3 rounded-2xl border border-[#e4e4e7] bg-[#fafafa] p-3 min-[900px]:grid-cols-2">
            <ReviewAttachmentsPanel item={item} />
            <QualityReviewChecklist item={item} />
            <Textarea
              className="form-input min-h-16 min-[900px]:col-span-2"
              onChange={(event) => onReviewNoteChange(event.target.value)}
              placeholder={deleteRequest ? 'Ghi chú nếu không duyệt xóa' : 'Ghi chú nếu trả kỹ sư bổ sung'}
              value={reviewNote}
            />
            <div className="flex flex-wrap justify-end gap-2 min-[900px]:col-span-2">
              <Button className="secondary-button" disabled={reviewingKey === item.key} onClick={() => onReview(item, 'NEEDS_REVISION')} type="button" variant="outline">
                {deleteRequest ? 'Từ chối yêu cầu xóa' : 'Yêu cầu bổ sung'}
              </Button>
              <Button className="primary-button" disabled={reviewingKey === item.key} onClick={() => onReview(item, 'APPROVED')} type="button" variant="default">
                {reviewingKey === item.key ? 'Đang lưu' : deleteRequest ? 'Phê duyệt xóa' : 'Phê duyệt hồ sơ'}
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </article>
  );
}

function QualityReviewChecklist({ item }: { item: WorkItem }) {
  const scope = item.kind === 'installation' ? 'installation' : item.kind === 'maintenance' ? 'maintenance' : 'repair';
  const checks = checklistForCategory(item.machine?.productCategory || item.machine?.modelName || item.title, 'review');

  return (
    <div className="grid gap-2 rounded-lg border border-[#dbe5ef] bg-white p-3">
      <div>
        <strong className="text-sm text-[#1f1f1f]">Điểm cần kiểm tra trước khi xác nhận</strong>
      </div>
      <div className="grid gap-1.5">
        {checks.map((check) => (
          <label className="flex items-start gap-2 rounded-md bg-[#fafafa] px-2.5 py-2 text-xs leading-5 text-[#333333]" key={`${scope}-${check}`}>
            <input className="mt-1" type="checkbox" />
            <span>{check}</span>
          </label>
        ))}
      </div>
    </div>
  );
}

function ReviewAttachmentsPanel({ item }: { item: WorkItem }) {
  const entityType = attachmentEntityType(item.kind);
  const panel = useRef<HTMLDivElement>(null);
  const [nearViewport, setNearViewport] = useState(() => typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (nearViewport || !panel.current) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) setNearViewport(true);
    }, { rootMargin: '600px 0px' });
    observer.observe(panel.current);
    return () => observer.disconnect();
  }, [nearViewport]);
  const attachmentsQuery = useQuery({
    enabled: nearViewport && item.reviewStatus === 'PENDING',
    queryKey: ['review-attachments', entityType, item.id],
    queryFn: async ({ signal }) => {
      const result = await apiFetch<Paginated<ReviewAttachment>>(`/attachments?entityType=${entityType}&entityId=${item.id}&limit=100`, { signal });
      return result.data ?? [];
    },
  });
  const attachments = attachmentsQuery.data ?? [];

  return (
    <div ref={panel} className="grid gap-2 rounded-lg border border-[#dbe5ef] bg-white p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <strong className="text-sm text-[#1f1f1f]">Ảnh và tài liệu kỹ sư đã tải lên</strong>
        </div>
        <span className="rounded-full bg-[#f4f4f5] px-2.5 py-1 text-xs font-semibold text-[#18181b]">
          {attachmentsQuery.data ? attachments.length : '—'}
        </span>
      </div>

      {attachmentsQuery.isError && (
        <button type="button" className="secondary-button" onClick={() => void attachmentsQuery.refetch()}>
          Tải lại tài liệu
        </button>
      )}
      {attachmentsQuery.isLoading ? (
        <div className="flex min-h-14 items-center gap-2 rounded-lg border border-dashed border-[#d6d6d6] bg-[#fafafa] p-3 text-sm text-[#666666]">
          <Loader2 className="spin-icon" size={16} />
          Đang tải tài liệu...
        </div>
      ) : null}

      {!attachmentsQuery.isLoading && attachments.length ? (
        <div className="grid gap-2">
          {attachments.map((attachment) => (
            <article className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-lg border border-[#eeeeee] bg-[#fafafa] p-2.5" key={attachment.id}>
              <div className="min-w-0">
                <span className="text-[11px] font-semibold text-[#666666]">{attachment.type}</span>
                <strong className="mt-0.5 block truncate text-sm text-[#1f1f1f]">{attachment.title || attachment.originalName}</strong>
                <small className="block truncate text-xs text-[#666666]">
                  {[attachment.originalName, formatAttachmentSize(attachment.size), attachment.uploadedBy?.fullName || attachment.uploadedBy?.email].filter(Boolean).join(' - ')}
                </small>
              </div>
              <div className="flex gap-2">
                <button className="secondary-button compact" onClick={() => void viewReviewAttachment(attachment)} type="button">
                  Xem
                </button>
                <button className="secondary-button compact" onClick={() => void downloadReviewAttachment(attachment)} type="button">
                  Tải
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : null}

      {attachmentsQuery.data && !attachments.length ? (
        <div className="rounded-lg border border-dashed border-[#e4e4e7] bg-[#fafafa] px-3 py-3 text-sm text-[#666666]">
          Chưa có ảnh hoặc tài liệu đính kèm cho phiếu này.
        </div>
      ) : null}
    </div>
  );
}

function groupWorkItems(items: WorkItem[], filter: WorkFilter) {
  const groups = [
    {
      key: 'review',
      title: 'Chờ phê duyệt hồ sơ',
      items: items.filter((item) => item.reviewStatus === 'PENDING').sort(compareWorkItemsByDateDesc),
    },
    {
      key: 'unassigned',
      title: 'Chưa phân kỹ sư',
      items: items.filter((item) => !workItemEngineers(item).length).sort(compareWorkItemsByDateDesc),
    },
    {
      key: 'active',
      title: 'Đang thực hiện',
      items: items.filter((item) => workItemEngineers(item).length > 0 && item.reviewStatus !== 'PENDING' && !isClosed(item.status)).sort(compareWorkItemsByDateDesc),
    },
    {
      key: 'closed',
      title: 'Đã hoàn thành · xem lại',
      items: items.filter((item) => item.reviewStatus !== 'PENDING' && isCompleted(item.status)).sort(compareWorkItemsByDateDesc),
    },
  ];

  const visibleGroups =
    filter === 'review'
      ? groups.filter((group) => ['review', 'closed'].includes(group.key) && group.items.length)
      : filter === 'unassigned'
        ? groups.filter((group) => group.key === 'unassigned' && group.items.length)
        : filter === 'active'
          ? groups.filter((group) => group.key === 'active' && group.items.length)
          : filter === 'closed'
            ? groups.filter((group) => group.key === 'closed' && group.items.length)
          : filter === 'action'
            ? groups.filter((group) => ['review', 'unassigned'].includes(group.key) && group.items.length)
            : groups.filter((group) => group.items.length);

  return visibleGroups;
}

function groupWorkItemsByDay(items: WorkItem[]) {
  const groups = new Map<string, WorkItem[]>();
  for (const item of items) {
    const key = item.date ? dateInputValue(item.date) : 'unknown';
    const groupItems = groups.get(key) ?? [];
    groupItems.push(item);
    groups.set(key, groupItems);
  }

  return [...groups.entries()]
    .sort(([first], [second]) => first === 'unknown' ? 1 : second === 'unknown' ? -1 : second.localeCompare(first))
    .map(([key, dayItems]) => ({
      key,
      title: key === 'unknown' ? 'Chưa có ngày' : formatDate(key),
      items: dayItems,
    }));
}

function compareWorkItemsByDateDesc(left: WorkItem, right: WorkItem) {
  return dateRank(right) - dateRank(left) || left.code.localeCompare(right.code);
}

function buildWorkItems(repairs: RepairAssignment[], maintenances: MaintenanceAssignment[], installations: InstallationAssignment[]) {
  return [
    ...repairs.map((item) => ({
      key: `repair:${item.id}`,
      id: item.id,
      kind: 'repair' as const,
      code: item.code,
      title: item.title,
      status: item.status,
      date: item.reportedAt,
      startDate: item.scheduledDate,
      endDate: item.completedAt,
      engineer: item.engineer,
      engineers: getAssignedEngineers(item.assignments, item.engineer),
      createdBy: item.createdBy,
      machine: item.machine,
      customer: item.machine?.customer,
      reviewStatus: item.reviewStatus,
      reviewNote: item.reviewNote,
    })),
    ...maintenances.map((item) => ({
      key: `maintenance:${item.id}`,
      id: item.id,
      kind: 'maintenance' as const,
      code: item.code,
      title: item.title,
      status: item.status,
      date: item.scheduledDate,
      startDate: item.scheduledDate,
      endDate: item.completedAt,
      engineer: item.engineer,
      engineers: getAssignedEngineers(item.assignments, item.engineer),
      machine: item.machine,
      customer: item.machine?.customer,
      reviewStatus: item.reviewStatus,
      reviewNote: item.reviewNote,
    })),
    ...installations.map((item) => ({
      key: `installation:${item.id}`,
      id: item.id,
      kind: 'installation' as const,
      code: item.code,
      title: installationTitle(item),
      status: item.status,
      date: item.installedAt,
      startDate: item.installedAt,
      endDate: item.completedAt,
      engineer: item.installedBy,
      engineers: getAssignedEngineers(item.assignments, item.installedBy),
      machine: item.machine,
      customer: item.customer ?? item.machine?.customer,
      reviewStatus: item.reviewStatus,
      reviewNote: item.reviewNote,
    })),
  ] satisfies WorkItem[];
}

function getAssignedEngineers(assignments: Array<{ engineer: ApiUser }> | undefined, fallback?: ApiUser | null) {
  const engineers = assignments?.map((assignment) => assignment.engineer).filter((engineer) => Boolean(engineer?.id)) ?? [];
  if (!engineers.length && fallback?.id) engineers.push(fallback);
  return [...new Map(engineers.map((engineer) => [engineer.id, engineer])).values()];
}

function workItemEngineers(item: WorkItem) {
  return item.engineers?.length ? item.engineers : item.engineer?.id ? [item.engineer] : [];
}

function buildEngineerLoads(engineers: ApiUser[], items: WorkItem[]) {
  const loads = new Map(engineers.map((engineer) => [engineer.id, {
    id: engineer.id,
    name: technicalUserName(engineer),
    total: 0,
    active: 0,
    review: 0,
  }]));
  for (const item of items) {
    for (const assigned of workItemEngineers(item)) {
      const load = loads.get(assigned.id);
      if (!load) continue;
      load.total += 1;
      if (!isClosed(item.status)) load.active += 1;
      if (item.reviewStatus === 'PENDING') load.review += 1;
    }
  }
  return Array.from(loads.values())
    .sort((left, right) => right.active - left.active || right.review - left.review || left.name.localeCompare(right.name));
}

function urgencyRank(item: WorkItem) {
  const slaState = slaStateForItem(item);
  if (slaState === 'overdue') return 0;
  if (item.reviewStatus === 'PENDING') return 1;
  if (!workItemEngineers(item).length) return 2;
  if (slaState === 'due-soon') return 3;
  if (item.status === 'WAITING_PARTS') return 4;
  if (!isClosed(item.status)) return 5;
  return 6;
}

function dateRank(item: WorkItem) {
  if (!item.date) return 0;
  const date = new Date(item.date);
  return Number.isNaN(date.getTime()) ? 0 : date.getTime();
}

function actionLabel(item: WorkItem) {
  const slaState = slaStateForItem(item);
  if (slaState === 'overdue') return 'Quá hạn xử lý';
  if (slaState === 'due-soon') return 'Sắp đến hạn';
  if (isDeleteRequest(item)) return 'Cần duyệt xóa phiếu';
  if (item.reviewStatus === 'PENDING') return 'Cần xác nhận báo cáo';
  if (item.reviewStatus === 'APPROVED' && isClosed(item.status)) return 'Đã hoàn tất';
  if (item.reviewStatus === 'APPROVED') return 'Đã phê duyệt';
  if (!workItemEngineers(item).length) return 'Cần phân công';
  if (!isClosed(item.status)) return 'Đang theo dõi';
  return '';
}

function actionTone(item: WorkItem): Tone {
  const slaState = slaStateForItem(item);
  if (slaState === 'overdue') return 'danger';
  if (slaState === 'due-soon') return 'warn';
  if (isDeleteRequest(item)) return 'danger';
  if (item.reviewStatus === 'PENDING') return 'warn';
  if (item.reviewStatus === 'APPROVED') return 'good';
  if (!workItemEngineers(item).length) return 'danger';
  if (!isClosed(item.status)) return 'neutral';
  return 'good';
}

function kindIconClass(kind: WorkKind) {
  const base = 'flex h-[42px] w-[42px] items-center justify-center rounded-lg border';
  const tones: Record<WorkKind, string> = {
    repair: 'border-[#e4e4e7] bg-[#f4f4f5] text-[#18181b]',
    maintenance: 'border-[#b9e8ca] bg-[#eefaf3] text-[#177245]',
    installation: 'border-[#e4e4e7] bg-[#f4f4f5] text-[#18181b]',
  };
  return `${base} ${tones[kind]}`;
}

function badgeClass(tone: Tone) {
  const base = 'inline-flex min-h-7 items-center gap-[7px] whitespace-nowrap rounded-full border px-2.5 py-[7px] text-xs font-medium';
  const tones: Record<Tone, string> = {
    good: 'border-[#b9e8ca] bg-[#eefaf3] text-[#177245]',
    warn: 'border-[#efd8a8] bg-[#fff8ed] text-[#9b5a17]',
    danger: 'border-[#fecdd3] bg-[#fff1f3] text-[#b5121b]',
    neutral: 'border-[#e5e5e5] bg-[#f4f7fb] text-[#333333]',
  };
  return `${base} ${tones[tone]}`;
}

function badgeDotClass(tone: Tone) {
  const tones: Record<Tone, string> = {
    good: 'bg-[#12b76a]',
    warn: 'bg-[#f79009]',
    danger: 'bg-[#f04438]',
    neutral: 'bg-[#8a8a8a]',
  };
  return `h-[7px] w-[7px] rounded-full ${tones[tone]}`;
}

function unpack<T>(result: Paginated<T> | T[]) {
  return Array.isArray(result) ? result : result.data ?? [];
}

function withQueryParams(endpoint: string, params: Record<string, string>) {
  const [path, query = ''] = endpoint.split('?');
  const searchParams = new URLSearchParams(query);

  Object.entries(params).forEach(([key, value]) => {
    if (value) {
      searchParams.set(key, value);
    }
  });

  const queryString = searchParams.toString();
  return queryString ? `${path}?${queryString}` : path;
}

function buildAssignmentMap(repairs: RepairAssignment[], maintenances: MaintenanceAssignment[], installations: InstallationAssignment[] = []) {
  const map: Record<string, string> = {};

  repairs.forEach((item) => {
    const engineer = item.assignments?.[0]?.engineer ?? item.engineer;
    if (engineer?.id) map[`repair:${item.id}`] = engineer.id;
  });

  maintenances.forEach((item) => {
    const engineer = item.assignments?.[0]?.engineer ?? item.engineer;
    if (engineer?.id) map[`maintenance:${item.id}`] = engineer.id;
  });

  installations.forEach((item) => {
    const engineer = item.assignments?.[0]?.engineer ?? item.installedBy;
    if (engineer?.id) map[`installation:${item.id}`] = engineer.id;
  });

  return map;
}

function installationTitle(item: InstallationAssignment) {
  const deviceItems = item.installedDeviceItems?.filter((device) => device.itemName || device.model || device.serialNumber) ?? [];
  const firstDevice = deviceItems[0];
  const primaryName =
    firstDevice?.itemName ||
    item.machine?.modelName ||
    item.plannedMachineModel?.displayName ||
    item.plannedMachineModel?.name ||
    item.plannedModelName ||
    item.machine?.machineCode ||
    item.machine?.serialNumber ||
    item.code;
  const extraCount = Math.max(0, deviceItems.length - 1);
  return `Lắp đặt ${primaryName}${extraCount ? ` + ${extraCount} thiết bị` : ''}`;
}

function kindLabel(kind: WorkKind) {
  const labels: Record<WorkKind, string> = {
    repair: 'Sửa chữa',
    maintenance: 'Bảo trì',
    installation: 'Lắp đặt',
  };
  return labels[kind];
}

function kindIcon(kind: WorkKind) {
  if (kind === 'repair') return <Wrench size={19} />;
  if (kind === 'maintenance') return <ClipboardCheck size={19} />;
  return <PackageCheck size={19} />;
}

function statusLabel(value: string) {
  const labels: Record<string, string> = {
    PENDING: 'Chờ xử lý',
    ASSIGNED: 'Đã phân công',
    SCHEDULED: 'Đã lên lịch',
    IN_PROGRESS: 'Đang xử lý',
    WAITING_PARTS: 'Chờ linh kiện',
    COMPLETED: 'Hoàn thành',
    CANCELLED: 'Hủy',
    INSTALLED: 'Đã lắp đặt',
  };
  return labels[value] ?? value;
}

function statusTone(value: string, reviewStatus?: WorkReviewStatus | null): Tone {
  if (['COMPLETED', 'INSTALLED'].includes(value) || reviewStatus === 'APPROVED') return 'good';
  if (['CANCELLED', 'WAITING_PARTS'].includes(value)) return 'danger';
  if (['PENDING', 'ASSIGNED', 'SCHEDULED', 'IN_PROGRESS'].includes(value)) return 'warn';
  return 'neutral';
}

function workTone(item: WorkItem): Tone {
  if (slaStateForItem(item) === 'overdue') return 'danger';
  if (item.reviewStatus === 'PENDING') return 'warn';
  if (item.reviewStatus === 'APPROVED' || isClosed(item.status)) return 'good';
  if (!workItemEngineers(item).length) return 'danger';
  return 'neutral';
}

function workRowClass(tone: Tone) {
  const styles: Record<Tone, string> = {
    good: 'border-l-[#b9e8ca] bg-[linear-gradient(180deg,#ffffff,#fbfffd)]',
    warn: 'border-l-[#efd8a8] bg-[linear-gradient(180deg,#fffefc,#fffdf8)]',
    danger: 'border-l-[#fecdd3] bg-[linear-gradient(180deg,#ffffff,#fffdfb)]',
    neutral: 'border-l-transparent bg-white',
  };
  return `border-l-4 shadow-[0_1px_0_rgba(24,24,27,0.02)] ${styles[tone]}`;
}

function reviewStatusLabel(value?: WorkReviewStatus | null) {
  if (value === 'PENDING') return 'Chờ phê duyệt';
  if (value === 'APPROVED') return 'Đã phê duyệt';
  if (value === 'NEEDS_REVISION') return 'Cần kỹ sư bổ sung';
  return '';
}

function isDeleteRequest(item: WorkItem) {
  return hasDeleteRequestNote(item);
}

function reviewStatusTone(value?: WorkReviewStatus | null): Tone {
  if (value === 'APPROVED') return 'good';
  if (value === 'NEEDS_REVISION') return 'danger';
  if (value === 'PENDING') return 'warn';
  return 'neutral';
}

function slaStateForItem(item: WorkItem): 'overdue' | 'due-soon' | 'ok' {
  if (isClosed(item.status)) return 'ok';
  if (item.status === 'WAITING_PARTS') return 'ok';
  if (!item.date) return workItemEngineers(item).length ? 'ok' : 'due-soon';

  const ageDays = Math.max(0, Math.floor((Date.now() - dateRank(item)) / 86_400_000));
  const threshold = slaThresholdDays(item);
  if (ageDays > threshold) return 'overdue';
  if (ageDays >= Math.max(0, threshold - 1)) return 'due-soon';
  return 'ok';
}

function slaThresholdDays(item: WorkItem) {
  if (!workItemEngineers(item).length) return 1;
  if (item.kind === 'repair') return 3;
  if (item.kind === 'maintenance') return 1;
  return 2;
}

function machineReviewGaps(machine: ReviewMachine) {
  return [
    !machine.machineCode ? 'Thiếu mã máy' : '',
    !machine.manufacturer ? 'Thiếu hãng' : '',
    !machine.customer ? 'Chưa gắn khách hàng' : '',
    !machine.primaryEngineer && !machine.installedBy ? 'Chưa có kỹ sư phụ trách' : '',
    !machine.productCategory || machine.productCategory === 'OTHER' ? 'Chưa rõ loại thiết bị' : '',
  ].filter(Boolean);
}

function isClosed(status: string) {
  return ['COMPLETED', 'CANCELLED', 'INSTALLED'].includes(status);
}

function isCompleted(status: string) {
  return ['COMPLETED', 'INSTALLED'].includes(status);
}

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('vi-VN');
}

function dateInputValue(value?: string | null) {
  return value ? value.slice(0, 10) : '';
}

function workStartDateLabel(kind: WorkKind) {
  if (kind === 'repair') return 'Ngày dự kiến sửa chữa';
  if (kind === 'maintenance') return 'Ngày bảo trì';
  return 'Ngày lắp đặt';
}

function workEndDateLabel(kind: WorkKind) {
  if (kind === 'repair') return 'Ngày kết thúc sửa chữa';
  if (kind === 'maintenance') return 'Ngày kết thúc bảo trì';
  return 'Ngày kết thúc lắp đặt';
}

function machineText(item: WorkItem) {
  const machineCode = item.machine?.machineCode;
  const serialNumber = item.machine?.serialNumber;
  const modelName = item.machine?.modelName;
  return [machineCode, modelName, serialNumber ? `S/N ${serialNumber}` : ''].filter(Boolean).join(' - ') || 'Chưa gắn thiết bị';
}

function customerText(item: WorkItem) {
  const customer = item.customer ?? item.machine?.customer;
  return [customer?.name, customer?.province].filter(Boolean).join(' - ') || 'Chưa có khách hàng';
}

function attachmentEntityType(kind: WorkKind) {
  const entityTypes: Record<WorkKind, string> = {
    installation: 'MachineInstallation',
    maintenance: 'Maintenance',
    repair: 'Repair',
  };
  return entityTypes[kind];
}

function formatAttachmentSize(size: number) {
  if (!Number.isFinite(size)) return '';
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / 1024 / 1024).toFixed(1)} MB`;
}

async function downloadReviewAttachment(attachment: ReviewAttachment) {
  const token = getToken();
  const response = await fetch(`${getApiBaseUrl()}${attachment.url}`, {
    credentials: 'include',
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });

  if (!response.ok) {
    throw new Error('Không tải được tài liệu.');
  }

  const blob = await response.blob();
  const blobUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = blobUrl;
  anchor.download = attachment.originalName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(blobUrl);
}

async function viewReviewAttachment(attachment: ReviewAttachment) {
  const token = getToken();
  const response = await fetch(`${getApiBaseUrl()}${attachment.url}`, {
    credentials: 'include',
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });

  if (!response.ok) {
    throw new Error('Không mở được tài liệu.');
  }

  const blob = await response.blob();
  const blobUrl = URL.createObjectURL(blob);
  window.open(blobUrl, '_blank', 'noopener,noreferrer');
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
}
