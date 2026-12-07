import { DataTable } from '@/components/DataTable';
import { PaginationBar, SearchField } from '@/components/DataListControls';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { ArrowDownWideNarrow, ArrowLeft, Boxes, ChevronDown, ClipboardPaste, Grid2X2, ImageOff, Layers3, List, Loader2, PackagePlus, Plus, RefreshCw, Save, Search, Trash2, Warehouse } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, FocusEvent, FormEvent, ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ApiUser, Paginated, apiFetch, apiFetchAllPages } from '../../api';
import { getRoleName } from '../../auth/roles';
import { MachineAccessoryEditor } from '../../components/MachineAccessoryEditor';
import { DateInput } from '../../components/DateInput';
import { Notice } from '../../components/Notice';
import { PageFrame } from '../../components/PageFrame';
import { PageTitle } from '../../components/PageTitle';
import { EquipmentAreaNav } from '../../components/EquipmentAreaNav';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { isEndoscopyMachineModel } from '../../config/endoscopyAccessories';
import { isUltrasoundMachineModel } from '../../config/ultrasoundProbes';
import { queryKeys } from '../../lib/queryKeys';
import {
  workFieldClass,
  workLabelClass,
} from '../../styles/workFormClasses';
import { machineDisplayName, machineModelOptionLabel } from '../../utils/machineDisplayName';
import { formatMachineAccessoriesText, parseMachineAccessoriesInput, serializeMachineAccessories } from '../../utils/machineAccessories';
import './catalog.css';

type ExpertiseGroup = 'IMAGING' | 'LAB_TESTING' | 'PHYSIOTHERAPY' | 'ICU';

type ProductIndustry = {
  id: string;
  code: string;
  name: string;
  expertiseGroup: ExpertiseGroup;
  status?: string;
};

type BusinessLine = {
  id: string;
  code: string;
  name: string;
  imageUrl?: string | null;
  manufacturer?: string | null;
  productCategory?: string | null;
  countryOfOrigin?: string | null;
  note?: string | null;
  productIndustry?: ProductIndustry | null;
};

type MachineModel = {
  id: string;
  code: string;
  name: string;
  displayName?: string | null;
  manufacturer?: string | null;
  countryOfOrigin?: string | null;
  productLine?: string | null;
  productCategory?: string | null;
  description?: string | null;
  note?: string | null;
  status?: 'ACTIVE' | 'INACTIVE';
  businessLine?: BusinessLine | null;
  components?: MachineComponent[];
};

type ModelEditDraft = {
  productIndustryId: string;
  businessLineId: string;
  code: string;
  name: string;
  displayName: string;
  manufacturer: string;
  countryOfOrigin: string;
  productCategory: string;
  productLine: string;
  description: string;
  note: string;
  status: 'ACTIVE' | 'INACTIVE';
};

type MachineModelDetail = MachineModel & {
  machines?: MachineItem[];
  inventorySummary?: Record<string, number>;
  warehouseQuantity?: number;
};

type MachineComponent = {
  id: string;
  code: string;
  name: string;
  accessories?: ComponentAccessory[];
  ComponentAccessory?: ComponentAccessory[];
};

type ComponentAccessory = {
  id: string;
  code: string;
  name: string;
  quantity?: number | null;
  requiresSerial?: boolean;
};

type ModelStock = {
  inStock: number;
  total: number;
};

type ModelIndustryGroupItem = {
  id: string;
  name: string;
  expertise?: string;
  models: MachineModel[];
};

type MachineItem = {
  id: string;
  machineModelId?: string | null;
  machineCode?: string | null;
  serialNumber: string;
  inventoryStatus?: string | null;
  status?: string | null;
  customer?: { id: string; name: string } | null;
  _count?: { accessories?: number };
};

type CatalogMachine = {
  id: string;
  machineModelId?: string | null;
  inventoryStatus?: string | null;
};

type MachineAccessory = {
  id: string;
  code?: string | null;
  name: string;
  quantity?: number | null;
  serialNumber?: string | null;
  note?: string | null;
  componentAccessory?: {
    name: string;
    component?: { name: string } | null;
  } | null;
};

type MachineDetail = MachineItem & {
  name?: string | null;
  modelName?: string | null;
  manufacturer?: string | null;
  productLine?: string | null;
  warehouseImportDate?: string | null;
  installDate?: string | null;
  warrantyStartDate?: string | null;
  warrantyEndDate?: string | null;
  accessories?: MachineAccessory[];
  machineModel?: MachineModel | null;
  businessLine?: BusinessLine | null;
};

type ProductForm = {
  machineModelId: string;
  machineRows: string;
  manufacturingDate: string;
  warehouseImportDate: string;
  accessoriesText: string;
};

type ProductMachineRow = {
  serialNumber: string;
  machineCode: string;
  name: string;
  accessoriesText: string;
};

type ProductCatalogOverview = {
  industries: ProductIndustry[];
  models: MachineModel[];
  stockByModel: Record<string, ModelStock>;
};

const allIndustriesKey = 'all';
const productCategoryOptions = [
  { label: 'Máy siêu âm', value: 'ULTRASOUND' },
  { label: 'Máy xét nghiệm', value: 'LAB_TESTING' },
  { label: 'Sinh hóa', value: 'BIOCHEMISTRY' },
  { label: 'Miễn dịch', value: 'IMMUNOLOGY' },
  { label: 'Huyết học', value: 'HEMATOLOGY' },
  { label: 'X-quang', value: 'X_RAY' },
  { label: 'Nội soi', value: 'ENDOSCOPY' },
  { label: 'Khác', value: 'OTHER' },
];

export function ProductCatalogPage({ user }: { user: ApiUser }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedIndustryId, setSelectedIndustryId] = useState(searchParams.get('industry') || allIndustriesKey);
  const [query, setQuery] = useState(searchParams.get('q') || '');
  const [statusFilter, setStatusFilter] = useState<'all' | 'ACTIVE' | 'INACTIVE'>('all');
  const [catalogView, setCatalogView] = useState<'grid' | 'table'>('grid');
  const [sortBy, setSortBy] = useState<'name' | 'machines' | 'stock'>('name');

  const role = getRoleName(user);
  const userExpertise = getExpertiseGroups(user);
  const canAddProduct = role === 'admin' || role === 'engineer';

  const catalogQuery = useQuery({
    queryKey: queryKeys.productCatalog.overview,
    queryFn: async (): Promise<ProductCatalogOverview> => {
      const [industryResult, nextModels, machines] = await Promise.all([
        apiFetch<Paginated<ProductIndustry>>('/product-industries?limit=100'),
        apiFetchAllPages<MachineModel>('/machine-models'),
        apiFetchAllPages<CatalogMachine>('/machines'),
      ]);

      return {
        industries: industryResult.data ?? [],
        models: nextModels,
        stockByModel: buildStockByModel(nextModels, machines),
      };
    },
  });

  const industries = catalogQuery.data?.industries ?? [];
  const models = catalogQuery.data?.models ?? [];
  const stockByModel = catalogQuery.data?.stockByModel ?? {};
  const loading = catalogQuery.isLoading || catalogQuery.isFetching;
  const error = catalogQuery.error instanceof Error ? catalogQuery.error.message : '';

  const visibleIndustries = useMemo(() => {
    if (role !== 'engineer' || !userExpertise.length) return industries;
    return industries.filter((industry) => userExpertise.includes(industry.expertiseGroup));
  }, [industries, role, userExpertise]);

  const accessibleModels = useMemo(() => models.filter((model) => {
    const group = model.businessLine?.productIndustry?.expertiseGroup;
    return role !== 'engineer' || !userExpertise.length || Boolean(group && userExpertise.includes(group));
  }), [models, role, userExpertise]);

  const visibleModels = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    return accessibleModels.filter((model) => {
      const industryId = model.businessLine?.productIndustry?.id;
      const matchesIndustry = selectedIndustryId === allIndustriesKey || industryId === selectedIndustryId;
      const matchesStatus = statusFilter === 'all' || (statusFilter === 'ACTIVE' ? model.status !== 'INACTIVE' : model.status === 'INACTIVE');
      const matchesQuery =
        !normalizedQuery ||
        [model.code, model.name, model.displayName, model.manufacturer, model.productLine, model.businessLine?.name]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(normalizedQuery));

      return matchesIndustry && matchesStatus && matchesQuery;
    });
  }, [accessibleModels, query, selectedIndustryId, statusFilter]);

  const catalogTotals = useMemo(() => {
    const industriesInScope = new Set(accessibleModels.map((model) => model.businessLine?.productIndustry?.id).filter(Boolean));
    return accessibleModels.reduce((totals, model) => {
      const stock = stockByModel[model.id] ?? { inStock: 0, total: 0 };
      return { ...totals, models: totals.models + 1, machines: totals.machines + stock.total, inStock: totals.inStock + stock.inStock };
    }, { models: 0, machines: 0, inStock: 0, industries: industriesInScope.size });
  }, [accessibleModels, stockByModel]);
  const sortedModels = useMemo(() => [...visibleModels].sort((a, b) => {
    if (sortBy === 'machines') return (stockByModel[b.id]?.total ?? 0) - (stockByModel[a.id]?.total ?? 0) || modelShortLabel(a).localeCompare(modelShortLabel(b), 'vi');
    if (sortBy === 'stock') return (stockByModel[b.id]?.inStock ?? 0) - (stockByModel[a.id]?.inStock ?? 0) || modelShortLabel(a).localeCompare(modelShortLabel(b), 'vi');
    return modelShortLabel(a).localeCompare(modelShortLabel(b), 'vi');
  }), [sortBy, stockByModel, visibleModels]);
  const statusCounts = useMemo(() => ({
    all: accessibleModels.length,
    ACTIVE: accessibleModels.filter((model) => model.status !== 'INACTIVE').length,
    INACTIVE: accessibleModels.filter((model) => model.status === 'INACTIVE').length,
  }), [accessibleModels]);

  function updateCatalogState(nextIndustryId: string, nextQuery: string) {
    setSelectedIndustryId(nextIndustryId);
    setQuery(nextQuery);

    const nextParams = new URLSearchParams();
    if (nextIndustryId && nextIndustryId !== allIndustriesKey) nextParams.set('industry', nextIndustryId);
    if (nextQuery.trim()) nextParams.set('q', nextQuery.trim());
    setSearchParams(nextParams, { replace: true });
  }

  const catalogSearch = buildCatalogSearch(selectedIndustryId, query);

  return (
    <PageFrame className="product-catalog-page">
      <EquipmentAreaNav active="catalog" />
      <div className="catalog-heading">
        <PageTitle
          eyebrow="Danh mục thiết bị"
          title="Danh mục sản phẩm"
        />
        <div className="catalog-heading-actions">
          <span className="catalog-live-count"><i aria-hidden="true" />{catalogTotals.models} model · {catalogTotals.machines} thiết bị</span>
          <Button className="catalog-refresh" variant="outline" disabled={loading} onClick={() => void catalogQuery.refetch()} type="button">
            {loading ? <Loader2 className="spin-icon" size={17} /> : <RefreshCw size={17} />}
            {loading ? 'Đang tải' : 'Làm mới'}
          </Button>
        </div>
      </div>

      {error ? <Notice message={error} /> : null}

      <section aria-label="Tổng quan danh mục" className="catalog-stats">
        <CatalogStat icon={<Layers3 size={17} />} label="Model máy" value={catalogTotals.models} detail={`${catalogTotals.industries} ngành hàng`} tone="brand" />
        <CatalogStat icon={<Boxes size={17} />} label="Tổng thiết bị" value={catalogTotals.machines} detail="Theo các model trong danh mục" />
        <CatalogStat icon={<Warehouse size={17} />} label="Trong kho" value={catalogTotals.inStock} detail="Sẵn sàng xuất kho" />
        <CatalogStat icon={<ArrowDownWideNarrow size={17} />} label="Ngoài kho" value={Math.max(catalogTotals.machines - catalogTotals.inStock, 0)} detail="Đã xuất hoặc đang quản lý" />
      </section>

      <section className="catalog-workspace">
        <div className="catalog-controls">
          <SearchField ariaLabel="Tìm model sản phẩm" className="catalog-search" onChange={(value) => updateCatalogState(selectedIndustryId, value)} onClear={() => updateCatalogState(selectedIndustryId, '')} placeholder="Tìm model, hãng hoặc nhóm sản phẩm" value={query} />
          <span className="catalog-result-count">{visibleModels.length} model</span>
          <div className="catalog-control-actions">
            <label className="catalog-sort">
              <ArrowDownWideNarrow size={15} aria-hidden="true" />
              <NativeSelect aria-label="Sắp xếp model" onChange={(event) => setSortBy(event.target.value as typeof sortBy)} value={sortBy}>
                <option value="name">Tên model</option>
                <option value="machines">Nhiều thiết bị</option>
                <option value="stock">Còn trong kho</option>
              </NativeSelect>
            </label>
            <div aria-label="Kiểu hiển thị" className="catalog-view-toggle" role="group">
              <button aria-label="Hiển thị dạng thẻ" aria-pressed={catalogView === 'grid'} className={catalogView === 'grid' ? 'is-active' : ''} onClick={() => setCatalogView('grid')} type="button"><Grid2X2 size={16} /></button>
              <button aria-label="Hiển thị dạng bảng" aria-pressed={catalogView === 'table'} className={catalogView === 'table' ? 'is-active' : ''} onClick={() => setCatalogView('table')} type="button"><List size={17} /></button>
            </div>
            {canAddProduct ? <Button className="catalog-add" asChild><Link to="/business-lines/add-product"><Plus size={17} />Thêm model</Link></Button> : null}
          </div>
        </div>

        <div className="catalog-filter-row">
          <div aria-label="Lọc theo ngành hàng" className="catalog-industry-filters">
            <button
              className={industryTabClass(selectedIndustryId === allIndustriesKey)}
              aria-pressed={selectedIndustryId === allIndustriesKey}
              onClick={() => updateCatalogState(allIndustriesKey, query)}
              type="button"
            >
              <span>Tất cả ngành</span>
            </button>
            {visibleIndustries.map((industry) => (
              <button
                className={industryTabClass(industry.id === selectedIndustryId)}
                aria-pressed={industry.id === selectedIndustryId}
                key={industry.id}
                onClick={() => updateCatalogState(industry.id, query)}
                type="button"
              >
                <span>{industry.name}</span>
              </button>
            ))}
          </div>
          <div aria-label="Lọc trạng thái model" className="catalog-status-filters" role="group">
            {([
              ['all', 'Tất cả', statusCounts.all],
              ['ACTIVE', 'Đang hoạt động', statusCounts.ACTIVE],
              ['INACTIVE', 'Ngừng hoạt động', statusCounts.INACTIVE],
            ] as const).map(([value, label, count]) => (
              <button aria-pressed={statusFilter === value} className={statusFilter === value ? 'is-active' : ''} key={value} onClick={() => setStatusFilter(value)} type="button">
                {label}<span>{count}</span>
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="catalog-state">
            <Loader2 className="spin-icon" size={20} />
            Đang tải danh sách sản phẩm
          </div>
        ) : null}

        {!loading && visibleModels.length === 0 ? (
          <div className="catalog-state catalog-empty">
            <PackagePlus size={22} />
            <strong>Không tìm thấy model phù hợp</strong>
            <span>Hãy thử đổi ngành hàng, trạng thái hoặc từ khóa tìm kiếm.</span>
          </div>
        ) : null}

        {!loading && visibleModels.length ? (
          <ProductModelTable
            canAddProduct={canAddProduct}
            catalogSearch={catalogSearch}
            models={sortedModels}
            stockByModel={stockByModel}
            view={catalogView}
          />
        ) : null}
      </section>

    </PageFrame>
  );
}

function CatalogStat({ icon, label, value, detail, tone }: { icon: ReactNode; label: string; value: number; detail: string; tone?: 'brand' }) {
  return (
    <Card className={`catalog-stat${tone === 'brand' ? ' is-brand' : ''}`}>
      <div><span>{label}</span><i>{icon}</i></div>
      <strong>{value.toLocaleString('vi-VN')}</strong>
      <small>{detail}</small>
    </Card>
  );
}

export function ProductModelDetailPage({ user }: { user: ApiUser }) {
  const navigate = useNavigate();
  const { modelId = '' } = useParams();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const [selectedMachineId, setSelectedMachineId] = useState('');
  const [imageUrlDraft, setImageUrlDraft] = useState('');
  const [modelDraft, setModelDraft] = useState<ModelEditDraft | null>(null);
  const [formError, setFormError] = useState('');
  const [success, setSuccess] = useState('');

  const role = getRoleName(user);
  const userExpertise = getExpertiseGroups(user);
  const canAddProduct = role === 'admin' || role === 'engineer';
  const canEditModelImage = role === 'admin';
  const canEditModel = role === 'admin';
  const backIndustryId = searchParams.get('industry') || '';
  const backQuery = searchParams.get('q') || '';
  const backToCatalogHref = backIndustryId
    ? `/product-catalog/industries/${backIndustryId}${buildCatalogSearch('', backQuery)}`
    : '/product-catalog';

  const modelDetailQuery = useQuery({
    enabled: Boolean(modelId),
    queryKey: queryKeys.productCatalog.modelDetail(modelId),
    queryFn: async () => {
      const result = await apiFetch<MachineModelDetail>(`/machine-models/${modelId}`);
      const group = result.businessLine?.productIndustry?.expertiseGroup;
      if (role === 'engineer' && userExpertise.length && (!group || !userExpertise.includes(group))) {
        throw new Error('Tài khoản không có quyền xem model thuộc ngành hàng này.');
      }
      return result;
    },
  });

  const detail = modelDetailQuery.data ?? null;

  const businessLinesQuery = useQuery({
    enabled: canEditModel,
    queryKey: queryKeys.productCatalog.businessLines,
    queryFn: () => apiFetch<BusinessLine[]>('/business-lines'),
  });
  const businessLines = businessLinesQuery.data ?? [];
  const industries = useMemo(() => {
    const unique = new Map<string, NonNullable<BusinessLine['productIndustry']>>();
    businessLines.forEach((line) => {
      if (line.productIndustry) unique.set(line.productIndustry.id, line.productIndustry);
    });
    return [...unique.values()].sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  }, [businessLines]);
  const selectableBusinessLines = useMemo(
    () => businessLines.filter((line) => !modelDraft?.productIndustryId || line.productIndustry?.id === modelDraft.productIndustryId),
    [businessLines, modelDraft?.productIndustryId],
  );

  function changeModelIndustry(productIndustryId: string) {
    setModelDraft((current) => current ? {
      ...current,
      productIndustryId,
      businessLineId: '',
      manufacturer: '',
      countryOfOrigin: '',
      productCategory: '',
    } : current);
  }

  function changeModelBusinessLine(businessLineId: string) {
    const line = businessLines.find((item) => item.id === businessLineId);
    setModelDraft((current) => current ? {
      ...current,
      businessLineId,
      manufacturer: line?.manufacturer ?? '',
      countryOfOrigin: line?.countryOfOrigin ?? '',
      productCategory: line?.productCategory ?? '',
    } : current);
  }

  useEffect(() => {
    setSelectedMachineId('');
  }, [modelId]);

  useEffect(() => {
    if (detail) {
      setImageUrlDraft(detail.businessLine?.imageUrl ?? '');
      setModelDraft({
        productIndustryId: detail.businessLine?.productIndustry?.id ?? '',
        businessLineId: detail.businessLine?.id ?? '',
        code: detail.code ?? '',
        name: detail.name ?? '',
        displayName: detail.displayName ?? '',
        manufacturer: detail.manufacturer ?? '',
        countryOfOrigin: detail.countryOfOrigin ?? '',
        productCategory: detail.productCategory ?? '',
        productLine: detail.productLine ?? '',
        description: detail.description ?? '',
        note: detail.note ?? '',
        status: detail.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
      });
    }
  }, [detail]);

  const machineDetailQuery = useQuery({
    enabled: Boolean(selectedMachineId),
    queryKey: queryKeys.productCatalog.machineDetail(selectedMachineId),
    queryFn: () => apiFetch<MachineDetail>(`/machines/${selectedMachineId}`),
  });

  const saveModelImageMutation = useMutation({
    mutationFn: async ({ businessLineId, imageUrl }: { businessLineId: string; imageUrl: string }) => {
      return apiFetch<BusinessLine>(`/business-lines/${businessLineId}`, {
        method: 'PATCH',
        body: JSON.stringify({ imageUrl: imageUrl.trim() || null }),
      });
    },
    onSuccess: async (updatedBusinessLine) => {
      setImageUrlDraft(updatedBusinessLine.imageUrl ?? '');
      setSuccess('Đã cập nhật ảnh model.');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.productCatalog.overview }),
        queryClient.invalidateQueries({ queryKey: queryKeys.productCatalog.modelDetail(modelId) }),
      ]);
    },
  });

  const saveModelMutation = useMutation({
    mutationFn: (draft: ModelEditDraft) => apiFetch<MachineModel>(`/machine-models/${modelId}`, {
      method: 'PATCH',
      body: JSON.stringify({
        code: draft.code.trim().toUpperCase(),
        name: draft.name.trim(),
        businessLineId: draft.businessLineId,
        displayName: draft.displayName.trim() || null,
        manufacturer: draft.manufacturer.trim() || null,
        countryOfOrigin: draft.countryOfOrigin.trim() || null,
        productCategory: draft.productCategory || undefined,
        productLine: draft.productLine.trim() || null,
        description: draft.description.trim() || null,
        note: draft.note.trim() || null,
        status: draft.status,
      }),
    }),
    onSuccess: async () => {
      setSuccess('Đã cập nhật thông tin model.');
      setFormError('');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.productCatalog.overview }),
        queryClient.invalidateQueries({ queryKey: queryKeys.productCatalog.modelDetail(modelId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.productCatalog.addProductModels }),
      ]);
    },
  });

  const loadingModelDetail = modelDetailQuery.isLoading || modelDetailQuery.isFetching;
  const loadingMachineDetail = machineDetailQuery.isLoading || machineDetailQuery.isFetching;
  const savingModelImage = saveModelImageMutation.isPending;
  const savingModel = saveModelMutation.isPending;
  const selectedMachineDetail = machineDetailQuery.data ?? null;
  const error =
    formError ||
    (modelDetailQuery.error instanceof Error ? modelDetailQuery.error.message : '') ||
    (businessLinesQuery.error instanceof Error ? businessLinesQuery.error.message : '') ||
    (machineDetailQuery.error instanceof Error ? machineDetailQuery.error.message : '') ||
    (saveModelMutation.error instanceof Error ? saveModelMutation.error.message : '') ||
    (saveModelImageMutation.error instanceof Error ? saveModelImageMutation.error.message : '');

  async function saveModelImage() {
    const businessLineId = detail?.businessLine?.id;

    if (!businessLineId) {
      setFormError('Model này chưa gắn nhóm sản phẩm để cập nhật ảnh.');
      return;
    }

    setFormError('');
    setSuccess('');

    try {
      await saveModelImageMutation.mutateAsync({ businessLineId, imageUrl: imageUrlDraft });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Không cập nhật được ảnh model.');
    }
  }

  function submitModelEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!modelDraft) return;
    if (!modelDraft.code.trim() || !modelDraft.name.trim()) {
      setFormError('Vui lòng nhập mã model và tên sản phẩm.');
      return;
    }
    setFormError('');
    setSuccess('');
    saveModelMutation.mutate(modelDraft);
  }

  return (
    <PageFrame>
      <EquipmentAreaNav active="catalog" />
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageTitle
          eyebrow="Danh mục thiết bị"
          title={detail ? modelShortLabel(detail) : 'Chi tiết model'}
        />
        <div className="flex flex-wrap justify-end gap-2">
          {detail && canAddProduct ? (
            <Button asChild>
              <Link to={`/business-lines/add-product?modelId=${detail.id}`}>
                <PackagePlus size={17} />
                Thêm sản phẩm
              </Link>
            </Button>
          ) : null}
          <Button variant="outline" onClick={() => navigate(backToCatalogHref)} type="button">
            <ArrowLeft size={17} />
            Quay lại
          </Button>
        </div>
      </div>

      {error ? <Notice message={error} /> : null}
      {success ? <div className="success-notice">{success}</div> : null}

      {loadingModelDetail ? (
        <section className="rounded-lg border border-[#e5e5e5] bg-white p-6 text-sm font-semibold text-[#666666]">
          <Loader2 className="spin-icon mr-2 inline" size={18} />
          Đang tải chi tiết model
        </section>
      ) : null}

      {!loadingModelDetail && detail ? (
        <>
        {canEditModel && modelDraft ? (
          <Card className="p-4 sm:p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-semibold text-foreground">Thông tin model</h2>
              <span className="text-sm text-muted-foreground">Chỉnh sửa thông tin danh mục</span>
            </div>
            <form className="grid gap-4" onSubmit={submitModelEdit}>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <label className={workLabelClass}>Ngành hàng<NativeSelect className={workFieldClass} disabled={businessLinesQuery.isLoading} onChange={(event) => changeModelIndustry(event.target.value)} value={modelDraft.productIndustryId}><option value="">Chọn ngành hàng</option>{industries.map((industry) => <option key={industry.id} value={industry.id}>{industry.name}</option>)}</NativeSelect></label>
                <label className={workLabelClass}>Nhóm sản phẩm / hãng<NativeSelect className={workFieldClass} disabled={businessLinesQuery.isLoading} onChange={(event) => changeModelBusinessLine(event.target.value)} required value={modelDraft.businessLineId}><option value="">Chọn nhóm sản phẩm</option>{selectableBusinessLines.map((line) => <option key={line.id} value={line.id}>{line.name}{line.manufacturer && !line.name.toLocaleLowerCase('vi').includes(line.manufacturer.toLocaleLowerCase('vi')) ? ` · ${line.manufacturer}` : ''}</option>)}</NativeSelect></label>
                <label className={workLabelClass}>Mã model<Input className={workFieldClass} onChange={(event) => setModelDraft({ ...modelDraft, code: event.target.value })} required value={modelDraft.code} /></label>
                <label className={workLabelClass}>Tên sản phẩm<Input className={workFieldClass} onChange={(event) => setModelDraft({ ...modelDraft, name: event.target.value })} required value={modelDraft.name} /></label>
                <label className={workLabelClass}>Tên hiển thị<Input className={workFieldClass} onChange={(event) => setModelDraft({ ...modelDraft, displayName: event.target.value })} value={modelDraft.displayName} /></label>
                <label className={workLabelClass}>Hãng sản xuất<Input className={workFieldClass} onChange={(event) => setModelDraft({ ...modelDraft, manufacturer: event.target.value })} value={modelDraft.manufacturer} /></label>
                <label className={workLabelClass}>Xuất xứ<Input className={workFieldClass} onChange={(event) => setModelDraft({ ...modelDraft, countryOfOrigin: event.target.value })} value={modelDraft.countryOfOrigin} /></label>
                <label className={workLabelClass}>Loại sản phẩm<NativeSelect className={workFieldClass} onChange={(event) => setModelDraft({ ...modelDraft, productCategory: event.target.value })} value={modelDraft.productCategory}><option value="">Theo nhóm sản phẩm</option>{productCategoryOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</NativeSelect></label>
                <label className={workLabelClass}>Dòng sản phẩm<Input className={workFieldClass} onChange={(event) => setModelDraft({ ...modelDraft, productLine: event.target.value })} value={modelDraft.productLine} /></label>
                <label className={workLabelClass}>Trạng thái<NativeSelect className={workFieldClass} onChange={(event) => setModelDraft({ ...modelDraft, status: event.target.value as ModelEditDraft['status'] })} value={modelDraft.status}><option value="ACTIVE">Đang hoạt động</option><option value="INACTIVE">Ngừng hoạt động</option></NativeSelect></label>
                <label className={`${workLabelClass} sm:col-span-2 lg:col-span-1`}>Ghi chú<Input className={workFieldClass} onChange={(event) => setModelDraft({ ...modelDraft, note: event.target.value })} value={modelDraft.note} /></label>
                <label className={`${workLabelClass} sm:col-span-2 lg:col-span-3`}>Mô tả<Textarea className={`${workFieldClass} min-h-20 py-2`} onChange={(event) => setModelDraft({ ...modelDraft, description: event.target.value })} value={modelDraft.description} /></label>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-sm text-muted-foreground">Model sẽ được chuyển sang nhóm sản phẩm đã chọn.</span>
                <Button disabled={savingModel || businessLinesQuery.isLoading || !modelDraft.businessLineId} type="submit">{savingModel ? <Loader2 className="spin-icon" size={16} /> : <Save size={16} />}{savingModel ? 'Đang lưu' : 'Lưu thông tin model'}</Button>
              </div>
            </form>
          </Card>
        ) : null}
        <ModelDetailBlock
          canEditImage={canEditModelImage}
          detail={detail}
          imageUrlDraft={imageUrlDraft}
          loadingMachineDetail={loadingMachineDetail}
          loadingModelDetail={loadingModelDetail}
          machineDetail={selectedMachineDetail}
          model={detail}
          onImageUrlChange={setImageUrlDraft}
          onSaveImage={() => void saveModelImage()}
          onSelectMachine={(machineId) => {
            setFormError('');
            setSuccess('');
            setSelectedMachineId(machineId);
          }}
          savingImage={savingModelImage}
          selectedMachineId={selectedMachineId}
        />
        </>
      ) : null}
    </PageFrame>
  );
}

export function ProductAddPage({ user }: { user: ApiUser }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<ProductForm>(emptyProductForm(searchParams.get('modelId') ?? ''));
  const [selectedProductId, setSelectedProductId] = useState('');
  const [formError, setFormError] = useState('');
  const [success, setSuccess] = useState('');

  const role = getRoleName(user);
  const userExpertise = getExpertiseGroups(user);
  const canAddProduct = role === 'admin' || role === 'engineer';
  const modelsQuery = useQuery({
    queryKey: queryKeys.productCatalog.addProductModels,
    queryFn: async () => {
      const allModels = await apiFetchAllPages<MachineModel>('/machine-models');
      return allModels.filter(
        (model) => {
          const group = model.businessLine?.productIndustry?.expertiseGroup;
          return role !== 'engineer' || !userExpertise.length || Boolean(group && userExpertise.includes(group));
        },
      );
    },
  });

  const models = modelsQuery.data ?? [];
  const selectedModel = models.find((model) => model.id === form.machineModelId) ?? null;
  const productOptions = useMemo(() => buildProductOptions(models), [models]);
  const modelOptions = useMemo(
    () => models.filter((model) => !selectedProductId || model.businessLine?.id === selectedProductId),
    [models, selectedProductId],
  );
  const supportsProbes = isUltrasoundMachineModel(selectedModel);
  const supportsEndoscopyChecklist = isEndoscopyMachineModel(selectedModel);
  const machineRows = useMemo(() => parseProductMachineRows(form.machineRows, supportsEndoscopyChecklist), [form.machineRows, supportsEndoscopyChecklist]);
  const duplicatedSerial = useMemo(() => findDuplicatedSerial(machineRows, supportsEndoscopyChecklist), [machineRows, supportsEndoscopyChecklist]);
  const [machinePreviewCode, setMachinePreviewCode] = useState('');

  useEffect(() => {
    if (!modelsQuery.data) return;
    const requestedModelId = searchParams.get('modelId') ?? '';
    const nextModelId = requestedModelId || models[0]?.id || '';
    const nextModel = models.find((model) => model.id === nextModelId) ?? models[0];

    setSelectedProductId(nextModel?.businessLine?.id || '');
    setForm((current) => {
      if (current.machineModelId && models.some((model) => model.id === current.machineModelId)) return current;
      return {
        ...current,
        machineModelId: nextModel?.id || '',
        accessoriesText: nextModel ? buildTemplateAccessoriesText(nextModel) : '',
      };
    });
  }, [models, modelsQuery.data, searchParams]);

  useEffect(() => {
    let cancelled = false;
    const source = selectedModel?.code || selectedModel?.name || 'MAY';
    const params = new URLSearchParams({ source });

    void apiFetch<{ code?: string | null }>(`/machines/next-code?${params.toString()}`)
      .then((result) => {
        if (!cancelled) setMachinePreviewCode(result.code || '');
      })
      .catch(() => {
        if (!cancelled) setMachinePreviewCode('');
      });

    return () => {
      cancelled = true;
    };
  }, [selectedModel?.code, selectedModel?.name]);

  const createMachineMutation = useMutation({
    mutationFn: async ({ currentForm, model }: { currentForm: ProductForm; model: MachineModel }) => {
      const isEndoscopy = isEndoscopyMachineModel(model);
      const rows = parseProductMachineRows(currentForm.machineRows, isEndoscopy);

      for (const row of rows) {
        const accessories = parseTemplateAccessoryLines(row.accessoriesText || currentForm.accessoriesText, model);
        const machineSerialNumber = isEndoscopy ? getEndoscopyMachineSerial(accessories) : row.serialNumber;
        const missingCoreSerials = isEndoscopy ? missingEndoscopyCoreSerials(accessories) : [];
        if (missingCoreSerials.length) {
          throw new Error(`Máy nội soi cần serial: ${missingCoreSerials.join(', ')}.`);
        }
        if (!machineSerialNumber) {
          throw new Error('Vui lòng nhập serial máy.');
        }

        await apiFetch('/machines', {
          method: 'POST',
          body: JSON.stringify(
            compactPayload({
              machineModelId: model.id,
              serialNumber: machineSerialNumber,
              machineCode: undefined,
              name: row.name || machineDefaultName(model),
              manufacturingDate: currentForm.manufacturingDate,
              warehouseImportDate: currentForm.warehouseImportDate,
              inventoryStatus: 'IN_STOCK',
              status: 'ACTIVE',
              accessories,
            }),
          ),
        });
      }

      return { count: rows.length, model };
    },
    onSuccess: async ({ count, model }) => {
      setSuccess(count > 1 ? `Đã thêm ${count} máy vào kho.` : 'Đã thêm sản phẩm vào kho.');
      setForm((current) => ({
        ...current,
        machineRows: '',
        manufacturingDate: '',
        warehouseImportDate: todayDateInputValue(),
        accessoriesText: buildTemplateAccessoriesText(model),
      }));
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.productCatalog.overview }),
        queryClient.invalidateQueries({ queryKey: queryKeys.productCatalog.modelDetail(model.id) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.productCatalog.addProductModels }),
      ]);
    },
  });

  const loading = modelsQuery.isLoading || modelsQuery.isFetching;
  const saving = createMachineMutation.isPending;
  const error = formError || (modelsQuery.error instanceof Error ? modelsQuery.error.message : '') || (createMachineMutation.error instanceof Error ? createMachineMutation.error.message : '');

  function updateField(field: keyof ProductForm, value: string) {
    setForm((current) => {
      if (field !== 'machineModelId') return { ...current, [field]: value };

      const nextModel = models.find((model) => model.id === value);
      if (nextModel?.businessLine?.id) {
        setSelectedProductId(nextModel.businessLine.id);
      }
      return {
        ...current,
        machineModelId: value,
        accessoriesText: nextModel ? buildTemplateAccessoriesText(nextModel) : '',
      };
    });
  }

  function selectProduct(productId: string) {
    const nextModel = models.find((model) => model.businessLine?.id === productId) ?? null;
    setSelectedProductId(productId);
    setForm((current) => ({
      ...current,
      machineModelId: nextModel?.id || '',
      accessoriesText: nextModel ? buildTemplateAccessoriesText(nextModel) : '',
    }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!canAddProduct) {
      setFormError('Tài khoản không có quyền thêm sản phẩm.');
      return;
    }

    if (!selectedModel) {
      setFormError('Vui lòng chọn model sản phẩm.');
      return;
    }

    const rows = machineRows;
    if (!rows.length) {
      setFormError(supportsEndoscopyChecklist ? 'Vui lòng nhập serial Bộ xử lý và Nguồn sáng.' : 'Vui lòng nhập ít nhất một serial máy.');
      return;
    }

    if (supportsEndoscopyChecklist) {
      const missingCoreSerials = rows.flatMap((row) => missingEndoscopyCoreSerials(parseTemplateAccessoryLines(row.accessoriesText || form.accessoriesText, selectedModel)));
      if (missingCoreSerials.length) {
        setFormError(`Máy nội soi cần serial: ${[...new Set(missingCoreSerials)].join(', ')}.`);
        return;
      }
    }

    if (duplicatedSerial) {
      setFormError(`Serial ${duplicatedSerial} đang bị nhập trùng trong danh sách.`);
      return;
    }

    setFormError('');
    setSuccess('');

    try {
      await createMachineMutation.mutateAsync({ currentForm: form, model: selectedModel });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Không thêm được sản phẩm.');
    }
  }

  return (
    <PageFrame>
      <EquipmentAreaNav active="catalog" />
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageTitle eyebrow="Danh mục thiết bị" title="Nhập máy vào kho" />
        <Button variant="outline" onClick={() => navigate('/product-catalog')} type="button">
          <ArrowLeft size={17} />
          Quay lại
        </Button>
      </div>

      {error ? <Notice message={error} /> : null}
      {success ? <div className="success-notice">{success}</div> : null}

      <form className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]" onSubmit={submit}>
        <div className="grid min-w-0 gap-4">
          <section className="grid min-w-0 gap-4 rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-5">
            <h2 className="text-lg font-semibold text-foreground">Sản phẩm</h2>
            <div className="grid min-w-0 gap-4 md:grid-cols-2">
              <label className={workLabelClass}>
                Sản phẩm
                <NativeSelect className={workFieldClass} disabled={loading} onChange={(event) => selectProduct(event.target.value)} required value={selectedProductId}>
                  <option value="">Chọn sản phẩm</option>
                  {productOptions.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}
                </NativeSelect>
              </label>
              <label className={workLabelClass}>
                Model
                <ModelSearchSelect disabled={loading} models={modelOptions} onChange={(value) => updateField('machineModelId', value)} value={form.machineModelId} />
              </label>
            </div>
            {selectedModel && productNoteText(selectedModel) ? <p className="text-sm text-muted-foreground">{productNoteText(selectedModel)}</p> : null}
          </section>

          <section className="grid min-w-0 gap-4 rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-foreground">Thông tin máy</h2>
              </div>
              <span className="text-sm font-semibold tabular-nums text-foreground">{machineRows.length} máy</span>
            </div>
            <ProductMachineRowsEditor
              accessoryMode={supportsEndoscopyChecklist ? 'endoscopy' : supportsProbes ? 'probe' : 'generic'}
              defaultAccessoriesText={form.accessoriesText}
              defaultMachineName={selectedModel ? machineDefaultName(selectedModel) : ''}
              machinePreviewCode={machinePreviewCode}
              templates={flattenTemplateAccessories(selectedModel ?? undefined)}
              onChange={(value) => updateField('machineRows', value)}
              value={form.machineRows}
            />
            <div className="grid gap-4 border-t border-border pt-4 md:grid-cols-2">
              <DateInput label="Ngày sản xuất" onChange={(value) => updateField('manufacturingDate', value)} value={form.manufacturingDate} />
              <DateInput label="Ngày nhập kho" onChange={(value) => updateField('warehouseImportDate', value)} value={form.warehouseImportDate} />
            </div>
            {duplicatedSerial ? <div className="rounded-md border border-[#fed7aa] bg-[#fff7ed] px-4 py-3 text-sm font-semibold text-[#c2410c]">Serial {duplicatedSerial} đang bị nhập trùng.</div> : null}
            <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
              <Button variant="outline" onClick={() => navigate('/product-catalog')} type="button">Hủy</Button>
              <Button disabled={saving || loading || !canAddProduct || !machineRows.length || Boolean(duplicatedSerial)} type="submit">
                {saving ? <Loader2 className="spin-icon" size={17} /> : <PackagePlus size={17} />}
                {saving ? 'Đang lưu' : machineRows.length > 1 ? `Nhập ${machineRows.length} máy vào kho` : 'Nhập máy vào kho'}
              </Button>
            </div>
          </section>
        </div>

        <aside className="grid min-w-0 gap-4 rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-5">
          <div className="flex items-start gap-4 lg:grid lg:justify-items-center lg:text-center">
            <ModelImage large model={selectedModel} />
            <div className="min-w-0 lg:w-full">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Tổng quan</span>
              <h2 className="mt-1 truncate text-lg font-semibold text-foreground">{selectedModel ? modelShortLabel(selectedModel) : 'Chưa chọn model'}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{selectedModel?.manufacturer || '—'}{selectedModel && modelOrigin(selectedModel) ? ` · ${modelOrigin(selectedModel)}` : ''}</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 border-y border-border py-4 lg:grid-cols-1">
            <div>
              <span className="block text-sm text-muted-foreground">Số máy</span>
              <strong className="mt-1 block text-3xl font-semibold tabular-nums text-foreground">{machineRows.length}</strong>
            </div>
            <div className="lg:border-t lg:border-border lg:pt-3">
              <span className="block text-sm text-muted-foreground">Trạng thái sau khi lưu</span>
              <strong className="mt-1 inline-flex rounded-md bg-[#f8ecec] px-2.5 py-1 text-sm font-semibold text-primary">Trong kho</strong>
            </div>
          </div>
          <div className="grid gap-2">
            <span className="text-sm font-semibold text-foreground">Mã máy dự kiến</span>
            {machineRows.length ? machineRows.slice(0, 4).map((row, index) => (
              <div className="flex items-center justify-between gap-3 border-b border-border py-2 text-sm last:border-0" key={`${row.serialNumber}-${index}`}>
                <span className="min-w-0 truncate text-muted-foreground">{row.serialNumber || `Máy ${index + 1}`}</span>
                <strong className="shrink-0 font-medium text-foreground">{row.machineCode || previewMachineCodeAt(machinePreviewCode, index) || 'Đang tạo'}</strong>
              </div>
            )) : <span className="text-sm text-muted-foreground">Mã sẽ hiện khi có dòng máy.</span>}
            {machineRows.length > 4 ? <span className="text-xs text-muted-foreground">Còn {machineRows.length - 4} máy khác</span> : null}
          </div>
        </aside>
      </form>
    </PageFrame>
  );
}

function ProductMachineRowsEditor({
  accessoryMode,
  defaultAccessoriesText,
  defaultMachineName,
  machinePreviewCode,
  templates,
  value,
  onChange,
}: {
  accessoryMode: 'probe' | 'endoscopy' | 'generic';
  defaultAccessoriesText: string;
  defaultMachineName: string;
  machinePreviewCode: string;
  templates: ComponentAccessory[];
  value: string;
  onChange: (value: string) => void;
}) {
  const [expandedAccessoryRows, setExpandedAccessoryRows] = useState<Record<number, boolean>>({});
  const [showBulkImport, setShowBulkImport] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const rows = parseProductMachineRowsForEditor(value);
  const makeEmptyRow = (): ProductMachineRow => ({ serialNumber: '', machineCode: '', name: defaultMachineName, accessoriesText: defaultAccessoriesText });
  const editableRows = rows.length ? rows : [makeEmptyRow()];

  function setRows(nextRows: ProductMachineRow[]) {
    onChange(serializeProductMachineRows(nextRows));
  }

  function updateRow(index: number, patch: Partial<ProductMachineRow>) {
    setRows(editableRows.map((row, rowIndex) => (rowIndex === index ? { ...row, ...patch } : row)));
  }

  function addRow() {
    setRows([...editableRows, makeEmptyRow()]);
  }

  function removeRow(index: number) {
    const nextRows = editableRows.filter((_, rowIndex) => rowIndex !== index);
    setRows(nextRows.length ? nextRows : [makeEmptyRow()]);
  }

  function pasteBulk(rawValue: string) {
    const pastedRows = parseProductMachineRowsForEditor(rawValue)
      .filter((row) => row.serialNumber || row.machineCode || row.name)
      .map((row) => ({ ...row, name: row.name || defaultMachineName, accessoriesText: row.accessoriesText || defaultAccessoriesText }));
    if (!pastedRows.length) return;
    const activeRows = editableRows.filter((row) => row.serialNumber || row.machineCode || (row.name && row.name !== defaultMachineName));
    setRows([...activeRows, ...pastedRows]);
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button onClick={() => setShowBulkImport(true)} size="sm" type="button" variant="ghost">
          <ClipboardPaste size={15} />
          Nhập danh sách serial
        </Button>
        <Button onClick={addRow} size="sm" type="button" variant="outline">
          <Plus size={15} />
          Thêm dòng máy
        </Button>
      </div>

      <div className="grid">
        {editableRows.map((row, index) => (
          <div className="grid gap-3 border-b border-border py-4 first:pt-0 last:border-b-0 last:pb-0" key={index}>
            <div className="grid gap-3 min-[1180px]:grid-cols-[minmax(200px,1.2fr)_minmax(160px,0.8fr)_minmax(220px,1.2fr)_auto]">
              <label className={workLabelClass}>
                Serial
                <Input
                  className={`${workFieldClass} !bg-card`}
                  onChange={(event) => updateRow(index, { serialNumber: event.target.value })}
                  placeholder="AF3-2605-00012"
                  value={row.serialNumber}
                />
              </label>
              <label className={workLabelClass}>
                Mã máy
                <Input
                  className={`${workFieldClass} !bg-card`}
                  disabled
                  placeholder="Đang sinh mã..."
                  value={row.machineCode || previewMachineCodeAt(machinePreviewCode, index) || 'Đang sinh mã...'}
                />
              </label>
              <label className={workLabelClass}>
                Tên máy / ghi chú
                <Input
                  className={`${workFieldClass} !bg-card`}
                  onChange={(event) => updateRow(index, { name: event.target.value })}
                  placeholder="Có thể bỏ trống"
                  value={row.name}
                />
              </label>
              <button
                className="grid size-10 place-items-center self-end rounded-md border border-destructive/20 bg-background text-destructive transition hover:bg-destructive/10 disabled:opacity-50"
                disabled={editableRows.length === 1 && !row.serialNumber && !row.machineCode && !row.name}
                onClick={() => removeRow(index)}
                title="Xóa máy"
                type="button"
              >
                <Trash2 size={16} />
              </button>
            </div>

            {accessoryMode === 'probe' ? (
              <MachineAccessoryEditor
                compact
                mode="probe"
                onChange={(nextAccessories) => updateRow(index, { accessoriesText: nextAccessories })}
                templates={templates}
                value={row.accessoriesText || defaultAccessoriesText}
              />
            ) : (
              <details
                className="group"
                open={expandedAccessoryRows[index] ?? false}
                onToggle={(event) => {
                  const isOpen = event.currentTarget.open;
                  setExpandedAccessoryRows((current) => current[index] === isOpen ? current : { ...current, [index]: isOpen });
                }}
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-medium text-muted-foreground hover:text-foreground">
                  <span className="inline-flex flex-wrap items-center gap-2">
                    Phụ kiện đi kèm
                    {accessoryMode === 'endoscopy' ? <span className="text-xs font-semibold text-primary">· Cần khai báo serial chính</span> : null}
                  </span>
                  <ChevronDown className="shrink-0 transition-transform group-open:rotate-180" size={16} />
                </summary>
                <MachineAccessoryEditor
                  compact
                  mode={accessoryMode}
                  onChange={(nextAccessories) => updateRow(index, { accessoriesText: nextAccessories })}
                  templates={templates}
                  value={row.accessoriesText || defaultAccessoriesText}
                />
              </details>
            )}
          </div>
        ))}
      </div>

      {showBulkImport ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-[#182033]/45 p-4 backdrop-blur-sm" onClick={(event) => { if (event.target === event.currentTarget) setShowBulkImport(false); }} role="presentation">
          <section aria-labelledby="bulk-machine-import-title" aria-modal="true" className="grid w-full max-w-2xl gap-4 rounded-xl border border-border bg-card p-5 text-card-foreground shadow-2xl sm:p-6" onClick={(event) => event.stopPropagation()} onKeyDown={(event) => { if (event.key === 'Escape') setShowBulkImport(false); }} role="dialog">
            <div>
              <h3 className="text-lg font-semibold text-foreground" id="bulk-machine-import-title">Nhập nhiều máy</h3>
              <p className="mt-1 text-sm text-muted-foreground">Mỗi dòng là một máy.</p>
            </div>
            <Textarea
              autoFocus
              className="min-h-40 w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-sm leading-6 text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:ring-offset-1 placeholder:font-sans placeholder:text-muted-foreground"
              onChange={(event) => setBulkText(event.target.value)}
              placeholder={'Serial | Mã máy | Tên máy\nAF3-2605-00012 | MAY-00012'}
              value={bulkText}
            />
            <div className="flex justify-end gap-2">
              <Button onClick={() => { setBulkText(''); setShowBulkImport(false); }} type="button" variant="outline">Hủy</Button>
              <Button disabled={!bulkText.trim()} onClick={() => { pasteBulk(bulkText); setBulkText(''); setShowBulkImport(false); }} type="button">Thêm vào danh sách</Button>
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}

function ProductModelTable({
  canAddProduct,
  catalogSearch,
  models,
  stockByModel,
  view,
}: {
  canAddProduct: boolean;
  catalogSearch: string;
  models: MachineModel[];
  stockByModel: Record<string, ModelStock>;
  view: 'grid' | 'table';
}) {
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const totalPages = Math.max(1, Math.ceil(models.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pagedModels = models.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  useEffect(() => {
    setPage(1);
  }, [catalogSearch, models.length]);

  useEffect(() => {
    setPage((current) => Math.min(current, totalPages));
  }, [totalPages]);

  return (
    <section className={`product-model-results ${view === 'table' ? 'is-table-view' : 'is-grid-view'}`}>
      <div className="product-model-results-head">
        <div>
          <span>THIẾT BỊ Y TẾ</span>
          <h3>Model máy</h3>
        </div>
        <span>{models.length} model</span>
      </div>
      {view === 'grid' ? (
        <div className="product-model-grid">
          {pagedModels.map((model) => <ProductModelCard canAddProduct={canAddProduct} catalogSearch={catalogSearch} key={model.id} model={model} stock={stockByModel[model.id]} />)}
        </div>
      ) : (
        <div className="product-model-table-scroll">
          <DataTable className="product-model-table">
            <thead><tr><th>Model</th><th>Ngành hàng</th><th>Hãng / nhóm</th><th>Thiết bị</th><th>Kho</th><th>Trạng thái</th><th /></tr></thead>
            <tbody>{pagedModels.map((model) => <ModelRow canAddProduct={canAddProduct} catalogSearch={catalogSearch} key={model.id} model={model} stock={stockByModel[model.id]} />)}</tbody>
          </DataTable>
        </div>
      )}
      <ProductTablePager
        disabled={false}
        page={currentPage}
        pageSize={pageSize}
        total={models.length}
        totalPages={totalPages}
        onPageChange={setPage}
      />
    </section>
  );
}

function ProductModelCard({
  canAddProduct,
  catalogSearch,
  model,
  stock,
}: {
  canAddProduct: boolean;
  catalogSearch: string;
  model: MachineModel;
  stock?: ModelStock;
}) {
  const detailHref = `/business-lines/models/${model.id}${catalogSearch}`;
  const total = stock?.total ?? 0;
  const inStock = stock?.inStock ?? 0;
  const ratio = total ? Math.round((inStock / total) * 100) : 0;
  const industry = model.businessLine?.productIndustry?.name ?? 'Chưa phân ngành';
  const category = productCategoryLabel(model.productCategory ?? model.businessLine?.productCategory);

  return (
    <article className="product-model-card">
      <Link aria-label={`Xem model ${modelShortLabel(model)}`} className="product-model-card-main" to={detailHref}>
        <div className="product-model-card-head">
          {model.businessLine?.imageUrl ? <ModelImage model={model} /> : <span className="product-model-monogram">{model.code.slice(0, 2).toUpperCase() || 'VM'}</span>}
          <span className={`product-model-status ${model.status === 'INACTIVE' ? 'is-inactive' : ''}`}><i aria-hidden="true" />{model.status === 'INACTIVE' ? 'Ngừng hoạt động' : 'Đang hoạt động'}</span>
        </div>
        <div className="product-model-card-title">
          <span className="product-model-industry">{industry}</span>
          <strong>{modelShortLabel(model)}</strong>
          <span>{model.name}{model.productLine ? ` · ${model.productLine}` : ''}</span>
        </div>
        <div className="product-model-meta">
          <span><small>Hãng</small><strong>{model.manufacturer || model.businessLine?.manufacturer || 'Chưa cập nhật'}</strong></span>
          <span><small>Nhóm</small><strong>{category}</strong></span>
        </div>
        <div className="product-model-stock">
          <div><span>{total} thiết bị</span><strong>{inStock} trong kho</strong></div>
          <div className="product-model-stock-track"><i style={{ width: `${ratio}%` }} /></div>
        </div>
      </Link>
      <div className="product-model-card-actions">
        <Link className="product-model-detail-link" to={detailHref}>Xem chi tiết</Link>
        {canAddProduct ? <Button className="product-model-add" asChild size="sm"><Link aria-label={`Thêm máy theo model ${modelShortLabel(model)}`} to={`/business-lines/add-product?modelId=${model.id}`}><PackagePlus size={15} />Thêm máy</Link></Button> : <span className="product-model-readonly">Chỉ xem</span>}
      </div>
    </article>
  );
}

function ProductTablePager({
  disabled,
  page,
  pageSize,
  total,
  totalPages,
  onPageChange,
}: {
  disabled: boolean;
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}) {
  return <PaginationBar count={total} itemLabel="model" loading={disabled} onPageChange={onPageChange} page={page} pageSize={pageSize} totalPages={totalPages} />;
}

function ModelRow({
  canAddProduct,
  catalogSearch,
  model,
  stock,
}: {
  canAddProduct: boolean;
  catalogSearch: string;
  model: MachineModel;
  stock?: ModelStock;
}) {
  const navigate = useNavigate();
  const detailHref = `/business-lines/models/${model.id}${catalogSearch}`;

  return (
    <tr
      className="cursor-pointer border-b border-[#eeeeee] hover:bg-[#f4f4f5]"
      onClick={() => navigate(detailHref)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          navigate(detailHref);
        }
      }}
      tabIndex={0}
    >
      <td>
        <div className="product-table-model">
          {model.businessLine?.imageUrl ? <ModelImage model={model} /> : <span className="product-model-monogram">{model.code.slice(0, 2).toUpperCase() || 'VM'}</span>}
          <div><strong>{modelShortLabel(model)}</strong><small>{model.name}</small></div>
        </div>
      </td>
      <td>{model.businessLine?.productIndustry?.name ?? 'Chưa phân ngành'}</td>
      <td><strong>{model.manufacturer || model.businessLine?.manufacturer || 'Chưa có hãng'}</strong><small>{productCategoryLabel(model.productCategory ?? model.businessLine?.productCategory)}</small></td>
      <td className="product-table-number">{stock?.total ?? 0}</td>
      <td className="product-table-number">{stock?.inStock ?? 0}</td>
      <td><span className={`product-model-status ${model.status === 'INACTIVE' ? 'is-inactive' : ''}`}><i aria-hidden="true" />{model.status === 'INACTIVE' ? 'Ngừng hoạt động' : 'Đang hoạt động'}</span></td>
      <td>
        {canAddProduct ? <Button className="product-model-add" asChild size="sm"><Link onClick={(event) => event.stopPropagation()} to={`/business-lines/add-product?modelId=${model.id}`}><PackagePlus size={15} />Thêm máy</Link></Button> : <span className="product-model-readonly">Chỉ xem</span>}
      </td>
    </tr>
  );
}

function ModelSearchSelect({
  disabled,
  models,
  onChange,
  value,
}: {
  disabled: boolean;
  models: MachineModel[];
  onChange: (value: string) => void;
  value: string;
}) {
  const selectedModel = models.find((model) => model.id === value) ?? null;
  const selectedLabel = selectedModel ? modelOptionLabel(selectedModel) : '';
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState(selectedLabel);
  const [dropdownStyle, setDropdownStyle] = useState<CSSProperties>({});
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) {
      setSearch(selectedLabel);
    }
  }, [open, selectedLabel]);

  const filteredModels = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    if (!keyword || keyword === selectedLabel.toLowerCase()) return models;

    return models.filter((model) =>
      [model.code, model.name, model.displayName, model.manufacturer, model.productLine, model.businessLine?.name, model.businessLine?.productIndustry?.name]
        .filter(Boolean)
        .some((item) => String(item).toLowerCase().includes(keyword)),
    );
  }, [models, search, selectedLabel]);

  useEffect(() => {
    if (!open) return;

    updateDropdownPosition();
    const handleLayoutChange = () => updateDropdownPosition();
    window.addEventListener('resize', handleLayoutChange);
    window.addEventListener('scroll', handleLayoutChange, true);

    return () => {
      window.removeEventListener('resize', handleLayoutChange);
      window.removeEventListener('scroll', handleLayoutChange, true);
    };
  }, [open, filteredModels.length]);

  function closeIfFocusLeaves(event: FocusEvent<HTMLDivElement>) {
    const nextTarget = event.relatedTarget;
    if (nextTarget instanceof Node && event.currentTarget.contains(nextTarget)) return;
    setOpen(false);
  }

  function updateDropdownPosition() {
    const rect = wrapperRef.current?.getBoundingClientRect();
    if (!rect) return;

    const gap = 6;
    const viewportPadding = 12;
    const spaceBelow = window.innerHeight - rect.bottom - viewportPadding;
    const spaceAbove = rect.top - viewportPadding;
    const openAbove = spaceBelow < 240 && spaceAbove > spaceBelow;
    const maxHeight = Math.max(180, Math.min(288, openAbove ? spaceAbove - gap : spaceBelow - gap));

    setDropdownStyle({
      left: rect.left,
      top: openAbove ? rect.top - gap - maxHeight : rect.bottom + gap,
      width: rect.width,
      maxHeight,
    });
  }

  return (
    <div className="relative" onBlur={closeIfFocusLeaves} ref={wrapperRef}>
      <div className="flex h-11 items-center gap-2 rounded-lg border border-input bg-white px-3 text-foreground transition focus-within:border-[#8d1825] focus-within:shadow-[0_0_0_3px_rgba(141,24,37,0.12)]">
          <Search className="shrink-0 text-[#667085]" size={16} />
        <Input
          className="min-w-0 flex-1 border-0 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
          disabled={disabled}
          onChange={(event) => {
            setSearch(event.target.value);
            setOpen(true);
            window.requestAnimationFrame(updateDropdownPosition);
          }}
          onFocus={() => {
            setOpen(true);
            window.requestAnimationFrame(updateDropdownPosition);
          }}
          placeholder="Tìm mã model, tên model hoặc hãng"
          value={open ? search : selectedLabel}
        />
        {selectedModel ? (
          <button
            className="shrink-0 rounded-lg border border-[#e2e8f0] bg-[#f8fafc] px-2 py-1 text-xs font-medium text-[#475467] hover:border-[#cbd5e1] hover:text-[#172033]"
            disabled={disabled}
            onClick={() => {
              onChange('');
              setSearch('');
              setOpen(true);
              window.requestAnimationFrame(updateDropdownPosition);
            }}
            type="button"
          >
            Đổi
          </button>
        ) : null}
      </div>
      {!value ? <Input className="pointer-events-none absolute h-px w-px opacity-0" required value="" onChange={() => null} /> : null}

      {open ? (
        <div className="fixed z-[80] overflow-hidden rounded-lg border border-[#d8e0ea] bg-white shadow-[0_18px_42px_rgba(23,32,42,0.16)]" style={dropdownStyle}>
          <div className="overflow-y-auto p-1" style={{ maxHeight: dropdownStyle.maxHeight }}>
            {filteredModels.map((model) => {
              const active = model.id === value;
              return (
                <button
                  className={`grid w-full gap-1 rounded-md px-3 py-2 text-left text-sm transition ${
                    active ? 'bg-[#f4f4f5] text-[#18181b]' : 'text-[#1f1f1f] hover:bg-[#fafafa]'
                  }`}
                  key={model.id}
                  onClick={() => {
                    onChange(model.id);
                    setSearch(modelOptionLabel(model));
                    setOpen(false);
                  }}
                  type="button"
                >
                  <strong>{modelShortLabel(model)}</strong>
                </button>
              );
            })}
            {!filteredModels.length ? (
              <div className="rounded-md px-3 py-4 text-center text-sm font-medium text-[#666666]">
                Không có model phù hợp.
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function ModelIndustryGroup({
  canAddProduct,
  catalogSearch,
  group,
  stockByModel,
}: {
  canAddProduct: boolean;
  catalogSearch: string;
  group: ModelIndustryGroupItem;
  stockByModel: Record<string, ModelStock>;
}) {
  const totalMachines = group.models.reduce((sum, model) => sum + (stockByModel[model.id]?.total ?? 0), 0);
  const inStock = group.models.reduce((sum, model) => sum + (stockByModel[model.id]?.inStock ?? 0), 0);

  return (
    <section className="overflow-hidden rounded-lg border border-[#d8e0ea] bg-white shadow-[0_1px_2px_rgba(24,24,27,0.04)]">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#eeeeee] bg-[#fafafa] px-4 py-3">
        <div>
          <span className="text-[12px] font-semibold text-[#666666]">{group.expertise || 'Ngành hàng'}</span>
          <h3 className="mt-1 text-xl font-semibold text-[#1f1f1f]">{group.name}</h3>
        </div>
        <div className="flex flex-wrap gap-2 text-xs font-medium">
          <span className="rounded-full border border-[#e5e5e5] bg-white px-2.5 py-1 text-[#333333]">{group.models.length} model</span>
          <span className="rounded-full border border-[#b9e8ca] bg-[#eefaf3] px-2.5 py-1 text-[#177245]">{inStock}/{totalMachines} còn kho</span>
        </div>
      </div>

      <div className="divide-y divide-[#eeeeee]">
        {group.models.map((model) => (
          <ModelCard
            canAddProduct={canAddProduct}
            catalogSearch={catalogSearch}
            key={model.id}
            model={model}
            stock={stockByModel[model.id]}
          />
        ))}
      </div>
    </section>
  );
}

function ModelCard({
  canAddProduct,
  catalogSearch,
  model,
  stock,
}: {
  canAddProduct: boolean;
  catalogSearch: string;
  model: MachineModel;
  stock?: ModelStock;
}) {
  const navigate = useNavigate();
  const total = stock?.total ?? 0;
  const inStock = stock?.inStock ?? 0;
  const ratio = total ? Math.round((inStock / total) * 100) : 0;
  const detailHref = `/business-lines/models/${model.id}${catalogSearch}`;

  return (
    <article
      className="grid min-w-0 cursor-pointer gap-4 px-4 py-3 transition hover:bg-[#fafafa] min-[1180px]:grid-cols-[minmax(280px,1fr)_160px_200px_auto] min-[1180px]:items-center"
      onClick={() => navigate(detailHref)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          navigate(detailHref);
        }
      }}
      tabIndex={0}
    >
      <div className="flex min-w-0 gap-3">
        <ModelImage model={model} />
        <div className="min-w-0">
          <strong className="block truncate text-base font-semibold text-[#1f1f1f]">{modelShortLabel(model)}</strong>
          <span className="mt-1 block truncate text-sm leading-5 text-[#666666]">{modelDetailLabel(model)}</span>
          <span className="mt-1 block text-xs font-medium text-[#18181b]">{model.businessLine?.name || 'Chưa có dòng sản phẩm'}</span>
        </div>
      </div>

      <div className="grid gap-1 text-sm">
        <span className="text-[12px] font-medium text-[#666666]">Hãng / loại</span>
        <strong className="truncate text-[#333333]">{model.manufacturer || 'Chưa có hãng'}</strong>
        <span className="truncate text-xs text-[#666666]">{[modelOrigin(model), productCategoryLabel(model.productCategory ?? model.businessLine?.productCategory)].filter(Boolean).join(' - ')}</span>
      </div>

      <div className="grid gap-2">
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="font-medium text-[#666666]">Tồn kho</span>
          <strong className="tabular-nums text-[#1f1f1f]">{inStock}/{total}</strong>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-[#eeeeee]">
          <div className="h-full rounded-full bg-[#18181b]" style={{ width: `${Math.max(ratio, total ? 7 : 0)}%` }} />
        </div>
      </div>

      <div className="flex flex-wrap justify-end gap-2">
        {canAddProduct ? (
          <Link className="primary-button compact" onClick={(event) => event.stopPropagation()} to={`/business-lines/add-product?modelId=${model.id}`}>
            <PackagePlus size={16} />
            Thêm sản phẩm
          </Link>
        ) : null}
      </div>
    </article>
  );
}

function ModelDetailBlock({
  canEditImage,
  detail,
  imageUrlDraft,
  loadingMachineDetail,
  loadingModelDetail,
  machineDetail,
  model,
  onImageUrlChange,
  onSaveImage,
  onSelectMachine,
  savingImage,
  selectedMachineId,
  stock,
}: {
  canEditImage: boolean;
  detail: MachineModelDetail | null;
  imageUrlDraft: string;
  loadingMachineDetail: boolean;
  loadingModelDetail: boolean;
  machineDetail: MachineDetail | null;
  model: MachineModel;
  onImageUrlChange: (value: string) => void;
  onSaveImage: () => void;
  onSelectMachine: (machineId: string) => void;
  savingImage: boolean;
  selectedMachineId: string;
  stock?: ModelStock;
}) {
  const machines = detail?.machines ?? [];
  const totalMachines = detail ? machines.length : stock?.total ?? 0;
  const warehouseQuantity = detail?.warehouseQuantity ?? stock?.inStock ?? 0;

  return (
    <Card className="overflow-hidden shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#eeeeee] p-5">
        <div className="flex min-w-0 gap-4">
          <ModelImage large model={model} />
          <div className="min-w-0">
            <span className="text-xs font-medium text-[#666666]">Chi tiết model</span>
            <h3 className="mt-1 text-xl font-medium text-[#1f1f1f]">{modelShortLabel(model)}</h3>
            <p className="mt-1 text-sm text-[#666666]">{modelDetailLabel(model)}</p>
            <div className="mt-3 flex flex-wrap gap-2 text-xs font-medium">
              <span className="rounded-full border border-[#b9e8ca] bg-[#eefaf3] px-2.5 py-1 text-[#177245]">{warehouseQuantity} máy còn kho</span>
              <span className="rounded-full border border-[#e5e5e5] bg-[#f4f7fb] px-2.5 py-1 text-[#333333]">{totalMachines} máy tổng</span>
              <span className="rounded-full border border-[#e5e5e5] bg-white px-2.5 py-1 text-[#333333]">{model.businessLine?.productIndustry?.name ?? 'Chưa phân ngành'}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="grid min-w-0 gap-4 p-5 min-[1380px]:grid-cols-[minmax(260px,340px)_minmax(0,1fr)]">
        <div className="grid min-w-0 gap-4 self-start">
          {canEditImage ? (
            <Card className="p-4 shadow-none">
              <label className="grid gap-2 text-sm font-semibold text-[#333333]">
                Ảnh model
                <Input
                  onChange={(event) => onImageUrlChange(event.target.value)}
                  placeholder="Dán URL ảnh model"
                  value={imageUrlDraft}
                />
              </label>
              <Button className="mt-3" disabled={savingImage} onClick={onSaveImage} type="button">
                {savingImage ? <Loader2 className="spin-icon" size={16} /> : <Save size={16} />}
                {savingImage ? 'Đang lưu' : 'Lưu hình ảnh'}
              </Button>
            </Card>
          ) : null}

          <div className="grid gap-2">
          <strong className="text-sm text-[#1f1f1f]">Danh sách serial</strong>

          <div className="grid max-h-[420px] gap-2 overflow-auto pr-1">
            {machines.map((machine) => (
              <button
                className={`rounded-lg border p-3 text-left ${
                  selectedMachineId === machine.id ? 'border-[#e4e4e7] bg-[#f4f4f5]' : 'border-[#e5e5e5] bg-[#fafafa] hover:border-[#18181b]'
                }`}
                key={machine.id}
                onClick={() => void onSelectMachine(machine.id)}
                type="button"
              >
                <strong className="block text-sm text-[#1f1f1f]">{machine.serialNumber}</strong>
                <span className="mt-1 block text-[13px] text-[#666666]">
                  {[machine.machineCode, inventoryLabel(machine.inventoryStatus), machine.customer?.name].filter(Boolean).join(' - ') || 'Chưa có thông tin thêm'}
                </span>
                <small className="mt-1 block text-xs text-[#666666]">{machine._count?.accessories ?? 0} phụ kiện</small>
              </button>
            ))}

            {!loadingModelDetail && machines.length === 0 ? <p className="rounded-lg bg-[#fafafa] p-4 text-sm text-[#666666]">Model này chưa có máy thực tế.</p> : null}
            {loadingModelDetail ? (
              <p className="rounded-lg bg-[#fafafa] p-4 text-sm font-semibold text-[#666666]">
                <Loader2 className="spin-icon mr-2 inline" size={16} />
                Đang tải máy
              </p>
            ) : null}
          </div>
          </div>
        </div>

        <MachineDetailPanel detail={machineDetail} loading={loadingMachineDetail} />
      </div>
    </Card>
  );
}

function MachineDetailPanel({ detail, loading }: { detail: MachineDetail | null; loading: boolean }) {
  if (loading) {
    return (
      <section className="rounded-lg border border-[#e5e5e5] bg-white p-6 text-sm font-semibold text-[#666666]">
        <Loader2 className="spin-icon mr-2 inline" size={18} />
        Đang tải chi tiết máy
      </section>
    );
  }

  if (!detail) {
    return (
      <section className="rounded-lg border border-[#e5e5e5] bg-white p-6 text-sm text-[#666666]">
        <span className="rounded-md bg-[#eef2f6] px-2 py-1 text-xs font-semibold text-[#475467]">Chưa chọn máy</span>
      </section>
    );
  }

  return (
    <section className="rounded-lg border border-[#e5e5e5] bg-white">
      <div className="border-b border-[#eeeeee] p-4">
        <span className="text-xs font-medium text-[#666666]">Chi tiết máy</span>
        <h2 className="mt-1 text-lg font-medium text-[#1f1f1f]">{detail.name || detail.serialNumber}</h2>
        <p className="mt-1 text-sm text-[#666666]">{[detail.machineCode, detail.modelName, detail.manufacturer].filter(Boolean).join(' - ')}</p>
      </div>

      <div className="grid gap-4 p-4">
        <div className="grid gap-3 md:grid-cols-2">
          <DetailItem label="Trạng thái kho" value={inventoryLabel(detail.inventoryStatus)} />
          <DetailItem label="Vận hành" value={statusLabel(detail.status)} />
          <DetailItem label="Ngày nhập kho" value={formatDate(detail.warehouseImportDate)} />
          <DetailItem label="Ngày lắp" value={formatDate(detail.installDate)} />
          <DetailItem label="Bắt đầu bảo hành" value={formatDate(detail.warrantyStartDate)} />
          <DetailItem label="Kết thúc bảo hành" value={formatDate(detail.warrantyEndDate)} />
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between gap-3">
            <strong className="text-sm text-[#1f1f1f]">Phụ kiện</strong>
            <span className="text-xs font-medium text-[#666666]">{detail.accessories?.length ?? 0} phụ kiện</span>
          </div>
          <div className="grid gap-2">
            {detail.accessories?.map((accessory) => (
              <div className="rounded-lg border border-[#e5e5e5] bg-[#fafafa] p-3" key={accessory.id}>
                <strong className="block text-sm text-[#1f1f1f]">{accessory.name}</strong>
                <span className="mt-1 block text-[13px] text-[#666666]">
                  {[accessory.serialNumber, accessory.code].filter(Boolean).join(' - ') || 'Chưa có S/N'}
                </span>
                <small className="mt-1 block text-xs text-[#666666]">{accessory.componentAccessory?.component?.name || accessory.note || 'Phụ kiện theo máy'}</small>
              </div>
            ))}
            {!detail.accessories?.length ? <p className="rounded-lg bg-[#fafafa] p-4 text-sm text-[#666666]">Máy này chưa khai báo phụ kiện.</p> : null}
          </div>
        </div>
      </div>
    </section>
  );
}
function DetailItem({ label, value }: { label: string; value?: string }) {
  return (
    <div className="rounded-lg border border-[#e5e5e5] bg-[#fafafa] p-3">
      <span className="block text-xs font-medium text-[#666666]">{label}</span>
      <strong className="mt-1 block text-sm text-[#1f1f1f]">{value || 'Chưa có'}</strong>
    </div>
  );
}

function industryTabClass(active: boolean) {
  return `inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg border px-3 text-sm font-medium transition ${
    active ? 'border-primary bg-primary/10 text-primary' : 'border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground'
  }`;
}

function ModelImage({ model, large = false, medium = false }: { model?: MachineModel | null; large?: boolean; medium?: boolean }) {
  const [hasError, setHasError] = useState(false);
  const imageUrl = model?.businessLine?.imageUrl;
  const sizeClass = large ? 'h-28 w-28' : medium ? 'h-20 w-20' : 'h-12 w-12';

  useEffect(() => {
    setHasError(false);
  }, [imageUrl]);

  if (!imageUrl || hasError) {
    return (
      <span className={`${sizeClass} flex shrink-0 items-center justify-center rounded-lg border border-[#e5e5e5] bg-[#f4f7fb] text-[#8a8a8a]`}>
        <ImageOff size={large ? 28 : medium ? 22 : 18} />
      </span>
    );
  }

  return (
    <span className={`${sizeClass} block shrink-0 overflow-hidden rounded-lg border border-[#e5e5e5] bg-white`}>
      <img alt={model?.name ?? ''} className="h-full w-full object-cover" onError={() => setHasError(true)} src={imageUrl} />
    </span>
  );
}

function getExpertiseGroups(user: ApiUser): ExpertiseGroup[] {
  const profile = user.engineerProfile;
  if (profile?.expertiseGroups?.length) return profile.expertiseGroups;
  return profile?.expertiseGroup ? [profile.expertiseGroup] : [];
}

function expertiseLabel(value?: ExpertiseGroup | null) {
  if (value === 'LAB_TESTING') return 'Xét nghiệm';
  if (value === 'IMAGING') return 'Chẩn đoán hình ảnh';
  if (value === 'PHYSIOTHERAPY') return 'VLTL';
  if (value === 'ICU') return 'ICU';
  return 'Chưa phân nhóm';
}

function productCategoryLabel(value?: string | null) {
  const labels: Record<string, string> = {
    ULTRASOUND: 'Siêu âm',
    LAB_TESTING: 'Xét nghiệm',
    BIOCHEMISTRY: 'Sinh hóa',
    IMMUNOLOGY: 'Miễn dịch',
    HEMATOLOGY: 'Huyết học',
    X_RAY: 'X-Quang',
    ENDOSCOPY: 'Nội soi',
    OTHER: 'Khác',
  };
  return value ? labels[value] ?? value : 'Chưa phân loại';
}

function inventoryLabel(value?: string | null) {
  const labels: Record<string, string> = {
    IN_STOCK: 'Trong kho',
    ACCESSORY_SPLIT: 'Tách phụ kiện',
    INSTALLED: 'Đã lắp',
    RESERVED: 'Đã giữ',
    RETURNED: 'Thu hồi',
    SOLD: 'Đã bán',
  };
  return value ? labels[value] ?? value : '';
}

function statusLabel(value?: string | null) {
  const labels: Record<string, string> = {
    ACTIVE: 'Đang hoạt động',
    MAINTENANCE: 'Bảo trì',
    REPAIRING: 'Đang sửa',
    INACTIVE: 'Ngừng hoạt động',
  };
  return value ? labels[value] ?? value : '';
}

function formatDate(value?: string | null) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('vi-VN');
}

function groupModelsByIndustry(models: MachineModel[]): ModelIndustryGroupItem[] {
  const groups = new Map<string, ModelIndustryGroupItem>();

  models.forEach((model) => {
    const industry = model.businessLine?.productIndustry;
    const id = industry?.id ?? '__unassigned__';
    const current = groups.get(id) ?? {
      id,
      name: industry?.name ?? 'Chưa phân ngành',
      expertise: expertiseLabel(industry?.expertiseGroup),
      models: [],
    };

    current.models.push(model);
    groups.set(id, current);
  });

  return Array.from(groups.values()).sort((a, b) => a.name.localeCompare(b.name, 'vi'));
}

function modelShortLabel(model: MachineModel) {
  return model.code || model.displayName || model.name;
}

function modelDetailLabel(model: MachineModel) {
  return [model.name, model.productLine, modelOrigin(model), model.businessLine?.name].filter(Boolean).join(' - ') || 'Chưa có mô tả model';
}

function modelOptionLabel(model: MachineModel) {
  return machineModelOptionLabel(model) || modelShortLabel(model);
}

function machineDefaultName(model: MachineModel) {
  return machineDisplayName(model) || modelShortLabel(model);
}

function buildStockByModel(models: MachineModel[], machines: CatalogMachine[]) {
  const allowedModelIds = new Set(models.map((model) => model.id));
  const stockByModel = models.reduce<Record<string, ModelStock>>((stock, model) => {
    stock[model.id] = { inStock: 0, total: 0 };
    return stock;
  }, {});

  machines.forEach((machine) => {
    if (!machine.machineModelId || !allowedModelIds.has(machine.machineModelId)) return;
    const current = stockByModel[machine.machineModelId] ?? { inStock: 0, total: 0 };
    current.total += 1;
    if (machine.inventoryStatus === 'IN_STOCK') current.inStock += 1;
    stockByModel[machine.machineModelId] = current;
  });

  return stockByModel;
}

function modelOrigin(model: MachineModel) {
  return model.countryOfOrigin || model.businessLine?.countryOfOrigin || '';
}

function buildProductOptions(models: MachineModel[]) {
  const products = new Map<string, { id: string; name: string }>();

  for (const model of models) {
    const product = model.businessLine;
    if (!product?.id) continue;
    products.set(product.id, {
      id: product.id,
      name: product.name,
    });
  }

  return [...products.values()].sort((first, second) => first.name.localeCompare(second.name, 'vi'));
}

function productNoteText(model: MachineModel) {
  return [model.note, model.businessLine?.note]
    .filter(Boolean)
    .flatMap((value) => String(value).split('\n'))
    .map((line) => line.trim())
    .filter((line) => line && !/import nhanh|nguồn:|vietmed\.vn|collections\/all/i.test(line))
    .join('\n');
}

function todayDateInputValue() {
  const date = new Date();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function emptyProductForm(machineModelId: string): ProductForm {
  return {
    machineModelId,
    machineRows: '',
    manufacturingDate: '',
    warehouseImportDate: todayDateInputValue(),
    accessoriesText: '',
  };
}

function parseProductMachineRows(value: string, isEndoscopy = false): ProductMachineRow[] {
  return parseProductMachineRowsForEditor(value).filter((row) => {
    if (row.serialNumber) return true;
    if (!isEndoscopy) return false;
    return Boolean(getEndoscopyMachineSerial(parseMachineAccessoriesInput(row.accessoriesText)));
  });
}

function parseProductMachineRowsForEditor(value: string): ProductMachineRow[] {
  if (!value.trim()) return [];

  try {
    const parsed = JSON.parse(value) as ProductMachineRow[];
    if (Array.isArray(parsed)) {
      return parsed.map((row) => ({
        serialNumber: String(row?.serialNumber ?? '').trim(),
        machineCode: String(row?.machineCode ?? '').trim(),
        name: String(row?.name ?? '').trim(),
        accessoriesText: String(row?.accessoriesText ?? ''),
      }));
    }
  } catch {
    // Fall back to the legacy pasted text format below.
  }

  return value
    .split('\n')
    .map((line) => {
      const [serialNumber = '', machineCode = '', name = ''] = line.split(/[|\t]/).map((part) => part.trim());
      return {
        serialNumber,
        machineCode,
        name,
        accessoriesText: '',
      };
    });
}

function serializeProductMachineRows(rows: ProductMachineRow[]) {
  const normalizedRows = rows.map((row) => ({
    serialNumber: row.serialNumber.trim(),
    machineCode: row.machineCode.trim(),
    name: row.name.trim(),
    accessoriesText: row.accessoriesText,
  }));

  return normalizedRows.some((row) => row.serialNumber || row.machineCode || row.name || row.accessoriesText) ? JSON.stringify(normalizedRows) : '';
}

function findDuplicatedSerial(rows: ProductMachineRow[], isEndoscopy = false) {
  const seen = new Set<string>();
  for (const row of rows) {
    const serialNumber = isEndoscopy ? getEndoscopyMachineSerial(parseMachineAccessoriesInput(row.accessoriesText)) : row.serialNumber;
    const key = serialNumber.toLowerCase();
    if (!key) continue;
    if (seen.has(key)) return serialNumber;
    seen.add(key);
  }
  return '';
}

function previewMachineCodeAt(baseCode: string, index: number) {
  if (!baseCode) return '';
  const match = baseCode.match(/^(.*-)(\d+)$/);
  if (!match) return index === 0 ? baseCode : `${baseCode}-${String(index + 1).padStart(3, '0')}`;

  const [, prefix, numberText] = match;
  const nextNumber = Number(numberText) + index;
  return `${prefix}${String(nextNumber).padStart(numberText.length, '0')}`;
}

function flattenTemplateAccessories(model?: MachineModel) {
  return (model?.components ?? []).flatMap((component) =>
    (component.accessories ?? component.ComponentAccessory ?? []).map((accessory) => ({
      ...accessory,
      componentName: component.name,
    })),
  );
}

function buildTemplateAccessoriesText(model: MachineModel) {
  return serializeMachineAccessories(
    flattenTemplateAccessories(model).map((accessory) => ({
      componentAccessoryId: accessory.id,
      code: accessory.code,
      name: accessory.code || accessory.name,
      quantity: accessory.quantity ?? 1,
      serialNumber: '',
    })),
  );
}

function parseTemplateAccessoryLines(value: string, model: MachineModel) {
  const templateAccessories = flattenTemplateAccessories(model);
  const parsed = parseMachineAccessoriesInput(value);

  return parsed.map((item) => {
    const template = templateAccessories.find((accessory) => accessory.code === item.code || accessory.id === item.componentAccessoryId);

    if (!template) return item;

    return {
      componentAccessoryId: template.id,
      code: template.code,
      name: template.code || template.name,
      quantity: item.quantity ?? template.quantity ?? 1,
      serialNumber: item.serialNumber,
    };
  });
}

const endoscopyCoreAccessoryNames = ['Bộ xử lý', 'Nguồn sáng'];

function getEndoscopyMachineSerial(accessories: Array<{ name?: string; code?: string; serialNumber?: string }>) {
  const processor = accessories.find((accessory) => accessory.name === 'Bộ xử lý' || accessory.code === 'Bộ xử lý');
  return processor?.serialNumber?.trim() || '';
}

function missingEndoscopyCoreSerials(accessories: Array<{ name?: string; code?: string; serialNumber?: string }>) {
  return endoscopyCoreAccessoryNames.filter((name) => {
    const accessory = accessories.find((item) => item.name === name || item.code === name);
    return !accessory?.serialNumber?.trim();
  });
}

function compactPayload(payload: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(payload).filter(([, value]) => {
      if (value === undefined || value === '') return false;
      if (Array.isArray(value) && value.length === 0) return false;
      return true;
    }),
  );
}

function buildCatalogSearch(industryId: string, query: string) {
  const params = new URLSearchParams();
  if (industryId && industryId !== allIndustriesKey) params.set('industry', industryId);
  if (query.trim()) params.set('q', query.trim());
  const value = params.toString();
  return value ? `?${value}` : '';
}
