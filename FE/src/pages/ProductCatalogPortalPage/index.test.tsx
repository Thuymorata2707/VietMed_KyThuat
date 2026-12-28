import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { apiFetch, type ApiUser } from '../../api';
import { ProductCatalogPortalPage } from './index';

vi.mock('../../api', () => ({ apiFetch: vi.fn() }));

it('uses one catalog request and keeps the catalog visible during refresh', async () => {
  vi.mocked(apiFetch).mockResolvedValueOnce({
    industries: [], businessLines: [], models: [{ id: 'a', name: 'DC-30', code: 'DC30' }],
    stockByModel: { a: { total: 27, inStock: 3 } },
  }).mockImplementationOnce(() => new Promise(() => {}));
  render(<QueryClientProvider client={new QueryClient()}>
    <MemoryRouter><ProductCatalogPortalPage user={{ roleName: 'admin' } as ApiUser} /></MemoryRouter>
  </QueryClientProvider>);
  expect(screen.getAllByText('—')).toHaveLength(4);
  expect((await screen.findAllByText('27')).length).toBeGreaterThan(0);
  expect(apiFetch).toHaveBeenCalledTimes(1);
  expect(apiFetch).toHaveBeenCalledWith('/machines/catalog-overview', expect.anything());
  fireEvent.click(screen.getByRole('button', { name: 'Làm mới' }));
  expect(apiFetch).toHaveBeenCalledTimes(2);
  expect(screen.queryByText('Đang tải ngành hàng')).toBeNull();
});
