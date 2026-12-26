import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { apiFetch, apiFetchAllPages } from '../../api';
import { ServiceTicketCreatePage } from './index';

vi.mock('../../api', async (original) => ({
  ...await original<typeof import('../../api')>(),
  apiFetch: vi.fn().mockResolvedValue({ data: [], code: 'R1' }),
  apiFetchAllPages: vi.fn().mockResolvedValue([]),
}));

it('waits for the records step before loading customers, machines and models', async () => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <ServiceTicketCreatePage user={{ id: 'e', roleName: 'engineer', email: 'qa@example.invalid' }} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  expect(apiFetchAllPages).not.toHaveBeenCalled();
  expect(vi.mocked(apiFetch).mock.calls.every(([path]) => path.startsWith('/repairs/next-code'))).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: /Tiếp tục/ }));
  await waitFor(() => expect(apiFetchAllPages).toHaveBeenCalledWith('/machine-models', 100, expect.any(AbortSignal)));
  expect(apiFetch).toHaveBeenCalledWith('/customers?limit=20', expect.anything());
  expect(apiFetch).toHaveBeenCalledWith(expect.stringContaining('/machines?limit=20'), expect.anything());
});
