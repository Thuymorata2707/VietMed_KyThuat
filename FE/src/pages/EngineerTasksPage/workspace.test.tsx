import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { apiFetchAllPages } from '../../api';
import { EngineerTasksPage } from './index';

vi.mock('../../api', () => ({
  apiFetch: vi.fn().mockResolvedValue([]),
  apiFetchAllPages: vi.fn(),
}));

function mount() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <EngineerTasksPage user={{ id: 'e', email: 'qa@example.invalid' }} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

it('cancels outstanding task and demo pages on navigation, and leaves the calendar usable', async () => {
  vi.mocked(apiFetchAllPages).mockImplementation(() => new Promise(() => {}));
  const { unmount } = mount();
  const calls = vi.mocked(apiFetchAllPages).mock.calls;
  expect(calls).toHaveLength(4);
  expect(screen.getByRole('button', { name: 'Làm mới' })).toBeDisabled();
  expect(screen.getByText('Hôm nay').parentElement).toHaveTextContent('—');
  const calendar = screen.getAllByRole('button').find((item) => item.textContent?.includes('Lịch'));
  expect(calendar).toBeDefined();
  fireEvent.click(calendar!);
  await waitFor(() => expect(screen.queryByText(/Đang tải việc được giao/)).toBeNull());
  unmount();
  expect(calls.every(([, , signal]) => signal?.aborted)).toBe(true);
});

it('distinguishes a failed request from zero work and retries on refresh', async () => {
  vi.mocked(apiFetchAllPages).mockRejectedValueOnce(new Error('offline')).mockResolvedValue([]);
  mount();
  expect(await screen.findByText('Không tải được việc được giao.')).toBeInTheDocument();
  expect(screen.queryByText('Chưa có công việc được giao')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Làm mới' }));
  expect(await screen.findByText('Chưa có công việc được giao')).toBeInTheDocument();
});
