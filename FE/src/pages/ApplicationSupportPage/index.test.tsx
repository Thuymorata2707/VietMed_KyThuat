import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { apiFetch, type ApiUser } from '../../api';
import { ApplicationSupportPage } from './index';

vi.mock('../../api', async (original) => ({
  ...await original<typeof import('../../api')>(), apiFetch: vi.fn(),
}));

it('renders support results while the compact picker requests are pending', async () => {
  vi.mocked(apiFetch).mockImplementation((path) => path.startsWith('/application-support?')
    ? Promise.resolve({ data: [] }) : new Promise(() => {}));
  const user = { engineerProfile: { expertiseGroup: 'LAB_TESTING' } } as ApiUser;
  render(<QueryClientProvider client={new QueryClient()}>
    <MemoryRouter><ApplicationSupportPage currentRole="engineer" user={user} /></MemoryRouter>
  </QueryClientProvider>);
  expect(await screen.findByText(/Chưa có ca ứng dụng/)).toBeTruthy();
  for (const path of ['/customers/options', '/machines/options', '/machine-models/options']) {
    expect(apiFetch).toHaveBeenCalledWith(path, { signal: expect.any(AbortSignal) });
  }
});
