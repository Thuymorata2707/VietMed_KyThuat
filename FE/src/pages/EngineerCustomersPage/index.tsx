import { useMemo } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../api';
import { Notice } from '../../components/Notice';
import { PageFrame } from '../../components/PageFrame';
import { Card } from '../../components/ui/card';
import { CustomerDetailView, EmptyState } from './components';
import type { CustomerDetail } from './types';
import { buildOpenTasks, buildTimeline } from './utils';

export function EngineerCustomersPage() {
  const { customerId = '' } = useParams();
  const customerQuery = useQuery({
    enabled: Boolean(customerId),
    queryKey: ['customers', 'profile-detail', customerId],
    queryFn: () => apiFetch<CustomerDetail>(`/customers/${customerId}`),
  });

  const customer = customerQuery.data ?? null;
  const machines = customer?.machines ?? [];
  const timeline = useMemo(() => buildTimeline(machines, customer), [machines, customer]);
  const openTasks = useMemo(() => buildOpenTasks(machines, customer), [machines, customer]);
  const error = customerQuery.error instanceof Error ? customerQuery.error.message : '';

  return (
    <PageFrame>
      {error ? <Notice message={error} /> : null}
      <main className="min-w-0">
        {customer ? (
          <CustomerDetailView customer={customer} detailLoading={customerQuery.isFetching} machines={machines} openTasks={openTasks} timeline={timeline} />
        ) : (
          <Card className="grid min-h-[320px] place-items-center border-dashed p-8 text-center shadow-none">
            <EmptyState title={customerQuery.isFetching ? 'Đang tải hồ sơ khách hàng...' : 'Không tìm thấy hồ sơ khách hàng'} />
          </Card>
        )}
      </main>
    </PageFrame>
  );
}
