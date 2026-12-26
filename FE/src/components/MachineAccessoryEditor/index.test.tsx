import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { apiFetch } from '../../api';
import { MachineAccessoryEditor } from './index';

vi.mock('../../api', () => ({
  apiFetch: vi.fn().mockResolvedValue([{ id: 'probe', code: 'TEST-01', name: 'Probe' }]),
}));

it('only fetches the shared active probe list when an ultrasound editor is shown', async () => {
  const client = new QueryClient();
  const props = { value: '[{"name":"TEST-01"}]', onChange: vi.fn() };
  const panel = (probe: boolean) => (
    <QueryClientProvider client={client}>
      <MachineAccessoryEditor {...props} mode={probe ? 'probe' : 'generic'} />
      <MachineAccessoryEditor {...props} mode={probe ? 'probe' : 'endoscopy'} />
    </QueryClientProvider>
  );
  const { rerender } = render(panel(false));
  expect(apiFetch).not.toHaveBeenCalled();
  rerender(panel(true));
  expect(await screen.findAllByRole('option', { name: 'TEST-01' })).toHaveLength(2);
  expect(apiFetch).toHaveBeenCalledTimes(1);
});
