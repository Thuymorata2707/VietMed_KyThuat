import { Bell, Ellipsis, FileSpreadsheet, LogOut, Plus, Search, X } from 'lucide-react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, Route, Routes, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ApiUser, Paginated, apiFetch, clearToken, getApiBaseUrl } from '../../api';
import { getRoleName, roleLabel, type RoleName } from '../../auth/roles';
import { Brand } from '../../components/Brand';
import { RequireRole } from '../../components/RequireRole';
import { canAccessApplicationSupport, navGroupsForRole, navItemsForRole, type NavItem } from '../../config/navigation';
import { resources } from '../../config/resources';
import { adminCrudConfigs } from '../../config/adminCrud';
import { queryClient } from '../../lib/queryClient';
import { queryKeys } from '../../lib/queryKeys';
import { initials } from '../../utils/format';

const AccessDeniedPage = lazy(() => import('../../pages/AccessDeniedPage').then((module) => ({ default: module.AccessDeniedPage })));
const AccessoryInventoryPage = lazy(() => import('../../pages/AccessoryInventoryPage').then((module) => ({ default: module.AccessoryInventoryPage })));
const AccountSettingsPage = lazy(() => import('../../pages/AccountSettingsPage').then((module) => ({ default: module.AccountSettingsPage })));
const AdminCrudFormPage = lazy(() => import('../../pages/AdminCrudPage').then((module) => ({ default: module.AdminCrudFormPage })));
const AdminCrudPage = lazy(() => import('../../pages/AdminCrudPage').then((module) => ({ default: module.AdminCrudPage })));
const AdminRegionsPage = lazy(() => import('../../pages/AdminRegionsPage').then((module) => ({ default: module.AdminRegionsPage })));
const DataImportPage = lazy(() => import('../../pages/DataImportPage').then((module) => ({ default: module.DataImportPage })));
const AdminRolesPage = lazy(() => import('../../pages/AdminRolesPage').then((module) => ({ default: module.AdminRolesPage })));
const AdminUsersPage = lazy(() => import('../../pages/AdminUsersPage').then((module) => ({ default: module.AdminUsersPage })));
const AdminWorkAssignmentPage = lazy(() => import('../../pages/AdminWorkAssignmentPage').then((module) => ({ default: module.AdminWorkAssignmentPage })));
const ApplicationSupportPage = lazy(() => import('../../pages/ApplicationSupportPage').then((module) => ({ default: module.ApplicationSupportPage })));
const DashboardPage = lazy(() => import('../../pages/DashboardPage').then((module) => ({ default: module.DashboardPage })));
const DemoLoanCreatePage = lazy(() => import('../../pages/DemoLoanCreatePage').then((module) => ({ default: module.DemoLoanCreatePage })));
const EngineerCustomersPage = lazy(() => import('../../pages/EngineerCustomersPage').then((module) => ({ default: module.EngineerCustomersPage })));
const EngineerTasksPage = lazy(() => import('../../pages/EngineerTasksPage').then((module) => ({ default: module.EngineerTasksPage })));
const InstallationUpdatePage = lazy(() => import('../../pages/InstallationUpdatePage').then((module) => ({ default: module.InstallationUpdatePage })));
const InventoryMovementsPage = lazy(() => import('../../pages/InventoryMovementsPage').then((module) => ({ default: module.InventoryMovementsPage })));
const KnowledgeBasePage = lazy(() => import('../../pages/KnowledgeBasePage').then((module) => ({ default: module.KnowledgeBasePage })));
const MaintenanceUpdatePage = lazy(() => import('../../pages/MaintenanceUpdatePage').then((module) => ({ default: module.MaintenanceUpdatePage })));
const ProductAddPage = lazy(() => import('../../pages/ProductCatalogPage').then((module) => ({ default: module.ProductAddPage })));
const ProductCatalogPage = lazy(() => import('../../pages/ProductCatalogPage').then((module) => ({ default: module.ProductCatalogPage })));
const ProductCatalogPortalPage = lazy(() => import('../../pages/ProductCatalogPortalPage').then((module) => ({ default: module.ProductCatalogPortalPage })));
const ProductIndustryModelsPage = lazy(() => import('../../pages/ProductCatalogPortalPage').then((module) => ({ default: module.ProductIndustryModelsPage })));
const ProductModelDetailPage = lazy(() => import('../../pages/ProductCatalogPage').then((module) => ({ default: module.ProductModelDetailPage })));
const RepairUpdatePage = lazy(() => import('../../pages/RepairUpdatePage').then((module) => ({ default: module.RepairUpdatePage })));
const ReportsPage = lazy(() => import('../../pages/ReportsPage').then((module) => ({ default: module.ReportsPage })));
const ResourcePage = lazy(() => import('../../pages/ResourcePage').then((module) => ({ default: module.ResourcePage })));
const ServiceTicketCreatePage = lazy(() => import('../../pages/ServiceTicketCreatePage').then((module) => ({ default: module.ServiceTicketCreatePage })));
const ServiceTicketsPage = lazy(() => import('../../pages/ServiceTicketsPage').then((module) => ({ default: module.ServiceTicketsPage })));
const InstallationsPage = lazy(() => import('../../pages/ServiceTicketsPage').then((module) => ({ default: module.InstallationsPage })));
const TechnicalMachinesPage = lazy(() => import('../../pages/TechnicalMachinesPage').then((module) => ({ default: module.TechnicalMachinesPage })));
const WorkReportsPage = lazy(() => import('../../pages/WorkReportsPage').then((module) => ({ default: module.WorkReportsPage })));

type AppShellProps = {
  user: ApiUser;
  onLogout: () => void;
  onUserUpdated: (user: ApiUser) => void;
};

type NotificationItem = {
  id: string;
  title: string;
  message: string;
  href?: string | null;
  readAt?: string | null;
  createdAt: string;
  createdBy?: { fullName?: string | null; email?: string | null } | null;
};

export function AppShell({ user, onLogout, onUserUpdated }: AppShellProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const mainRef = useRef<HTMLElement>(null);
  const pointerWashRef = useRef<HTMLDivElement>(null);
  const [isNotificationOpen, setIsNotificationOpen] = useState(false);
  const [isSidebarSearchOpen, setIsSidebarSearchOpen] = useState(false);
  const [sidebarSearch, setSidebarSearch] = useState('');
  const [sidebarTooltip, setSidebarTooltip] = useState<{ path: string; label: string; top: number } | null>(null);
  const [isMobileMoreOpen, setIsMobileMoreOpen] = useState(false);
  const [notificationPage, setNotificationPage] = useState(1);
  const notificationRef = useRef<HTMLDivElement>(null);
  const notificationsPageKey = [...queryKeys.notifications.list, notificationPage] as const;
  const notificationsQuery = useQuery({
    queryKey: notificationsPageKey,
    enabled: isNotificationOpen,
    queryFn: () =>
      apiFetch<Paginated<NotificationItem>>(
        `/notifications?page=${notificationPage}&limit=20`,
      ),
    refetchInterval: 60_000,
  });
  const unreadCountQuery = useQuery({
    queryKey: queryKeys.notifications.unreadCount,
    queryFn: () => apiFetch<{ count: number }>('/notifications/unread-count'),
    refetchInterval: 60_000,
  });
  const notifications = notificationsQuery.data?.data ?? [];
  const markNotificationReadMutation = useMutation({
    mutationFn: (notificationId: string) => apiFetch(`/notifications/${notificationId}/read`, { method: 'PATCH' }),
    onMutate: async (notificationId) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.notifications.list });
      const previous = queryClient.getQueryData<Paginated<NotificationItem>>(notificationsPageKey);
      queryClient.setQueryData<Paginated<NotificationItem>>(notificationsPageKey, (current) =>
        current
          ? {
              ...current,
              data: current.data.map((item) =>
                item.id === notificationId
                  ? { ...item, readAt: item.readAt ?? new Date().toISOString() }
                  : item,
              ),
            }
          : current,
      );
      return { previous };
    },
    onError: (_error, _notificationId, context) => {
      queryClient.setQueryData(notificationsPageKey, context?.previous);
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.notifications.list });
      void queryClient.invalidateQueries({ queryKey: queryKeys.notifications.unreadCount });
    },
  });
  const markAllNotificationsReadMutation = useMutation({
    mutationFn: () => apiFetch('/notifications/read-all', { method: 'PATCH' }),
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: queryKeys.notifications.list });
      const previous = queryClient.getQueryData<Paginated<NotificationItem>>(notificationsPageKey);
      const now = new Date().toISOString();
      queryClient.setQueryData<Paginated<NotificationItem>>(notificationsPageKey, (current) =>
        current
          ? {
              ...current,
              data: current.data.map((item) => ({
                ...item,
                readAt: item.readAt ?? now,
              })),
            }
          : current,
      );
      return { previous };
    },
    onError: (_error, _variables, context) => {
      queryClient.setQueryData(notificationsPageKey, context?.previous);
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.notifications.list });
      void queryClient.invalidateQueries({ queryKey: queryKeys.notifications.unreadCount });
    },
  });
  const role = getRoleName(user);
  const visibleNavItems = navItemsForRole(role, user);
  const visibleNavGroups = navGroupsForRole(role, user).filter((group) => group.items.length > 0);
  const topNavPaths = role === 'admin'
    ? ['/', '/my-tasks', '/service-tickets', '/customers', '/product-catalog', '/reports']
    : role === 'engineer'
      ? ['/', '/my-tasks', '/service-tickets', '/customers', '/product-catalog', '/reports']
      : ['/', '/service-tickets', '/customers', '/product-catalog', '/reports'];
  const topNavItems = topNavPaths
    .map((path) => visibleNavItems.find((item) => item.path === path))
    .filter((item): item is NavItem => Boolean(item));
  const topNavPathsSet = new Set(topNavItems.map((item) => item.path));
  const secondaryNavGroups = visibleNavGroups
    .map((group) => ({ ...group, items: group.items.filter((item) => !topNavPathsSet.has(item.path)) }))
    .filter((group) => group.items.length > 0);
  const sidebarSearchResults = visibleNavItems.filter((item) =>
    item.label.toLocaleLowerCase('vi').includes(sidebarSearch.trim().toLocaleLowerCase('vi')),
  );
  const mobilePrimaryPaths = role === 'engineer'
    ? ['/', '/my-tasks', '/service-tickets', '/daily-work']
    : role === 'admin'
      ? ['/', '/my-tasks', '/service-tickets', '/customers']
      : ['/', '/service-tickets', '/customers', '/reports'];
  const mobilePrimaryItems = mobilePrimaryPaths
    .map((path) => visibleNavItems.find((item) => item.path === path))
    .filter((item): item is NavItem => Boolean(item));
  const mobileMoreActive = isMobileMoreOpen || !mobilePrimaryItems.some((item) => navItemMatchesPath(item, location.pathname));
  const unreadCount = unreadCountQuery.data?.count ?? 0;

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
    setIsMobileMoreOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const wash = pointerWashRef.current;
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const hasFinePointer = window.matchMedia('(pointer: fine)').matches;
    if (!wash || prefersReducedMotion || !hasFinePointer) return;

    let frame = 0;
    let hideTimer = 0;
    let pointerX = 0;
    let pointerY = 0;

    function trackPointer(event: PointerEvent) {
      if (event.pointerType !== 'mouse') return;
      pointerX = event.clientX;
      pointerY = event.clientY;
      if (!frame) {
        frame = window.requestAnimationFrame(() => {
          wash?.style.setProperty('--pointer-x', `${pointerX}px`);
          wash?.style.setProperty('--pointer-y', `${pointerY}px`);
          wash?.setAttribute('data-visible', 'true');
          frame = 0;
        });
      }
      window.clearTimeout(hideTimer);
      hideTimer = window.setTimeout(() => wash?.removeAttribute('data-visible'), 650);
    }

    window.addEventListener('pointermove', trackPointer, { passive: true });
    return () => {
      window.removeEventListener('pointermove', trackPointer);
      window.cancelAnimationFrame(frame);
      window.clearTimeout(hideTimer);
    };
  }, []);

  useEffect(() => {
    const url = `${getApiBaseUrl()}/notifications/stream`;
    const events = new EventSource(url, { withCredentials: true });

    function refreshRealtimeQueries() {
      void queryClient.invalidateQueries({ queryKey: queryKeys.notifications.list });
      void queryClient.invalidateQueries({ queryKey: queryKeys.notifications.unreadCount });
      void queryClient.invalidateQueries({ queryKey: ['dashboard', 'overview'] });
      void queryClient.invalidateQueries({ queryKey: ['work-assignments', 'dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['daily-work', 'notes'] });
      void queryClient.invalidateQueries({ queryKey: ['daily-reports', 'report'] });
      void queryClient.invalidateQueries({ queryKey: ['weekly-reports', 'report'] });
      void queryClient.invalidateQueries({ queryKey: ['weekly-reports', 'daily-rows'] });
      void queryClient.invalidateQueries({ queryKey: ['weekly-reports', 'ticket-rows'] });
      void queryClient.invalidateQueries({ queryKey: ['knowledge', 'articles'] });
      void queryClient.invalidateQueries({ queryKey: ['work-operations', 'used-parts-summary'] });
    }

    events.addEventListener('notification', refreshRealtimeQueries);
    events.onerror = () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.notifications.list });
    };

    return () => {
      events.removeEventListener('notification', refreshRealtimeQueries);
      events.close();
    };
  }, [user.id]);

  useEffect(() => {
    if (!isNotificationOpen) {
      return;
    }

    function closeNotificationOnOutsideClick(event: PointerEvent) {
      const target = event.target;

      if (target instanceof Node && notificationRef.current?.contains(target)) {
        return;
      }

      setIsNotificationOpen(false);
    }

    document.addEventListener('pointerdown', closeNotificationOnOutsideClick);
    return () => document.removeEventListener('pointerdown', closeNotificationOnOutsideClick);
  }, [isNotificationOpen]);

  function logout() {
    clearToken();
    queryClient.clear();
    onLogout();
    navigate('/login');
  }

  async function openNotification(notification: NotificationItem) {
    if (!notification.readAt) {
      await markNotificationReadMutation.mutateAsync(notification.id).catch(() => null);
    }

    setIsNotificationOpen(false);
    if (notification.href) {
      navigate(notification.href);
    }
  }

  async function markAllNotificationsRead() {
    await markAllNotificationsReadMutation.mutateAsync().catch(() => null);
  }

  return (
    <div className="app-shell grid min-h-screen min-h-dvh w-full grid-cols-[88px_minmax(0,1fr)] overflow-x-hidden max-[1180px]:grid-cols-1 min-[1181px]:h-screen min-[1181px]:overflow-hidden">
      <div aria-hidden="true" className="app-pointer-wash" ref={pointerWashRef} />
      <aside className="app-sidebar flex min-h-0 flex-col items-center gap-4 overflow-visible overscroll-contain">
        <button
          aria-expanded={isSidebarSearchOpen}
          aria-label={isSidebarSearchOpen ? 'Đóng tìm kiếm' : 'Tìm kiếm điều hướng'}
          className="app-sidebar-search"
          onClick={() => { setIsSidebarSearchOpen((open) => !open); setSidebarSearch(''); }}
          title="Tìm kiếm"
          type="button"
        >
          {isSidebarSearchOpen ? <X aria-hidden="true" size={20} /> : <Search aria-hidden="true" size={20} />}
        </button>
        {isSidebarSearchOpen ? (
          <div className="app-sidebar-search-popover">
            <label className="app-sidebar-search-input-wrap">
              <Search aria-hidden="true" size={17} />
              <input autoFocus onChange={(event) => setSidebarSearch(event.target.value)} onKeyDown={(event) => { if (event.key === 'Escape') setIsSidebarSearchOpen(false); }} placeholder="Tìm trang..." value={sidebarSearch} />
            </label>
            <div className="app-sidebar-search-results">
              {sidebarSearchResults.length ? sidebarSearchResults.map((item) => (
                <Link key={item.path} onClick={() => setIsSidebarSearchOpen(false)} to={item.path}>
                  <span>{item.icon}</span><span>{item.label}</span>
                </Link>
              )) : <p>Không tìm thấy mục phù hợp</p>}
            </div>
          </div>
        ) : null}
        <nav aria-label="Điều hướng bổ sung" className="app-secondary-nav min-h-0 flex-1 overflow-y-auto">
          {secondaryNavGroups.map((group) => {
            const itemList = (
              <div className="app-secondary-links">
                {group.items.map((item) => {
                  const isActive = navItemMatchesPath(item, location.pathname);
                  return (
                    <Link
                      aria-label={item.label}
                      aria-current={isActive ? 'page' : undefined}
                      className={`app-secondary-link${isActive ? ' is-active' : ''}`}
                      key={`${group.label}:${item.path}`}
                      onBlur={() => setSidebarTooltip(null)}
                      onFocus={(event) => {
                        const rect = event.currentTarget.getBoundingClientRect();
                        setSidebarTooltip({ path: item.path, label: item.label, top: rect.top + rect.height / 2 });
                      }}
                      onPointerEnter={(event) => {
                        const rect = event.currentTarget.getBoundingClientRect();
                        setSidebarTooltip({ path: item.path, label: item.label, top: rect.top + rect.height / 2 });
                      }}
                      onPointerLeave={() => setSidebarTooltip(null)}
                      to={item.path}
                    >
                      <span className="app-secondary-link-icon">{item.icon}</span>
                      {sidebarTooltip?.path === item.path ? (
                        <span aria-hidden="true" className="app-sidebar-tooltip" style={{ top: sidebarTooltip.top }}>
                          {sidebarTooltip.label}
                        </span>
                      ) : null}
                    </Link>
                  );
                })}
              </div>
            );

            return (
              <div className="app-secondary-group" key={group.label}>
                {itemList}
              </div>
            );
          })}
        </nav>

        <div className="app-sidebar-account mt-auto grid w-full shrink-0 gap-2 border-t pt-4 max-[1180px]:hidden">
          <Link aria-label={`Tài khoản: ${user.fullName || user.email}`} className="flex justify-center rounded-full p-1.5" title="Thiết lập tài khoản" to="/account-settings">
            <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full border bg-white text-[13px] font-medium text-[#1f1f1f]">
              {user.engineerProfile?.photoUrl ? (
                <img alt={user.fullName || user.email} className="h-full w-full object-cover" src={user.engineerProfile.photoUrl} />
              ) : (
                initials(user.fullName || user.email)
              )}
            </div>
          </Link>
          <button aria-label="Đăng xuất" className="inline-flex min-h-10 items-center justify-center rounded-full bg-transparent px-3 text-[13px] font-medium" onClick={logout} title="Đăng xuất" type="button">
            <LogOut size={17} />
          </button>
        </div>
      </aside>

      <main ref={mainRef} id="main-content" className="min-w-0 overflow-x-hidden overscroll-contain bg-transparent [&>*]:min-w-0 min-[1181px]:h-screen min-[1181px]:overflow-y-auto">
        <header className="app-header app-topbar sticky top-0 z-[2] min-h-[82px] px-7 [transform:translateZ(0)] [will-change:transform] max-[1366px]:px-5 max-[1180px]:min-h-[68px] max-sm:gap-3 max-sm:px-4">
          <div className="app-topbar-brand"><Brand size="large" /></div>
          <nav aria-label="Điều hướng chính" className="app-top-nav">
            {topNavItems.map((item) => (
              <Link
                aria-current={navItemMatchesPath(item, location.pathname) ? 'page' : undefined}
                className={navItemMatchesPath(item, location.pathname) ? 'is-active' : ''}
                key={item.path}
                to={item.path}
              >
                {topNavLabel(item.path, role)}
              </Link>
            ))}
          </nav>
          <div className="app-topbar-actions flex min-w-0 items-center justify-end gap-2.5">
            {role === 'admin' || role === 'engineer' ? (
              <Link
                aria-label="Tạo phiếu"
                className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-full bg-[#8d1825] px-4 text-[13px] font-semibold text-white shadow-none transition hover:bg-[#75131f]"
                to="/service-tickets/create"
              >
                <Plus size={16} />
                <span>Tạo phiếu</span>
              </Link>
            ) : null}
            <span className="app-role-pill">{roleLabel(role)}</span>
            <div className="relative" ref={notificationRef}>
              <button
                aria-label="Thông báo"
                className="relative inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#e5e5e5] bg-white text-[#333333] shadow-[0_1px_2px_rgba(24,24,27,0.05)] hover:-translate-y-px hover:border-[#e4e4e7] hover:bg-[#f4f4f5] hover:text-[#18181b]"
                onClick={() => {
                  setNotificationPage(1);
                  setIsNotificationOpen((value) => !value);
                }}
                title="Thông báo"
                type="button"
              >
                <Bell size={18} />
                {unreadCount ? (
                  <span className="absolute -right-1 -top-1 inline-flex min-w-5 items-center justify-center rounded-full bg-[#18181b] px-1.5 text-[11px] font-medium leading-5 text-white">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                ) : null}
              </button>
              {isNotificationOpen ? (
                <div className="absolute right-0 top-[calc(100%+8px)] z-30 grid w-[360px] max-w-[calc(100vw-32px)] gap-2 rounded-lg border border-[#e5e5e5] bg-white p-3 shadow-[0_18px_46px_rgba(24,24,27,0.16)]">
                  <div className="flex items-center justify-between gap-3 border-b border-[#eeeeee] pb-2">
                    <strong className="text-sm text-[#1f1f1f]">Thông báo</strong>
                    <button className="text-xs font-medium text-[#18181b]" onClick={markAllNotificationsRead} type="button">
                      Đã đọc tất cả
                    </button>
                  </div>
                  <div className="grid max-h-[360px] gap-1 overflow-y-auto">
                    {notifications.map((notification) => (
                      <button
                        className={`grid gap-1 rounded-lg p-3 text-left hover:bg-[#f4f4f5] ${notification.readAt ? 'bg-white' : 'bg-[#f4f4f5]'}`}
                        key={notification.id}
                        onClick={() => void openNotification(notification)}
                        type="button"
                      >
                        <span className="text-sm font-medium text-[#1f1f1f]">{notification.title}</span>
                        <span className="text-[13px] leading-snug text-[#666666]">{notification.message}</span>
                        <span className="text-xs font-medium text-[#8a8a8a]">{formatNotificationDate(notification.createdAt)}</span>
                      </button>
                    ))}
                    {notifications.length === 0 ? (
                      <div className="grid min-h-24 place-items-center rounded-lg bg-[#fafafa] text-sm text-[#666666]">
                        Chưa có thông báo.
                      </div>
                    ) : null}
                  </div>
                  {(notificationsQuery.data?.meta?.totalPages ?? 0) > 1 ? (
                    <div className="flex items-center justify-between border-t border-[#eeeeee] pt-2 text-xs text-[#666666]">
                      <button
                        className="rounded px-2 py-1 font-semibold disabled:opacity-40"
                        disabled={notificationPage <= 1 || notificationsQuery.isFetching}
                        onClick={() => setNotificationPage((current) => Math.max(1, current - 1))}
                        type="button"
                      >
                        Mới hơn
                      </button>
                      <span>
                        Trang {notificationsQuery.data?.meta?.page ?? notificationPage}/
                        {notificationsQuery.data?.meta?.totalPages ?? 1}
                      </span>
                      <button
                        className="rounded px-2 py-1 font-semibold disabled:opacity-40"
                        disabled={
                          notificationsQuery.isFetching ||
                          notificationPage >= (notificationsQuery.data?.meta?.totalPages ?? 0)
                        }
                        onClick={() => setNotificationPage((current) => current + 1)}
                        type="button"
                      >
                        Cũ hơn
                      </button>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
            <Link
              className="inline-flex h-[38px] w-[38px] items-center justify-center overflow-hidden rounded-lg border border-[#e5e5e5] bg-white text-[#1f1f1f] shadow-[0_1px_2px_rgba(24,24,27,0.05)] hover:-translate-y-px hover:border-[#e4e4e7]"
              title="Tài khoản"
              to="/account-settings"
            >
              {user.engineerProfile?.photoUrl ? (
                <img alt={user.fullName || user.email} className="h-full w-full object-cover" src={user.engineerProfile.photoUrl} />
              ) : (
                <span className="flex h-full w-full items-center justify-center bg-[#fafafa] text-[12px] font-medium">
                  {initials(user.fullName || user.email)}
                </span>
              )}
            </Link>
            <button
              aria-label="Đăng xuất"
              className="hidden h-[38px] w-[38px] items-center justify-center rounded-lg border border-[#e5e5e5] bg-white text-[#333333] hover:bg-[#f4f4f5] max-[1180px]:inline-flex min-[1181px]:hidden"
              onClick={logout}
              title="Đăng xuất"
              type="button"
            >
              <LogOut size={17} />
            </button>
          </div>
        </header>

        <div className="route-stage" key={location.pathname}>
        <Suspense fallback={null}>
        <Routes>
          <Route path="/" element={<DashboardPage role={role} user={user} />} />
          <Route
            path="/technical-machines/:machineId/edit"
            element={
              <RequireRole
                allowedRoles={['admin', 'engineer']}
                currentRole={role}
                renderDenied={(message) => <AccessDeniedPage message={message} />}
              >
                <TechnicalMachinesPage currentRole={role} />
              </RequireRole>
            }
          />
          <Route
            path="/technical-machines/:machineId"
            element={
              <RequireRole
                allowedRoles={['admin', 'manager', 'engineer']}
                currentRole={role}
                renderDenied={(message) => <AccessDeniedPage message={message} />}
              >
                <TechnicalMachinesPage currentRole={role} />
              </RequireRole>
            }
          />
          <Route
            path="/technical-machines"
            element={
              <RequireRole
                allowedRoles={['admin', 'manager', 'engineer']}
                currentRole={role}
                renderDenied={(message) => <AccessDeniedPage message={message} />}
              >
                <TechnicalMachinesPage currentRole={role} />
              </RequireRole>
            }
          />
          <Route path="/account-settings" element={<AccountSettingsPage onUserUpdated={onUserUpdated} user={user} />} />
          <Route
            path="/daily-work"
            element={
              <RequireRole
                allowedRoles={['admin', 'engineer']}
                currentRole={role}
                renderDenied={(message) => <AccessDeniedPage message={message} />}
              >
                <WorkReportsPage currentRole={role} user={user} />
              </RequireRole>
            }
          />
          <Route
            path="/application-support"
            element={
              <RequireRole
                allowedRoles={
                  role === 'admin' || role === 'manager'
                    ? ['admin', 'manager']
                    : canAccessApplicationSupport(user, role)
                      ? ['engineer']
                      : []
                }
                currentRole={role}
                renderDenied={(message) => <AccessDeniedPage message={message} />}
              >
                <ApplicationSupportPage currentRole={role} user={user} />
              </RequireRole>
            }
          />
          <Route
            path="/daily-reports"
            element={
              <RequireRole
                allowedRoles={['admin', 'engineer']}
                currentRole={role}
                renderDenied={(message) => <AccessDeniedPage message={message} />}
              >
                <WorkReportsPage currentRole={role} initialTab="daily" user={user} />
              </RequireRole>
            }
          />
          <Route
            path="/weekly-reports"
            element={
              <RequireRole
                allowedRoles={resources.repairs.roles}
                currentRole={role}
                renderDenied={(message) => <AccessDeniedPage message={message} />}
              >
                <WorkReportsPage currentRole={role} initialTab="weekly" user={user} />
              </RequireRole>
            }
          />
          <Route
            path="/my-reports"
            element={<Navigate to="/reports" replace />}
          />
          <Route
            path="/engineer-performance"
            element={<Navigate to={buildReportHubHref(location.search, 'operations')} replace />}
          />
          <Route
            path="/technical-statistics"
            element={<Navigate to={buildReportHubHref(location.search, 'operations')} replace />}
          />
          <Route
            path="/reports"
            element={
              <RequireRole
                allowedRoles={['admin', 'manager', 'engineer']}
                currentRole={role}
                renderDenied={(message) => <AccessDeniedPage message={message} />}
              >
                <ReportsPage currentRole={role} user={user} />
              </RequireRole>
            }
          />
          <Route
            path="/my-tasks"
            element={
              role === 'admin' ? (
                <AdminWorkAssignmentPage />
              ) : role === 'engineer' ? (
                <EngineerTasksPage user={user} />
              ) : (
                <AccessDeniedPage message="Tài khoản quản lý không dùng màn việc cá nhân của kỹ sư." />
              )
            }
          />
          <Route path="/my-customers" element={<Navigate replace to={`/customers${location.search}`} />} />
          <Route path="/my-customers/:customerId" element={<LegacyCustomerProfileRedirect />} />
          <Route path="/customers/profile/:customerId" element={<LegacyCustomerProfileRedirect />} />
          <Route path="/customers/profile" element={<LegacyCustomerProfileRedirect />} />
          <Route path="/customer-profiles" element={<LegacyCustomerProfileRedirect />} />
          <Route
            path="/customers/new"
            element={
              <RequireRole
                allowedRoles={adminCrudConfigs.customers.roles}
                currentRole={role}
                renderDenied={(message) => <AccessDeniedPage message={message} />}
              >
                <AdminCrudFormPage config={adminCrudConfigs.customers} />
              </RequireRole>
            }
          />
          <Route
            path="/customers/:id/edit"
            element={
              <RequireRole
                allowedRoles={adminCrudConfigs.customers.roles}
                currentRole={role}
                renderDenied={(message) => <AccessDeniedPage message={message} />}
              >
                <AdminCrudFormPage config={adminCrudConfigs.customers} />
              </RequireRole>
            }
          />
          <Route
            path="/customers/:customerId"
            element={
              <RequireRole
                allowedRoles={['admin', 'manager', 'engineer']}
                currentRole={role}
                renderDenied={(message) => <AccessDeniedPage message={message} />}
              >
                <EngineerCustomersPage />
              </RequireRole>
            }
          />
          <Route
            path="/knowledge-base"
            element={
              <RequireRole
                allowedRoles={['admin', 'manager', 'engineer']}
                currentRole={role}
                renderDenied={(message) => <AccessDeniedPage message={message} />}
              >
                <KnowledgeBasePage user={user} />
              </RequireRole>
            }
          />
          <Route
            path="/users/new"
            element={
              <RequireRole
                allowedRoles={resources.users.roles}
                currentRole={role}
                renderDenied={(message) => <AccessDeniedPage message={message} />}
              >
                <AdminUsersPage formMode="create" user={user} />
              </RequireRole>
            }
          />
          <Route
            path="/users/:userId/edit"
            element={
              <RequireRole
                allowedRoles={resources.users.roles}
                currentRole={role}
                renderDenied={(message) => <AccessDeniedPage message={message} />}
              >
                <AdminUsersPage formMode="edit" user={user} />
              </RequireRole>
            }
          />
          <Route
            path="/users"
            element={
              <RequireRole
                allowedRoles={resources.users.roles}
                currentRole={role}
                renderDenied={(message) => <AccessDeniedPage message={message} />}
              >
                <AdminUsersPage user={user} />
              </RequireRole>
            }
          />
          <Route
            path="/roles"
            element={
              <RequireRole
                allowedRoles={resources.roles.roles}
                currentRole={role}
                renderDenied={(message) => <AccessDeniedPage message={message} />}
              >
                <AdminRolesPage />
              </RequireRole>
            }
          />
          <Route
            path="/regions"
            element={
              <RequireRole
                allowedRoles={resources.regions.roles}
                currentRole={role}
                renderDenied={(message) => <AccessDeniedPage message={message} />}
              >
                <AdminRegionsPage />
              </RequireRole>
            }
          />
          <Route
            path="/data-import"
            element={
              <RequireRole
                allowedRoles={['admin']}
                currentRole={role}
                renderDenied={(message) => <AccessDeniedPage message={message} />}
              >
                <DataImportPage />
              </RequireRole>
            }
          />
          <Route
            path="/business-lines/manage"
            element={
              <RequireRole
                allowedRoles={['admin']}
                currentRole={role}
                renderDenied={(message) => <AccessDeniedPage message={message} />}
              >
                <AdminCrudPage config={adminCrudConfigs['business-lines']} />
              </RequireRole>
            }
          />
          <Route
            path="/business-lines/add-product"
            element={
              <RequireRole
                allowedRoles={['admin', 'engineer']}
                currentRole={role}
                renderDenied={(message) => <AccessDeniedPage message={message} />}
              >
                <ProductAddPage user={user} />
              </RequireRole>
            }
          />
          <Route
            path="/product-industries/new"
            element={
              <RequireRole
                allowedRoles={adminCrudConfigs['product-industries'].roles}
                currentRole={role}
                renderDenied={(message) => <AccessDeniedPage message={message} />}
              >
                <AdminCrudFormPage config={adminCrudConfigs['product-industries']} />
              </RequireRole>
            }
          />
          <Route
            path="/product-industries/:id/edit"
            element={
              <RequireRole
                allowedRoles={adminCrudConfigs['product-industries'].roles}
                currentRole={role}
                renderDenied={(message) => <AccessDeniedPage message={message} />}
              >
                <AdminCrudFormPage config={adminCrudConfigs['product-industries']} />
              </RequireRole>
            }
          />
          <Route
            path="/component-accessories/new"
            element={<Navigate to="/accessory-inventory" replace />}
          />
          <Route
            path="/component-accessories/:id/edit"
            element={<Navigate to="/accessory-inventory" replace />}
          />
          <Route
            path="/product-catalog"
            element={
              <RequireRole
                allowedRoles={resources['business-lines'].roles}
                currentRole={role}
                renderDenied={(message) => <AccessDeniedPage message={message} />}
              >
                <ProductCatalogPortalPage user={user} />
              </RequireRole>
            }
          />
          <Route
            path="/product-catalog/industries/:industryId"
            element={
              <RequireRole
                allowedRoles={resources['business-lines'].roles}
                currentRole={role}
                renderDenied={(message) => <AccessDeniedPage message={message} />}
              >
                <ProductIndustryModelsPage user={user} />
              </RequireRole>
            }
          />
          <Route
            path="/business-lines/models/:modelId"
            element={
              <RequireRole
                allowedRoles={resources['business-lines'].roles}
                currentRole={role}
                renderDenied={(message) => <AccessDeniedPage message={message} />}
              >
                <ProductModelDetailPage user={user} />
              </RequireRole>
            }
          />
          <Route
            path="/service-tickets"
            element={
              <RequireRole
                allowedRoles={resources.repairs.roles}
                currentRole={role}
                renderDenied={(message) => <AccessDeniedPage message={message} />}
              >
                <ServiceTicketsPage user={user} />
              </RequireRole>
            }
          />
          <Route
            path="/service-tickets/create"
            element={
              <RequireRole
                allowedRoles={['admin', 'engineer']}
                currentRole={role}
                renderDenied={(message) => <AccessDeniedPage message={message} />}
              >
                <ServiceTicketCreatePage user={user} />
              </RequireRole>
            }
          />
          <Route
            path="/demo-loans/create"
            element={
              <RequireRole
                allowedRoles={['admin', 'manager', 'engineer']}
                currentRole={role}
                renderDenied={(message) => <AccessDeniedPage message={message} />}
              >
                <DemoLoanCreatePage user={user} />
              </RequireRole>
            }
          />
          <Route
            path="/repairs/:id/update"
            element={
              <RequireRole
                allowedRoles={['admin', 'engineer']}
                currentRole={role}
                renderDenied={(message) => <AccessDeniedPage message={message} />}
              >
                <RepairUpdatePage user={user} />
              </RequireRole>
            }
          />
          <Route
            path="/maintenance/:id/update"
            element={
              <RequireRole
                allowedRoles={['admin', 'engineer']}
                currentRole={role}
                renderDenied={(message) => <AccessDeniedPage message={message} />}
              >
                <MaintenanceUpdatePage user={user} />
              </RequireRole>
            }
          />
          <Route
            path="/installations/create"
            element={
              <RequireRole
                allowedRoles={resources.installations.roles}
                currentRole={role}
                renderDenied={(message) => <AccessDeniedPage message={message} />}
              >
                <ServiceTicketCreatePage fixedKind="installation" user={user} />
              </RequireRole>
            }
          />
          <Route
            path="/installations/:id/update"
            element={
              <RequireRole
                allowedRoles={['admin', 'manager', 'engineer']}
                currentRole={role}
                renderDenied={(message) => <AccessDeniedPage message={message} />}
              >
                <InstallationUpdatePage user={user} />
              </RequireRole>
            }
          />
          <Route path="/repairs" element={<Navigate to="/service-tickets" replace />} />
          <Route path="/maintenance" element={<Navigate to="/service-tickets" replace />} />
          <Route path="/machines" element={<Navigate to="/technical-machines" replace />} />
          <Route
            path="/inventory-movements"
            element={
              <RequireRole
                allowedRoles={resources['inventory-movements'].roles}
                currentRole={role}
                renderDenied={(message) => <AccessDeniedPage message={message} />}
              >
                <InventoryMovementsPage currentRole={role} />
              </RequireRole>
            }
          />
          <Route
            path="/accessory-inventory"
            element={
              <RequireRole
                allowedRoles={['admin', 'manager', 'engineer']}
                currentRole={role}
                renderDenied={(message) => <AccessDeniedPage message={message} />}
              >
                <AccessoryInventoryPage user={user} />
              </RequireRole>
            }
          />
          {Object.keys(resources).map((key) => (
            ['users', 'roles', 'regions', 'repairs', 'maintenance', 'machines', 'inventory-movements'].includes(key) ? null :
            <Route
              key={key}
              path={`/${key}`}
              element={
                <RequireRole
                  allowedRoles={resources[key].roles}
                  currentRole={role}
                  renderDenied={(message) => <AccessDeniedPage message={message} />}
                >
                  {key === 'business-lines' ? (
                    <ProductCatalogPage user={user} />
                  ) : key === 'installations' ? (
                    <InstallationsPage user={user} />
                  ) : key === 'customers' ? (
                    <AdminCrudPage
                      config={adminCrudConfigs.customers}
                      extraQueryParams={role === 'engineer' ? { primaryEngineerId: user.id } : undefined}
                      readOnly={role !== 'admin'}
                    />
                  ) : role === 'admin' && adminCrudConfigs[key] ? (
                    <AdminCrudPage
                      config={adminCrudConfigs[key]}
                      headerControl={key === 'product-industries' ? (
                        <Link className="secondary-button" to="/data-import">
                          <FileSpreadsheet size={17} />
                          Nhập dữ liệu
                        </Link>
                      ) : undefined}
                    />
                  ) : (
                    <ResourcePage config={resources[key]} />
                  )}
                </RequireRole>
              }
            />
          ))}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </Suspense>
        </div>
      </main>

      <nav aria-label="Điều hướng chính" className="app-tabbar">
        <div className="app-tabbar-items">
          {mobilePrimaryItems.map((item) => {
            const active = navItemMatchesPath(item, location.pathname);
            return <Link aria-current={active ? 'page' : undefined} className={active ? 'is-active' : ''} key={item.path} onClick={() => setIsMobileMoreOpen(false)} to={item.path}>{item.icon}<span>{mobileTabLabel(item, role)}</span></Link>;
          })}
          <button aria-controls="app-mobile-more" aria-expanded={isMobileMoreOpen} className={mobileMoreActive ? 'is-active' : ''} onClick={() => setIsMobileMoreOpen((open) => !open)} type="button"><Ellipsis size={20} /><span>Thêm</span></button>
        </div>
        {isMobileMoreOpen ? (
          <div className="app-mobile-more" id="app-mobile-more">
            <div className="app-mobile-more-head"><strong>Điều hướng</strong><span>{roleLabel(role)}</span></div>
            {visibleNavGroups.map((group) => {
              const items = group.items.filter((item) => !mobilePrimaryItems.some((primary) => primary.path === item.path));
              if (!items.length) return null;
              return <section className="app-mobile-more-group" key={group.label}><h2>{group.label}</h2>{items.map((item) => <div key={item.path}><Link aria-current={navItemMatchesPath(item, location.pathname) ? 'page' : undefined} onClick={() => setIsMobileMoreOpen(false)} to={item.path}>{item.icon}<span>{item.label}</span></Link>{item.path === '/product-industries' ? <Link aria-current={location.pathname.startsWith('/data-import') ? 'page' : undefined} onClick={() => setIsMobileMoreOpen(false)} to="/data-import"><FileSpreadsheet size={18} /><span>Nhập dữ liệu</span></Link> : null}</div>)}</section>;
            })}
            <section className="app-mobile-more-account">
              <Link onClick={() => setIsMobileMoreOpen(false)} to="/account-settings"><span className="app-mobile-avatar">{user.engineerProfile?.photoUrl ? <img alt="" src={user.engineerProfile.photoUrl} /> : initials(user.fullName || user.email)}</span><span><strong>{user.fullName || user.email}</strong><small>Thiết lập tài khoản</small></span></Link>
              <button onClick={logout} type="button"><LogOut size={17} /><span>Đăng xuất</span></button>
            </section>
          </div>
        ) : null}
      </nav>
    </div>
  );
}

function mobileTabLabel(item: NavItem, role: RoleName) {
  if (item.path === '/') return 'Tổng quan';
  if (item.path === '/my-tasks') return role === 'admin' ? 'Điều phối' : 'Việc của tôi';
  if (item.path === '/service-tickets') return 'Phiếu';
  if (item.path === '/daily-work') return 'Lịch';
  if (item.path === '/customers') return 'Khách hàng';
  if (item.path === '/reports') return 'Báo cáo';
  return item.label;
}

function buildReportHubHref(search: string, defaultView: 'summary' | 'operations') {
  const params = new URLSearchParams(search);
  if (!params.has('view')) params.set('view', defaultView);
  return `/reports?${params.toString()}`;
}

function LegacyCustomerProfileRedirect() {
  const { customerId } = useParams();
  const [searchParams] = useSearchParams();
  const requestedCustomerId = customerId || searchParams.get('customerId');
  return <Navigate replace to={requestedCustomerId ? `/customers/${requestedCustomerId}` : '/customers'} />;
}

function formatNotificationDate(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return '';
  }

  return new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(date);
}

function navItemMatchesPath(item: NavItem, pathname: string) {
  const paths = item.matchPaths?.length ? item.matchPaths : [item.path];
  return paths.some((path) => (path === '/' ? pathname === '/' : pathname.startsWith(path)));
}

function topNavLabel(path: string, role: RoleName) {
  if (path === '/') return 'Tổng quan';
  if (path === '/my-tasks') return role === 'admin' ? 'Điều phối' : 'Công việc';
  if (path === '/service-tickets') return 'Phiếu kỹ thuật';
  if (path === '/technical-machines' || path === '/product-catalog') return 'Thiết bị';
  if (path === '/customers') return 'Khách hàng';
  if (path === '/reports') return 'Báo cáo';
  if (path === '/daily-work') return 'Lịch';
  return path;
}
