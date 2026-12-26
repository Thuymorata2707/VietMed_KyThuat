import { queryOptions } from '@tanstack/react-query';
import { apiFetch, type ApiUser } from '../api';

export const technicalOptions = queryOptions({
  queryKey: ['admin-users', 'technical-options'],
  queryFn: ({ signal }) => apiFetch<Pick<ApiUser, 'id' | 'email' | 'fullName'>[]>('/users/technical-options', { signal }),
});
