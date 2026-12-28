import { afterEach, expect, it, vi } from 'vitest';
import { fetchCatalogOverview } from './catalogOverview';
import { fetchOptions } from './compatibleLists';

afterEach(() => vi.unstubAllGlobals());

it('rebuilds catalog totals across legacy pages when the overview route is missing', async () => {
  vi.stubGlobal('fetch', async (url: string) => {
    const { pathname, searchParams } = new URL(url, 'http://localhost');
    if (pathname.endsWith('/machines/catalog-overview')) {
      return Response.json({ message: 'Machine not found' }, { status: 404 });
    }
    if (pathname.endsWith('/product-industries')) return Response.json({ data: [{ id: 'industry' }] });
    if (pathname.endsWith('/business-lines')) return Response.json([{ id: 'line' }]);
    if (pathname.endsWith('/machine-models')) return Response.json({ data: [{ id: 'a' }, { id: 'b' }] });
    if (pathname.endsWith('/machines')) {
      const data = searchParams.get('page') === '1'
        ? [{ machineModelId: 'a', inventoryStatus: 'IN_STOCK' }, { machineModelId: null }]
        : [{ machineModelId: 'a', inventoryStatus: 'INSTALLED' }, { machineModelId: 'unknown' }];
      return Response.json({ data, meta: { totalPages: 2 } });
    }
    throw new Error(pathname);
  });
  expect(await fetchCatalogOverview(new AbortController().signal)).toEqual({
    industries: [{ id: 'industry' }], businessLines: [{ id: 'line' }],
    models: [{ id: 'a' }, { id: 'b' }],
    stockByModel: { a: { total: 2, inStock: 1 }, b: { total: 0, inStock: 0 } },
  });
});

it.each(['/machines', '/customers', '/machine-models'] as const)('supports legacy %s options', async (path) => {
  vi.stubGlobal('fetch', async (url: string) => url.endsWith('/options')
    ? Response.json({}, { status: 404 }) : Response.json({ data: [{ id: 'a' }] }));
  expect(await fetchOptions(path)).toEqual([{ id: 'a' }]);
});

it('does not retry permission failures through other routes', async () => {
  const fetchMock = vi.fn(async () => Response.json({}, { status: 403 }));
  vi.stubGlobal('fetch', fetchMock);
  await expect(fetchCatalogOverview(new AbortController().signal)).rejects.toMatchObject({ statusCode: 403 });
  expect(fetchMock).toHaveBeenCalledTimes(1);
});
