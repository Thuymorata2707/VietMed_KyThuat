import { Bell, ChevronDown, ChevronsLeft, ChevronsRight, Ellipsis, FileSpreadsheet, LogOut, Plus } from 'lucide-react';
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
const EngineerPerformancePage = lazy(() => import('../../pages/EngineerPerformancePage').then((module) => ({ default: module.EngineerPerformancePage })));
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
const TechnicalStatisticsPage = lazy(() => import('../../pages/TechnicalStatisticsPage').then((module) => ({ default: module.TechnicalStatisticsPage })));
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
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isNotificationOpen, setIsNotificationOpen] = useState(false);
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
  const mobilePrimaryPaths = role === 'engineer'
    ? ['/', '/my-tasks', '/service-tickets', '/daily-work']
    : role === 'admin'
      ? ['/', '/my-tasks', '/service-tickets', '/customers']
      : ['/', '/service-tickets', '/customers', '/reports'];
  const mobilePrimaryItems = mobilePrimaryPaths
    .map((path) => visibleNavItems.find((item) => item.path === path))
    .filter((item): item is NavItem => Boolean(item));
  const mobileMoreActive = isMobileMoreOpen || !mobilePrimaryItems.some((item) => navItemMatchesPath(item, location.pathname));
  const activeNavItem = visibleNavItems.find((item) => navItemMatchesPath(item, location.pathname));
  const activeNavGroup = visibleNavGroups.find((group) => group.items.some((item) => navItemMatchesPath(item, location.pathname)));
  const pageTitle = location.pathname.startsWith('/account-settings')
    ? 'Thiết lập tài khoản'
    : location.pathname.startsWith('/technical-machines')
      ? 'Máy phòng kỹ thuật'
    : location.pathname.startsWith('/customers')
      ? (location.pathname === '/customers' ? 'Khách hàng' : 'Hồ sơ khách hàng')
    : location.pathname.startsWith('/knowledge-base')
      ? 'Chia sẻ kinh nghiệm'
    : location.pathname.startsWith('/application-support')
      ? 'Hỗ trợ app xét nghiệm'
    : location.pathname.startsWith('/technical-statistics')
      ? 'Báo cáo & phân tích'
    : location.pathname.startsWith('/accessory-inventory')
      ? 'Phụ kiện'
    : location.pathname.startsWith('/daily-work') || location.pathname.startsWith('/daily-reports') || location.pathname.startsWith('/weekly-reports')
      ? 'Lịch & báo cáo'
    : location.pathname.startsWith('/users') || location.pathname.startsWith('/roles') || location.pathname.startsWith('/audit-logs')
      ? 'Nhân sự'
    : location.pathname.startsWith('/reports')
      ? 'Báo cáo & phân tích'
    : location.pathname.startsWith('/data-import')
      ? 'Nhập dữ liệu'
    : activeNavItem?.label || 'Tổng quan';
  const unreadCount = unreadCountQuery.data?.count ?? 0;

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
    setIsMobileMoreOpen(false);
  }, [location.pathname]);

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
    <div className={`app-shell grid min-h-screen min-h-dvh w-full overflow-x-hidden transition-[grid-template-columns] duration-200 max-[1180px]:grid-cols-1 min-[1181px]:h-screen min-[1181px]:overflow-hidden ${isSidebarCollapsed ? 'grid-cols-[76px_minmax(0,1fr)]' : 'grid-cols-[280px_minmax(0,1fr)]'}`}>
      <aside className={`app-sidebar flex h-screen min-h-0 flex-col overflow-hidden overscroll-contain border-r border-[#e4e4e7] px-3.5 py-5 shadow-[1px_0_0_rgba(24,24,27,0.03)] max-[1180px]:static max-[1180px]:h-auto max-[1180px]:overflow-visible max-[1180px]:border-b max-[1180px]:border-r-0 max-[1180px]:p-4 ${isSidebarCollapsed ? 'items-center gap-5 px-3 max-[1180px]:items-stretch max-[1180px]:gap-4' : 'gap-5 max-[1180px]:gap-4'}`}>
        <div className={`min-w-0 shrink-0 items-center gap-2.5 ${isSidebarCollapsed ? 'grid justify-items-center' : 'grid grid-cols-[minmax(0,1fr)_34px]'} max-[1180px]:flex max-[1180px]:justify-between`}>
          <Brand compact={isSidebarCollapsed} logoOnly={!isSidebarCollapsed} size={isSidebarCollapsed ? 'default' : 'large'} />
          <button
            aria-label={isSidebarCollapsed ? 'Mở rộng thanh menu' : 'Thu gọn thanh menu'}
            className="inline-flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-lg border border-[#e5e5e5] bg-white text-[#333333] shadow-[0_1px_2px_rgba(24,24,27,0.05)] hover:border-[#e4e4e7] hover:bg-[#f4f4f5] hover:text-[#18181b] max-[1180px]:hidden"
            onClick={() => setIsSidebarCollapsed((current) => !current)}
            title={isSidebarCollapsed ? 'Mở rộng' : 'Thu gọn'}
            type="button"
          >
            {isSidebarCollapsed ? <ChevronsRight size={17} /> : <ChevronsLeft size={17} />}
          </button>
        </div>

        <nav className={`${isSidebarCollapsed ? 'grid w-full justify-items-center gap-2' : 'grid gap-3'} min-[1181px]:min-h-0 min-[1181px]:flex-1 min-[1181px]:overflow-y-auto min-[1181px]:overscroll-contain max-[1180px]:flex max-[1180px]:justify-start max-[1180px]:gap-2.5 max-[1180px]:overflow-x-auto`}>
          {visibleNavGroups.map((group) => {
            const groupIsActive = group.items.some((item) => navItemMatchesPath(item, location.pathname));
            const itemList = (
              <div className={`${isSidebarCollapsed ? 'contents' : 'grid gap-1'} max-[1180px]:flex max-[1180px]:gap-2`}>
                {group.items.map((item) => {
                  const isActive = navItemMatchesPath(item, location.pathname);
                  return (
                    <div className="grid gap-1" key={item.path}>
                    <Link
                      aria-current={isActive ? 'page' : undefined}
                      className={`relative flex min-h-[42px] items-center whitespace-nowrap rounded-lg text-[14px] font-medium text-[#71717a] transition hover:bg-[#f4f4f5] hover:text-[#18181b] max-[1180px]:shrink-0 max-[1180px]:gap-2.5 max-[1180px]:px-3 ${
                        isActive ? 'bg-[#f4f4f5] text-[#18181b] shadow-[inset_0_0_0_1px_rgba(228,228,231,0.95),0_8px_22px_rgba(24,24,27,0.05)] before:absolute before:left-0 before:h-[18px] before:w-[3px] before:rounded-full before:bg-[#18181b]' : ''
                      } ${isSidebarCollapsed ? 'h-[42px] w-[42px] justify-center gap-0 px-0 max-[1180px]:w-auto max-[1180px]:justify-start max-[1180px]:px-3' : 'gap-2.5 px-3'}`}
                      title={item.label}
                      to={item.path}
                    >
                      {item.icon}
                      <span className={`transition ${isSidebarCollapsed ? 'w-0 overflow-hidden opacity-0 max-[1180px]:w-auto max-[1180px]:opacity-100' : ''}`}>{item.label}</span>
                    </Link>
                    </div>
                  );
                })}
              </div>
            );

            if (group.defaultCollapsed && !isSidebarCollapsed) {
              return (
                <details className="group grid gap-1.5 max-[1180px]:contents" key={group.label} open={groupIsActive ? true : undefined}>
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-2 rounded-lg px-3 py-1.5 text-[12px] font-medium text-[#8a8a8a] transition hover:bg-[#f4f4f5] hover:text-[#333333] marker:hidden max-[1180px]:hidden">
                    <span>{group.label}</span>
                    <ChevronDown className="transition group-open:rotate-180" size={14} />
                  </summary>
                  {itemList}
                </details>
              );
            }

            return (
              <div className={`${isSidebarCollapsed ? 'contents' : 'grid gap-1.5'} max-[1180px]:contents`} key={group.label}>
                <span className={`${isSidebarCollapsed ? 'hidden' : 'px-3 text-[12px] font-medium text-[#8a8a8a]'} max-[1180px]:hidden`}>{group.label}</span>
                {itemList}
              </div>
            );
          })}
        </nav>

        <div className={`mt-auto grid shrink-0 gap-2 border-t border-[#e5e5e5] pt-[18px] max-[1180px]:hidden ${isSidebarCollapsed ? 'w-full justify-items-center' : ''}`}>
          <Link className={`grid items-center gap-2.5 rounded-lg p-1.5 hover:bg-white ${isSidebarCollapsed ? 'flex h-[42px] w-[42px] justify-center p-0' : 'grid-cols-[40px_minmax(0,1fr)]'}`} title="Thiết lập tài khoản" to="/account-settings">
            <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl border border-[#e5e5e5] bg-white text-[13px] font-medium text-[#1f1f1f]">
              {user.engineerProfile?.photoUrl ? (
                <img alt={user.fullName || user.email} className="h-full w-full object-cover" src={user.engineerProfile.photoUrl} />
              ) : (
                initials(user.fullName || user.email)
              )}
            </div>
            <div>
              <strong className={`block overflow-hidden text-ellipsis whitespace-nowrap text-[13px] text-[#1f1f1f] ${isSidebarCollapsed ? 'w-0 opacity-0' : ''}`}>{user.fullName || user.email}</strong>
              <span className={`block overflow-hidden text-ellipsis whitespace-nowrap text-[12px] font-medium text-[#666666] ${isSidebarCollapsed ? 'w-0 opacity-0' : ''}`}>{roleLabel(role)}</span>
            </div>
          </Link>
          <button className={`inline-flex min-h-10 items-center justify-center rounded-lg bg-transparent px-2.5 text-[14px] font-medium text-[#555555] hover:bg-white hover:text-[#18181b] ${isSidebarCollapsed ? 'h-[42px] w-[42px] px-0' : 'gap-2'}`} onClick={logout} title="Đăng xuất" type="button">
            <LogOut size={17} />
            <span className={`transition ${isSidebarCollapsed ? 'w-0 overflow-hidden opacity-0' : ''}`}>Đăng xuất</span>
          </button>
        </div>
      </aside>

      <main ref={mainRef} id="main-content" className="min-w-0 overflow-x-hidden overscroll-contain bg-transparent [&>*]:min-w-0 min-[1181px]:h-screen min-[1181px]:overflow-y-auto">
        <header className="app-header sticky top-0 z-[2] flex min-h-[66px] items-center justify-between gap-4 border-b border-[#e4e4e7] px-6 backdrop-blur-md backdrop-saturate-150 [transform:translateZ(0)] [will-change:transform] max-[1366px]:px-4 max-[1180px]:flex-wrap max-sm:items-start max-sm:gap-3 max-sm:p-4">
          <div className="min-w-0">
            <nav aria-label="Đường dẫn" className="flex min-w-0 items-center gap-2 overflow-hidden text-[13px] text-muted-foreground">
              <Link className="shrink-0 transition hover:text-[#8d1825]" to="/">Tổng quan</Link>
              {activeNavGroup ? <><span aria-hidden="true" className="text-border">/</span><span className="shrink-0">{activeNavGroup.label}</span></> : null}
              <span aria-hidden="true" className="text-border">/</span>
              <span aria-current="page" className="truncate font-semibold text-foreground">{pageTitle}</span>
            </nav>
          </div>
          <div className="flex min-w-0 items-center justify-end gap-2.5 max-[1180px]:w-full max-[1180px]:flex-wrap max-[1180px]:justify-start max-sm:w-full">
            {role === 'admin' || role === 'engineer' ? (
              <Link
                className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-[10px] bg-[#8d1825] px-3.5 text-[13px] font-semibold text-white shadow-none transition hover:bg-[#75131f]"
                to="/service-tickets/create"
              >
                <Plus size={16} />
                Tạo phiếu
              </Link>
            ) : null}
            <span className="min-h-[34px] rounded-lg border border-[#e5e5e5] bg-[#fafafa] px-2.5 py-[7px] text-[12px] font-medium text-[#333333]">{roleLabel(role)}</span>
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
            element={<Navigate to="/engineer-performance" replace />}
          />
          <Route
            path="/engineer-performance"
            element={
              <RequireRole
                allowedRoles={['admin', 'engineer']}
                currentRole={role}
                renderDenied={(message) => <AccessDeniedPage message={message} />}
              >
                <EngineerPerformancePage currentRole={role} user={user} />
              </RequireRole>
            }
          />
          <Route
            path="/technical-statistics"
            element={
              <RequireRole
                allowedRoles={['admin', 'engineer']}
                currentRole={role}
                renderDenied={(message) => <AccessDeniedPage message={message} />}
              >
                <TechnicalStatisticsPage currentRole={role} user={user} />
              </RequireRole>
            }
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
