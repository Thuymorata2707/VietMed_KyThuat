import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { DashboardPage } from './index';

vi.mock('../../api', () => ({
  apiFetch: vi.fn().mockRejectedValue(new Error('Mất kết nối')),
}));

it('does not report zero pending work while loading or after a failed request', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <DashboardPage role="admin" user={{ id: 'test', email: 'qa@example.invalid' }} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  expect(screen.getByText('Đang tải phiếu…')).toBeInTheDocument();
  expect(await screen.findByRole('alert')).toHaveTextContent('Mất kết nối');
  expect(screen.queryByText('Không có mục cần xử lý')).toBeNull();
  expect(screen.queryByText('Không có phiếu quá hạn')).toBeNull();
  expect(screen.queryByText('0')).toBeNull();
});
