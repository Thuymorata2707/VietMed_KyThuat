import { NativeSelect } from '@/components/ui/native-select';
import { Building2, ChevronRight, Loader2, MapPinned, RefreshCw, Search, X } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Paginated, apiFetch } from '../../api';
import { Notice } from '../../components/Notice';
import { PageFrame } from '../../components/PageFrame';
import { PageTitle } from '../../components/PageTitle';
import { queryKeys } from '../../lib/queryKeys';
import { useDebouncedValue } from '../../lib/useDebouncedValue';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { Input } from '../../components/ui/input';

type Branch = {
  id: string;
  code: string;
  name: string;
  _count?: { provinces: number };
};

type Province = {
  id: string;
  name: string;
  branchId?: string | null;
  branch?: Branch | null;
};

type Customer = {
  id: string;
  name: string;
  customerCode?: string | null;
  province?: string | null;
  phone?: string | null;
  _count?: { machines?: number };
};

type ProvinceCustomerCounts = {
  byProvinceId: Array<{ provinceId: string | null; count: number }>;
  byProvinceName: Array<{ province: string | null; count: number }>;
  byProvinceIdAndName: Array<{ provinceId: string | null; province: string | null; count: number }>;
};

export function AdminRegionsPage() {
  const queryClient = useQueryClient();
  const [selectedBranchId, setSelectedBranchId] = useState('');
  const [selectedProvinceId, setSelectedProvinceId] = useState('');
  const [customerSearch, setCustomerSearch] = useState('');
  const [customerPage, setCustomerPage] = useState(1);
  const [customerPageInput, setCustomerPageInput] = useState('1');
  const debouncedCustomerSearch = useDebouncedValue(customerSearch.trim(), 250);

  const branchesQuery = useQuery({
    queryKey: ['territories', 'branches'],
    queryFn: () => apiFetch<Branch[]>('/branches'),
  });
  const provincesQuery = useQuery({
    queryKey: ['territories', 'provinces'],
    queryFn: () => apiFetch<Province[]>('/provinces'),
  });

  const branches = branchesQuery.data ?? [];
  const provinces = provincesQuery.data ?? [];
  const selectedBranch = branches.find((branch) => branch.id === selectedBranchId) ?? null;
  const selectedProvince = provinces.find((province) => province.id === selectedProvinceId) ?? null;
  const branchProvinces = useMemo(
    () => provinces.filter((province) => province.branchId === selectedBranchId),
    [provinces, selectedBranchId],
  );
  const unassignedProvinces = provinces.filter((province) => !province.branchId);
  const provinceCustomerCountsQuery = useQuery({
    queryKey: ['territories', 'customer-counts'],
    queryFn: () => apiFetch<ProvinceCustomerCounts>('/customers/province-counts'),
  });
  const provinceCustomerCounts = useMemo(() => {
    const counts = new Map<string, number>();
    const byId = new Map((provinceCustomerCountsQuery.data?.byProvinceId ?? []).map(({ provinceId, count }) => [provinceId, count]));
    const byName = new Map((provinceCustomerCountsQuery.data?.byProvinceName ?? []).map(({ province, count }) => [province, count]));
    const overlap = new Map((provinceCustomerCountsQuery.data?.byProvinceIdAndName ?? []).map(({ provinceId, province, count }) => [`${provinceId}\u0000${province}`, count]));
    for (const province of provinces) {
      counts.set(province.id, (byId.get(province.id) ?? 0) + (byName.get(province.name) ?? 0) - (overlap.get(`${province.id}\u0000${province.name}`) ?? 0));
    }
    return counts;
  }, [provinceCustomerCountsQuery.data, provinces]);
  const customersQuery = useQuery({
    enabled: Boolean(selectedProvince),
    queryKey: [...queryKeys.regions.customers(selectedProvinceId), debouncedCustomerSearch, customerPage],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(customerPage), limit: '10', provinceId: selectedProvince!.id, province: selectedProvince!.name });
      if (debouncedCustomerSearch) params.set('search', debouncedCustomerSearch);
      return apiFetch<Paginated<Customer>>(`/customers?${params.toString()}`);
    },
  });

  useEffect(() => setCustomerPage(1), [selectedProvinceId, debouncedCustomerSearch]);
  useEffect(() => setCustomerPageInput(String(customerPage)), [customerPage]);

  function commitCustomerPage() {
    const totalPages = Math.max(1, customersQuery.data?.meta.totalPages ?? 1);
    const requestedPage = Number(customerPageInput);
    if (!Number.isFinite(requestedPage)) {
      setCustomerPageInput(String(customerPage));
      return;
    }
    setCustomerPage(Math.min(totalPages, Math.max(1, Math.trunc(requestedPage))));
  }

  const assignProvinceMutation = useMutation({
    mutationFn: ({ provinceId, branchId }: { provinceId: string; branchId: string | null }) =>
      apiFetch<Province>(`/provinces/${provinceId}/branch`, {
        method: 'PATCH',
        body: JSON.stringify({ branchId }),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['territories'] });
      await queryClient.invalidateQueries({ queryKey: ['customers'] });
    },
  });

  const error = [branchesQuery.error, provincesQuery.error, provinceCustomerCountsQuery.error, customersQuery.error, assignProvinceMutation.error]
    .find((value) => value instanceof Error);

  return (
    <PageFrame>
      <div className="grid gap-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <PageTitle eyebrow="Quản trị dữ liệu" title="Chi nhánh & địa bàn" />
          <Button
            variant="outline"
            disabled={branchesQuery.isFetching || provincesQuery.isFetching}
            onClick={() => void Promise.all([branchesQuery.refetch(), provincesQuery.refetch()])}
            type="button"
          >
            {branchesQuery.isFetching || provincesQuery.isFetching ? <Loader2 className="spin-icon" size={17} /> : <RefreshCw size={17} />}
            Làm mới
          </Button>
        </div>

        {error instanceof Error ? <Notice message={error.message} /> : null}

        <section className="grid gap-3">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-base font-semibold text-[#202124]">Chi nhánh VietMed</h2>
            <span className="text-sm text-[#667085]">{branches.length} chi nhánh</span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {branches.map((branch) => {
              const count = provinces.filter((province) => province.branchId === branch.id).length;
              const active = selectedBranchId === branch.id;
              return (
                <button
                  aria-pressed={active}
                  className={`flex min-h-24 items-center justify-between gap-4 rounded-lg border bg-card p-4 text-left transition ${active ? 'border-primary shadow-[inset_3px_0_0_hsl(var(--primary)),0_6px_18px_rgba(24,24,27,.06)]' : 'border-border hover:border-primary/30'}`}
                  key={branch.id}
                  onClick={() => {
                    setSelectedBranchId(branch.id);
                    setSelectedProvinceId('');
                  }}
                  type="button"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-primary/10 text-primary"><Building2 size={19} /></span>
                    <span className="min-w-0">
                      <strong className="block truncate text-base text-[#202124]">{branch.name}</strong>
                      <span className="mt-1 block text-sm text-[#667085]">{count} tỉnh/thành được giao</span>
                    </span>
                  </span>
                  <ChevronRight className="shrink-0 text-[#98a2b3]" size={18} />
                </button>
              );
            })}
          </div>
        </section>

        {selectedBranch ? (
          <Card className="grid gap-4 p-4 sm:p-5">
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#eef0f3] pb-4">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wide text-[#667085]">Địa bàn chi nhánh</span>
                <h2 className="mt-1 text-xl font-semibold text-[#202124]">{selectedBranch.name}</h2>
              </div>
              <label className="grid min-w-[230px] gap-1.5 text-sm font-medium text-[#344054]">
                Thêm tỉnh/thành vào chi nhánh
                <NativeSelect
                  className="min-h-10 rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
                  disabled={assignProvinceMutation.isPending || unassignedProvinces.length === 0}
                  onChange={(event) => {
                    if (event.target.value) assignProvinceMutation.mutate({ provinceId: event.target.value, branchId: selectedBranch.id });
                  }}
                  value=""
                >
                  <option value="">{unassignedProvinces.length ? 'Chọn tỉnh/thành chưa phân công' : 'Đã phân công hết tỉnh/thành'}</option>
                  {unassignedProvinces.map((province) => <option key={province.id} value={province.id}>{province.name}</option>)}
                </NativeSelect>
              </label>
            </div>

            <div className="grid gap-4 xl:grid-cols-[minmax(280px,0.85fr)_minmax(0,1.4fr)]">
              <div className="grid content-start gap-2">
                <h3 className="text-sm font-semibold text-[#344054]">Tỉnh/thành quản lý</h3>
                {!branchProvinces.length ? (
                  <p className="rounded-xl border border-dashed border-[#d0d5dd] p-4 text-sm text-[#667085]">Chưa phân công tỉnh/thành cho chi nhánh này.</p>
                ) : branchProvinces.map((province) => (
                  <div className="flex items-center gap-2" key={province.id}>
                    <button
                      aria-pressed={selectedProvinceId === province.id}
                      className={`flex min-h-11 min-w-0 flex-1 items-center justify-between gap-3 rounded-md border px-3 py-2 text-left text-sm transition ${selectedProvinceId === province.id ? 'border-primary bg-primary/5 font-semibold text-foreground' : 'border-border hover:bg-muted/50'}`}
                  onClick={() => {
                    setSelectedProvinceId(province.id);
                    setCustomerSearch('');
                    setCustomerPage(1);
                  }}
                      type="button"
                    >
                      <span className="flex min-w-0 items-center gap-2"><MapPinned className="shrink-0 text-[#667085]" size={16} /><span className="truncate">{province.name}</span></span>
                      <span className="shrink-0 rounded-full bg-[#eef2f6] px-2 py-0.5 text-xs font-semibold text-[#475467]">{provinceCustomerCountsQuery.isError ? '—' : provinceCustomerCounts.get(province.id) ?? '…'} khách</span>
                    </button>
                    <Button
                      variant="icon"
                      aria-label={`Bỏ phân công ${province.name} khỏi ${selectedBranch.name}`}
                      disabled={assignProvinceMutation.isPending}
                      onClick={() => assignProvinceMutation.mutate({ provinceId: province.id, branchId: null })}
                      type="button"
                    ><X aria-hidden="true" size={17} strokeWidth={2} /></Button>
                  </div>
                ))}
              </div>

              <div className="grid content-start gap-2 rounded-lg bg-muted/40 p-3 sm:p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[#344054]">Khách hàng{selectedProvince ? ` · ${selectedProvince.name}` : ''}</h3>
                  {selectedProvince ? <span className="text-xs text-[#667085]">{customersQuery.data?.meta.total ?? 0} khách hàng</span> : null}
                </div>
                {selectedProvince ? (
                  <label className="flex min-h-10 items-center gap-2 rounded-lg border border-[#d0d5dd] bg-white px-3 text-[#667085] focus-within:border-[#344054] focus-within:ring-2 focus-within:ring-[#344054]/10">
                    <Search aria-hidden="true" size={16} />
                    <Input
                      aria-label="Tìm khách hàng trong tỉnh/thành"
                      className="h-8 min-w-0 flex-1 border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
                      onChange={(event) => setCustomerSearch(event.target.value)}
                      placeholder="Tìm tên, mã hoặc số điện thoại"
                      type="search"
                      value={customerSearch}
                    />
                  </label>
                ) : null}
                {!selectedProvince ? <p className="py-8 text-center"><span className="rounded-md bg-[#eef2f6] px-2 py-1 text-xs font-semibold text-[#475467]">Chưa chọn khu vực</span></p> : null}
                {selectedProvince && customersQuery.isFetching ? <p className="py-8 text-center text-sm text-[#667085]">Đang tải khách hàng…</p> : null}
                {selectedProvince && !customersQuery.isFetching && !customersQuery.data?.meta.total ? <p className="py-8 text-center text-sm text-[#667085]">{debouncedCustomerSearch ? 'Không tìm thấy khách hàng phù hợp.' : 'Chưa có khách hàng thuộc tỉnh/thành này.'}</p> : null}
                {selectedProvince && !customersQuery.isFetching ? customersQuery.data?.data.map((customer) => (
                  <Link className="flex items-center justify-between gap-3 rounded-xl border border-[#eaecf0] bg-white p-3 transition hover:border-[#cbd5e1] hover:bg-[#fcfcfd] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#344054]" key={customer.id} to={`/customers/${customer.id}`}>
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Building2 className="shrink-0 text-[#667085]" size={17} />
                      <div className="min-w-0">
                        <strong className="block truncate text-sm text-[#202124]">{customer.name}</strong>
                        <span className="mt-0.5 block truncate text-xs text-[#667085]">{[customer.customerCode, customer.phone].filter(Boolean).join(' · ') || 'Chưa có thông tin liên hệ'}</span>
                      </div>
                    </div>
                    <span className="flex shrink-0 items-center gap-2 text-xs text-[#667085]">{customer._count?.machines ?? 0} máy <ChevronRight size={16} /></span>
                  </Link>
                )) : null}
                {selectedProvince && (customersQuery.data?.meta.totalPages ?? 0) > 1 ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-xs text-[#667085]">
                    <span>{customersQuery.data?.meta.total} khách hàng · Trang {customerPage}/{customersQuery.data?.meta.totalPages}</span>
                    <div className="flex items-center gap-1.5">
                      <Button size="sm" variant="outline" disabled={customersQuery.isFetching || customerPage <= 1} onClick={() => setCustomerPage((page) => Math.max(1, page - 1))} type="button">Trước</Button>
                      <label className="flex items-center gap-1.5">
                        Đi tới
                        <Input aria-label="Đi tới trang khách hàng trong tỉnh" className="h-8 w-14 px-2 text-center" max={customersQuery.data?.meta.totalPages ?? 1} min={1} onBlur={commitCustomerPage} onChange={(event) => setCustomerPageInput(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') commitCustomerPage(); }} type="number" value={customerPageInput} />
                      </label>
                      <Button size="sm" variant="outline" disabled={customersQuery.isFetching || customerPage >= (customersQuery.data?.meta.totalPages ?? 1)} onClick={() => setCustomerPage((page) => page + 1)} type="button">Sau</Button>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          </Card>
        ) : null}

        <Card className="grid gap-3 p-4 sm:p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#202124]">Chưa phân công chi nhánh</h2>
            </div>
            <span className="text-sm text-[#667085]">{unassignedProvinces.length} tỉnh/thành</span>
          </div>
          {unassignedProvinces.length ? (
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {unassignedProvinces.map((province) => (
                <div className="flex min-w-0 items-center justify-between gap-2 rounded-xl border border-[#eaecf0] px-3 py-2.5" key={province.id}>
                  <span className="truncate text-sm font-medium text-[#344054]">{province.name}</span>
                  <NativeSelect
                    aria-label={`Gán ${province.name} cho chi nhánh`}
                    className="max-w-[145px] rounded-lg border border-[#d0d5dd] bg-white px-2 py-1.5 text-xs"
                    disabled={assignProvinceMutation.isPending}
                    onChange={(event) => assignProvinceMutation.mutate({ provinceId: province.id, branchId: event.target.value || null })}
                    value=""
                  >
                    <option value="">Gán chi nhánh</option>
                    {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
                  </NativeSelect>
                </div>
              ))}
            </div>
          ) : <p className="text-sm text-[#667085]">Tất cả tỉnh/thành đã được phân công.</p>}
        </Card>
      </div>
    </PageFrame>
  );
}
