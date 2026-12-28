import { ApiRequestError, apiFetchAllPages } from '../../api';

type DispatchEndpoint = '/repairs' | '/maintenance' | '/installations';
const legacyEndpoints = new Set<DispatchEndpoint>();

export async function fetchDispatch<T>(
  endpoint: DispatchEndpoint,
  queue: 'active' | 'history',
  search: string,
  signal: AbortSignal,
): Promise<T[]> {
  const params = new URLSearchParams({ view: 'dispatch', queue });
  if (search.trim()) params.set('search', search.trim());
  const path = `${endpoint}?${params}`;

  // During a rolling deployment, individual list endpoints may still use the old DTO.
  if (!legacyEndpoints.has(endpoint)) {
    try {
      return await apiFetchAllPages<T>(`${path}&dispatchBatchSize=500`, 100, signal);
    } catch (error) {
      if (signal.aborted || !(error instanceof ApiRequestError) || error.statusCode !== 400 ||
          error.message.trim() !== 'property dispatchBatchSize should not exist') {
        throw error;
      }
      legacyEndpoints.add(endpoint);
    }
  }
  return apiFetchAllPages<T>(path, 100, signal);
}
