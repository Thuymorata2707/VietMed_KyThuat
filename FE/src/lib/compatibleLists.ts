import { ApiRequestError, apiFetch, apiFetchAllPages } from '../api';

// Only use this for fixed collection routes. A missing record must still surface as a 404.
export async function fetchCollection<T>(
  path: string,
  signal: AbortSignal | undefined,
  legacy: () => Promise<T>,
): Promise<T> {
  try {
    return await apiFetch<T>(path, { signal });
  } catch (error) {
    if (signal?.aborted || !(error instanceof ApiRequestError) || error.statusCode !== 404) throw error;
    return legacy();
  }
}

export function fetchOptions<T>(path: '/customers' | '/machines' | '/machine-models', signal?: AbortSignal) {
  return fetchCollection<T[]>(`${path}/options`, signal, () => apiFetchAllPages<T>(path, 100, signal));
}
