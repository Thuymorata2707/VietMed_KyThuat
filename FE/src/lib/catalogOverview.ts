import { apiFetch, apiFetchAllPages } from '../api';
import { fetchCollection } from './compatibleLists';

export type ExpertiseGroup = 'IMAGING' | 'LAB_TESTING' | 'PHYSIOTHERAPY' | 'ICU';

export type ProductIndustry = {
  id: string;
  code: string;
  name: string;
  expertiseGroup: ExpertiseGroup;
  status?: string;
};

export type BusinessLine = {
  id: string;
  code: string;
  name: string;
  imageUrl?: string | null;
  manufacturer?: string | null;
  productCategory?: string | null;
  countryOfOrigin?: string | null;
  productIndustry?: ProductIndustry | null;
};

export type MachineModel = {
  id: string;
  code: string;
  name: string;
  displayName?: string | null;
  status?: 'ACTIVE' | 'INACTIVE';
  manufacturer?: string | null;
  countryOfOrigin?: string | null;
  productLine?: string | null;
  productCategory?: string | null;
  businessLine?: BusinessLine | null;
};

export type ModelStock = {
  inStock: number;
  total: number;
};

export type ProductCatalogOverview = {
  businessLines: BusinessLine[];
  industries: ProductIndustry[];
  models: MachineModel[];
  stockByModel: Record<string, ModelStock>;
};

type CatalogMachine = { machineModelId?: string | null; inventoryStatus?: string | null };

export function fetchCatalogOverview(signal: AbortSignal) {
  return fetchCollection<ProductCatalogOverview>('/machines/catalog-overview', signal, async () => {
    const [industries, businessLines, models, machines] = await Promise.all([
      apiFetchAllPages<ProductIndustry>('/product-industries', 100, signal),
      apiFetch<BusinessLine[]>('/business-lines', { signal }),
      apiFetchAllPages<MachineModel>('/machine-models', 100, signal),
      apiFetchAllPages<CatalogMachine>('/machines', 100, signal),
    ]);
    const stockByModel = Object.fromEntries(models.map(({ id }) => [id, { inStock: 0, total: 0 }]));
    for (const { machineModelId, inventoryStatus } of machines) {
      if (!machineModelId || !Object.hasOwn(stockByModel, machineModelId)) continue;
      const stock = stockByModel[machineModelId];
      stock.total++;
      if (inventoryStatus === 'IN_STOCK') stock.inStock++;
    }
    return { industries, businessLines, models, stockByModel };
  });
}
