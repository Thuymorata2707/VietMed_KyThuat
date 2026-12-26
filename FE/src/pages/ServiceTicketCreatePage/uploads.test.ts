import { describe, expect, it, vi } from 'vitest';
import { apiFetch } from '../../api';
import { sendUploads } from './uploads';

vi.mock('../../api', () => ({ apiFetch: vi.fn() }));

describe('Ticket attachments', () => {
  it('continues after an error and retries only the failed attachment', async () => {
    const queue = ['1', '2', '3'].map((name) => {
      const body = new FormData();
      const file = new File(['image'], name);
      body.append('file', file);
      return { id: 'ticket', code: 'SC-1', file, body };
    });
    vi.mocked(apiFetch).mockResolvedValueOnce({}).mockRejectedValueOnce(new Error('Offline')).mockResolvedValue({});
    const failed = await sendUploads(queue);
    expect(failed).toEqual([queue[1]]);
    expect(apiFetch).toHaveBeenCalledTimes(3);
    expect(await sendUploads(failed)).toEqual([]);
    expect(apiFetch).toHaveBeenLastCalledWith('/attachments', { method: 'POST', body: queue[1].body });
    expect(apiFetch).toHaveBeenCalledTimes(4);
  });
});
