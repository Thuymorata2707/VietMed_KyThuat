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

it('separates installed machines from period activity and opens customer work', async () => {
  vi.mocked(apiFetch).mockResolvedValue({
    filters: { from: '2026-12-01', to: '2026-12-31' },
    fleet: [
      { id: 'a', name: 'Bệnh viện A', installed: 12, phone: '0912 345 678' },
      { id: 'b', name: 'Phòng khám B', installed: 1 },
    ],
    byCustomer: [{ id: 'b', label: 'Phòng khám B', total: 2, repair: 2, machines: 1 }],
    byMachine: [],
    rows: ['PENDING', 'COMPLETED'].map((status, index) => ({
      id: String(index), customerId: 'b', kind: 'repair', status, date: '2026-12-05',
    })),
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/reports?view=customers']}>
        <ReportsPage currentRole="admin" user={{ id: 'test', email: 'qa@example.invalid' }} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  expect(await screen.findByRole('link', { name: '0912345678' })).toHaveAttribute('href', 'tel:0912345678');
  expect(apiFetch).toHaveBeenCalledWith(expect.stringContaining('view=customers'), expect.anything());
  const ranking = screen.getByLabelText('Xếp hạng khách hàng');
  fireEvent.change(ranking, { target: { value: 'quiet' } });
  expect(screen.queryByText('2 việc')).toBeNull();
  fireEvent.change(ranking, { target: { value: 'open' } });
  expect(screen.getByText(/1 chưa xong/)).toBeInTheDocument();
  const search = screen.getByLabelText('Tìm khách hàng trong xếp hạng');
  fireEvent.change(search, { target: { value: 'benh vien' } });
  expect(screen.getByText('Không có khách hàng phù hợp.')).toBeInTheDocument();
  fireEvent.change(search, { target: { value: 'phong kham' } });
  fireEvent.click(screen.getByText('2 việc'));
  expect(screen.getByText(/1 máy đang lắp · 2 việc · 1 máy có việc trong kỳ/)).toBeInTheDocument();
});
