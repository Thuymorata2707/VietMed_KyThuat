import { afterEach, expect, it, vi } from 'vitest';
import { fetchDispatch } from './fetchDispatch';

afterEach(() => vi.unstubAllGlobals());

it('retries only the incompatible endpoint and preserves filters and pagination', async () => {
  const calls: URLSearchParams[] = [];
  vi.stubGlobal('fetch', async (url: string) => {
    const params = new URL(url, 'http://localhost').searchParams;
    calls.push(params);
    if (calls.length === 1) {
      return Response.json({ message: ['property dispatchBatchSize should not exist'] }, { status: 400 });
    }
    return Response.json({ data: [params.get('page')], meta: { totalPages: 2 } });
  });
  const signal = new AbortController().signal;
  expect(await fetchDispatch('/repairs', 'history', 'A & B', signal)).toEqual(['1', '2']);
  await fetchDispatch('/repairs', 'history', 'A & B', signal);
  await fetchDispatch('/maintenance', 'history', 'A & B', signal);
  expect(calls.map(p => p.get('dispatchBatchSize'))).toEqual(['500', null, null, null, null, '500', '500']);
  for (const params of calls) {
    expect(params.get('search')).toBe('A & B');
    expect(params.get('queue')).toBe('history');
    expect(params.get('view')).toBe('dispatch');
  }
});

it('does not mask other validation errors', async () => {
  const fetchMock = vi.fn(async () => Response.json({ message: 'invalid queue' }, { status: 400 }));
  vi.stubGlobal('fetch', fetchMock);
  await expect(fetchDispatch('/installations', 'active', '', new AbortController().signal))
    .rejects.toThrow('invalid queue');
  expect(fetchMock).toHaveBeenCalledTimes(1);
});
