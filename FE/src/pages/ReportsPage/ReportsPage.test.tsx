import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { apiFetch } from '../../api';
import { ReportsPage } from './index';

vi.mock('../../api', () => ({
  apiFetch: vi.fn().mockRejectedValue(new Error('Không tải được báo cáo')),
}));

it('opens the overview first and keeps the ticket filter separate from statistics', async () => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/reports']}>
        <ReportsPage currentRole="admin" user={{ id: 'test', email: 'qa@example.invalid' }} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  const nav = within(screen.getByRole('navigation', { name: 'Góc nhìn báo cáo kỹ thuật' }));
  expect(nav.getAllByRole('link')[0]).toHaveTextContent('Tổng quan');
  expect(nav.getByRole('link', { current: 'page' })).toHaveTextContent('Tổng quan');
  expect(apiFetch).toHaveBeenCalledWith(expect.stringContaining('view=workspace'), expect.anything());
  const filter = screen.getByLabelText('Loại phiếu');
  expect(filter).toHaveDisplayValue('Tất cả loại phiếu');
  fireEvent.change(filter, { target: { value: 'repair' } });
  expect(apiFetch).toHaveBeenLastCalledWith(expect.stringContaining('scope=repair'), expect.anything());
  fireEvent.click(nav.getByText('Thống kê'));
  expect(screen.queryByLabelText('Loại phiếu')).toBeNull();
  expect(apiFetch).toHaveBeenLastCalledWith(expect.stringContaining('scope=statistics'), expect.anything());
  expect(await screen.findByText('Không tải được báo cáo')).toBeInTheDocument();
});

it('shows the engineer’s own overview and an empty period without misleading charts', async () => {
  vi.mocked(apiFetch).mockResolvedValueOnce({
    filters: { from: '2026-12-01', to: '2026-12-31' },
    summary: {
      total: 0, installations: 0, repairs: 0, maintenances: 0, demos: 0,
      deviceServiceTickets: 0, applicationSupport: 0, customers: 0, machines: 0, engineers: 0,
    },
    rows: [],
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/reports?engineerId=other']}>
        <ReportsPage currentRole="engineer" user={{ id: 'test', email: 'qa@example.invalid' }} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  expect(screen.getByText('Đang tổng hợp báo cáo')).toBeInTheDocument();
  expect(await screen.findByText('Chưa có công việc phát sinh trong kỳ này.')).toBeInTheDocument();
  expect(screen.getByRole('link', { current: 'page' })).toHaveTextContent('Cá nhân');
  expect(apiFetch).toHaveBeenLastCalledWith(expect.stringContaining('engineerId=test'), expect.anything());
  expect(screen.queryByRole('img')).toBeNull();
});

it('keeps group controls available during loading and errors, and separates focus from activation', async () => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/reports?view=statistics']}>
        <ReportsPage currentRole="admin" user={{ id: 'test', email: 'qa@example.invalid' }} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  const groups = within(screen.getByRole('navigation', { name: 'Nhóm thống kê' }));
  const service = groups.getByRole('button', { name: 'Sửa chữa và bảo trì' });
  const installation = groups.getByRole('button', { name: 'Lắp đặt' });
  expect(screen.getByRole('status')).toHaveTextContent('Đang tổng hợp báo cáo');
  service.focus();
  fireEvent.keyDown(service, { key: 'ArrowRight' });
  expect(installation).toHaveFocus();
  expect(service).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(installation);
  expect(await screen.findByText('Không tải được báo cáo')).toBeInTheDocument();
  expect(installation).toHaveFocus();
  expect(installation).toHaveAttribute('aria-pressed', 'true');
  fireEvent.keyDown(installation, { key: 'End' });
  expect(groups.getByText('Ngày công tác').closest('button')).toHaveFocus();
});

it('preserves the selected topic on a second tap and swaps only the relevant filters', async () => {
  vi.mocked(apiFetch).mockResolvedValueOnce({ filters: {}, rows: [] });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/reports?view=statistics&group=installation&topic=month']}>
        <ReportsPage currentRole="admin" user={{ id: 'test', email: 'qa@example.invalid' }} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  const heading = await screen.findByRole('heading', { name: 'Khối lượng theo tháng' });
  const groups = screen.getByRole('navigation', { name: 'Nhóm thống kê' });
  fireEvent.click(within(groups).getByText('Lắp đặt'));
  expect(heading).toBeInTheDocument();
  fireEvent.click(within(groups).getByText('Ngày công tác'));
  expect(screen.queryByLabelText('Mốc thống kê')).toBeNull();
  expect(screen.getByLabelText('Kỳ thống kê công tác')).toBeInTheDocument();
  fireEvent.click(within(groups).getByText('Sửa chữa và bảo trì'));
  expect(screen.getByLabelText('Mốc thống kê')).toBeInTheDocument();
  expect(screen.getByRole('navigation', { name: 'Nhóm thống kê' })).toBe(groups);
});
