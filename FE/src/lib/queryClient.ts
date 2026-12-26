import { QueryCache, QueryClient } from '@tanstack/react-query';
import { ApiRequestError, clearToken } from '../api';

export const queryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (error) => {
      if (error instanceof ApiRequestError && error.statusCode === 401) {
        clearToken();
        queryClient.clear();
      }
    },
  }),
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: (failures, error) => failures < 1 && !(error instanceof ApiRequestError && error.statusCode < 500),
      staleTime: 30_000,
    },
    mutations: {
      retry: false,
    },
  },
});
