import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { apiFetch } from '@/api';
import { TicketPreviewModal } from './TicketPreviewModal';

vi.mock('@/api', () => ({ apiFetch: vi.fn() }));

const dialog = HTMLDialogElement.prototype;
const { showModal, close } = dialog;
beforeAll(() => {
  dialog.showModal = function () { this.open = true; };
  dialog.close = function () { this.open = false; };
});
afterAll(() => { Object.assign(dialog, { showModal, close }); });

function show(kind: 'maintenance' | 'installation' | 'repair') {
  const onClose = vi.fn();
  const view = render(
    <QueryClientProvider client={new QueryClient()}>
      <TicketPreviewModal item={{ id: '1', kind, title: 'Phiếu', status: 'PENDING', code: 'VM-01' }} onClose={onClose} />
    </QueryClientProvider>,
  );
  return { ...view, onClose };
}

it('loads repair details even when there is no linked machine', async () => {
  vi.mocked(apiFetch).mockResolvedValueOnce({
    modelName: 'BC-20S', serialNumber: 'SN-123', resultNote: 'Đã kiểm tra',
    customer: { name: 'PK A' }, reviewNote: '[DELETE_REQUEST]Trùng phiếu', reviewStatus: 'PENDING',
  });
  const { onClose, unmount } = show('repair');
  expect(screen.getByRole('status')).toBeInTheDocument();
  expect(await screen.findByText('SN-123')).toBeInTheDocument();
  expect(apiFetch).toHaveBeenCalledWith('/repairs/1', expect.anything());
  expect(screen.getByText('Trùng phiếu')).toBeInTheDocument();
  expect(screen.getByText('Đã kiểm tra')).toBeInTheDocument();
  expect(screen.queryByText('Phương pháp sửa chữa')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Đóng chi tiết' }));
  expect(onClose).toHaveBeenCalledOnce();
  unmount();
  expect(document.body.style.overflow).toBe('');
});

it('shows the planned installation model, handover and multiple devices', async () => {
  vi.mocked(apiFetch).mockResolvedValueOnce({
    plannedModelName: 'G1200', receiverRepresentative: 'Người nhận A',
    installedDeviceItems: [{ serialNumber: 'SN-A' }, { serialNumber: 'SN-B' }],
  });
  show('installation');
  expect(await screen.findByText('Người nhận A')).toBeInTheDocument();
  expect(apiFetch).toHaveBeenCalledWith('/installations/1', expect.anything());
  for (const value of ['G1200', 'SN-A', 'SN-B']) expect(screen.getByText(value)).toBeInTheDocument();
});

it('retries a failed maintenance request and displays each checklist once', async () => {
  vi.mocked(apiFetch).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({
    checklist: ['Vệ sinh máy'], nextDueDate: '2027-01-01', type: 'PERIODIC',
  });
  show('maintenance');
  fireEvent.click(await screen.findByRole('button', { name: 'Thử lại' }));
  expect(await screen.findByText('Vệ sinh máy')).toBeInTheDocument();
  expect(screen.getByText('Lịch bảo trì tiếp theo')).toBeInTheDocument();
  expect(apiFetch).toHaveBeenLastCalledWith('/maintenance/1', expect.anything());
});
