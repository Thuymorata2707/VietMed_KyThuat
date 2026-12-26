import { lazy, Suspense, useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Navigate, Route, Routes } from 'react-router-dom';
import { ApiRequestError, ApiUser, apiFetch, clearToken, getStoredUser, getToken, setStoredUser } from './api';
import { Splash } from './components/Splash';
import { queryClient } from './lib/queryClient';
import { queryKeys } from './lib/queryKeys';
import { LoginPage } from './pages/LoginPage';

const loadShell = () => import('./layouts/AppShell');

function prepareShell() {
  void loadShell().catch(() => undefined);
}

if (getStoredUser() && location.pathname !== '/login') prepareShell();

const AppShell = lazy(() => loadShell().then(
  ({ AppShell }) => ({ default: AppShell }),
  () => ({ default: ShellLoadError }),
));

function ShellLoadError() {
  return (
    <main role="alert" className="grid min-h-dvh place-content-center gap-4 text-center">
      Không tải được ứng dụng.
      <button className="secondary-button" onClick={() => window.location.reload()}>Tải lại</button>
    </main>
  );
}

function App() {
  const [user, setUser] = useState<ApiUser | null>(() => (getToken() || getStoredUser() ? getStoredUser() : null));
  const hasStoredSession = Boolean(getToken() || getStoredUser());
  const currentUserQuery = useQuery({
    queryKey: queryKeys.auth.me,
    queryFn: () => apiFetch<ApiUser>('/auth/me'),
    enabled: hasStoredSession,
    retry: false,
  });

  useEffect(() => {
    if (!hasStoredSession) {
      setUser(null);
      return;
    }

    if (currentUserQuery.data) {
      setStoredUser(currentUserQuery.data);
      setUser(currentUserQuery.data);
    }

    if (
      currentUserQuery.error instanceof ApiRequestError &&
      [401, 403].includes(currentUserQuery.error.statusCode)
    ) {
      clearToken();
      queryClient.clear();
      setUser(null);
    }
  }, [currentUserQuery.data, currentUserQuery.error, hasStoredSession]);

  const checkingSession = hasStoredSession && currentUserQuery.isPending && !user;

  if (checkingSession) {
    return <Splash />;
  }

  return (
    <Routes>
      <Route path="/login" element={<LoginPage onLogin={setUser} onLoginIntent={prepareShell} />} />
      <Route
        path="/*"
        element={
          user ? (
            <Suspense fallback={<Splash label="Đang tải ứng dụng…" />}>
              <AppShell
                onLogout={() => setUser(null)}
                onUserUpdated={(updatedUser) => {
                  setStoredUser(updatedUser);
                  setUser(updatedUser);
                }}
                user={user}
              />
            </Suspense>
          ) : (
            <Navigate to="/login" replace />
          )
        }
      />
    </Routes>
  );
}

export default App;
