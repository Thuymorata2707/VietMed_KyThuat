import { useEffect, useRef, type PointerEvent, type FocusEvent } from 'react';
import type { RoleName } from '../../auth/roles';

const pages = new Map<string, () => Promise<unknown>>([
  ['/service-tickets', () => import('../../pages/ServiceTicketsPage')],
  ['/service-tickets/create', () => import('../../pages/ServiceTicketCreatePage')],
  ['/customers', () => import('../../pages/AdminCrudPage')],
  ['/reports', () => import('../../pages/ReportsPage')],
  ['/daily-work', () => import('../../pages/WorkReportsPage')],
  ['/product-catalog', () => import('../../pages/ProductCatalogPortalPage')],
]);

export function pageForIntent(path: string, role: RoleName) {
  if (path !== '/my-tasks') return pages.get(path);
  if (role === 'admin') return () => import('../../pages/AdminWorkAssignmentPage');
  if (role === 'engineer') return () => import('../../pages/EngineerTasksPage');
}

function linkFor(target: EventTarget | null) {
  return target instanceof Element ? target.closest('a') : null;
}

// Warm only the route module. API requests stay inside the mounted page.
export function useNavigationIntent(role: RoleName) {
  const timer = useRef<number | undefined>(undefined);
  function cancel() {
    window.clearTimeout(timer.current);
  }
  useEffect(() => cancel, [role]);

  function prepare(event: PointerEvent | FocusEvent) {
    const link = linkFor(event.target);
    if (!link || link.origin !== location.origin || link.pathname === location.pathname) return;
    if (event.type === 'pointerover' && link === linkFor(event.relatedTarget)) return;
    cancel();
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    if (connection?.saveData || connection?.effectiveType?.includes('2g')) return;
    const load = pageForIntent(link.pathname, role);
    if (!load) return;
    const warm = () => void load().catch(() => undefined);
    if (event.type === 'pointerover') timer.current = window.setTimeout(warm, 100);
    else warm();
  }

  return {
    onFocus: prepare,
    onPointerDown: prepare,
    onPointerOver(event: PointerEvent) {
      if (event.pointerType === 'mouse') prepare(event);
    },
    onPointerOut(event: PointerEvent) {
      if (linkFor(event.target) !== linkFor(event.relatedTarget)) cancel();
    },
  };
}
