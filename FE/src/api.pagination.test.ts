import { afterEach, expect, it, vi } from 'vitest';
import { apiFetchAllPages } from './api';

afterEach(() => vi.unstubAllGlobals());

it('cancels every outstanding page when the dispatch filter changes', async () => {
  const controller = new AbortController();
  const signals: AbortSignal[] = [];
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
    signals.push(init.signal!);
    if (signals.length === 1) {
      return new Response(JSON.stringify({ data: [1], meta: { totalPages: 12 } }));
    }
    return new Promise<Response>((_, reject) => {
      init.signal!.addEventListener('abort', () => reject(init.signal!.reason), { once: true });
      if (signals.length === 6) controller.abort();
    });
  }));
  await expect(apiFetchAllPages('/repairs?queue=active', 100, controller.signal))
    .rejects.toMatchObject({ name: 'AbortError' });
  expect(signals).toHaveLength(6);
  expect(signals.slice(1).every((signal) => signal.aborted)).toBe(true);
});
