import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { apiFetch, apiFetchAllPages } from '../../api';
import { DailyWorkCalendarPage } from './index';

vi.mock('../../api', () => ({ apiFetch: vi.fn(), apiFetchAllPages: vi.fn() }));

const user = { id: 'qa', email: 'qa@example.invalid' };
const month = new Date().toLocaleDateString('sv-SE').slice(0, 7);
const workDate = month + '-16';
const note = { id: 'old', workDate, title: 'Công tác', type: 'BUSINESS_TRIP', status: 'PENDING' };
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const writes = () => vi.mocked(apiFetch).mock.calls.filter(([, init]) => init?.method);

// jsdom lacks the native modal methods. Chrome covers focus and Escape.
HTMLDialogElement.prototype.showModal ??= function () {
  this.setAttribute('open', '');
};
HTMLDialogElement.prototype.close ??= function () {
  this.removeAttribute('open');
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

function mount(role: 'admin' | 'engineer' = 'engineer', notes: (typeof note)[] = []) {
  vi.mocked(apiFetch).mockResolvedValue(notes);
  vi.mocked(apiFetchAllPages).mockResolvedValue([user]);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <DailyWorkCalendarPage currentRole={role} user={user} />
    </QueryClientProvider>,
  );
}

async function selectDay() {
  await waitFor(() => expect(button('Thêm lịch trong ngày')).toBeEnabled());
  const days = within(screen.getByRole('group', { name: 'Lịch tháng' })).getAllByRole('button');
  fireEvent.click(days[15]);
}

it('registers a morning trip on the selected date and blocks reversed hours', async () => {
  mount();
  await selectDay();
  fireEvent.click(button('Công tác'));
  fireEvent.click(button('Buổi sáng'));
  fireEvent.change(screen.getByLabelText('Kết thúc'), { target: { value: '07:00' } });
  fireEvent.click(button('Gửi duyệt'));
  expect(screen.getByRole('alert')).toHaveTextContent('Giờ kết thúc');
  expect(writes()).toHaveLength(0);
  fireEvent.click(button('Buổi sáng'));
  fireEvent.click(button('Gửi duyệt'));
  await screen.findByText('Đã đăng ký lịch.');
  expect(JSON.parse(String(writes()[0][1]?.body))).toMatchObject({
    workDate,
    type: 'BUSINESS_TRIP',
    startTime: '08:00',
    endTime: '12:00',
  });
});

it('updates the original record when moving it to another date', async () => {
  mount('engineer', [note]);
  await selectDay();
  fireEvent.click(button('Sửa'));
  fireEvent.click(button(/^Ngày làm việc/));
  fireEvent.click(within(screen.getByRole('dialog', { name: 'Chọn ngày' })).getByRole('button', { name: '15' }));
  fireEvent.click(button('Cập nhật'));
  await screen.findByText('Đã cập nhật lịch.');
  expect(writes()).toEqual([['/daily-work-notes/old', expect.objectContaining({ method: 'PATCH' })]]);
  expect(JSON.parse(String(writes()[0][1]?.body)).workDate).toBe(month + '-15');
});

it('keeps leave separate from scheduled work and cancels without a write', async () => {
  mount('engineer', [note]);
  await selectDay();
  fireEvent.click(button('Thêm lịch trong ngày'));
  fireEvent.click(button('Nghỉ phép'));
  fireEvent.click(button('Gửi duyệt'));
  expect(screen.getByRole('alert')).toHaveTextContent('Ngày này đã có lịch');
  fireEvent.click(button('Hủy'));
  expect(writes()).toHaveLength(0);
});

it('allows an admin to review a pending item for the selected person', async () => {
  mount('admin', [note]);
  await selectDay();
  expect(screen.getByLabelText('Chọn nhân sự')).toHaveValue(user.id);
  fireEvent.click(button('Duyệt'));
  await screen.findByText('Đã phê duyệt lịch công việc.');
  expect(writes()[0][0]).toBe('/daily-work-notes/old/review');
});

it('disables registration during loading and retries a failed request', async () => {
  vi.mocked(apiFetch).mockRejectedValueOnce(new Error('Lỗi tải lịch'));
  mount();
  expect(screen.getByRole('status')).toHaveTextContent('Đang tải lịch');
  await screen.findByText('Lỗi tải lịch');
  expect(button('Đăng ký lịch')).toBeDisabled();
  fireEvent.click(button('Thử lại'));
  await screen.findByText('Chưa có lịch');
  expect(button('Đăng ký lịch')).toBeEnabled();
});
