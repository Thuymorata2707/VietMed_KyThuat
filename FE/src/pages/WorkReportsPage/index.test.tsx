import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { WorkReportsPage } from './index';

vi.mock('../../api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api')>()),
  apiFetch: async (path: string) => {
    if (path.startsWith('/users?')) return { data: [{ id: 'staff', email: 'staff@example.invalid' }] };
    return null;
  },
}));
vi.mock('../DailyWorkCalendarPage', () => ({ DailyWorkCalendarPage: () => <div>Lịch tháng</div> }));

function Location() {
  return <output data-testid="url">{useLocation().search}</output>;
}

it.each(['engineer', 'admin'] as const)('keeps the weekly tab selected when %s changes weeks', async (role) => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/daily-work?weekStart=2026-12-14']}>
        <WorkReportsPage currentRole={role} user={{ id: 'qa', email: 'qa@example.invalid' }} />
        <Location />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  const params = () => new URLSearchParams(screen.getByTestId('url').textContent ?? '');
  fireEvent.click(screen.getByRole('button', { name: 'Báo cáo tuần' }));
  if (role === 'admin') await waitFor(() => expect(params().get('userId')).toBe('staff'));
  fireEvent.click(screen.getByRole('button', { name: 'Tuần sau' }));
  await waitFor(() => expect(params().get('weekStart')).toBe('2026-12-21'));
  expect(params().get('tab')).toBe('weekly');
  expect(screen.getByRole('heading', { name: 'Báo cáo tuần' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Lịch công việc' }));
  expect(screen.getByText('Lịch tháng')).toBeInTheDocument();
});
