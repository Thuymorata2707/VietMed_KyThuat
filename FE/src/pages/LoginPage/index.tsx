import { ChevronRight, ClipboardCheck, PackageSearch, ShieldCheck, Wrench } from 'lucide-react';
import { FormEvent, ReactNode, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { ApiUser, login } from '../../api';
import { getRoleName, homePathForRole } from '../../auth/roles';
import { Brand } from '../../components/Brand';
import { queryClient } from '../../lib/queryClient';
import { queryKeys } from '../../lib/queryKeys';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';

type LoginPageProps = {
  onLogin: (user: ApiUser) => void;
};

const REMEMBERED_IDENTIFIER_KEY = 'vietmed_remembered_login_identifier';

export function LoginPage({ onLogin }: LoginPageProps) {
  const navigate = useNavigate();
  const [identifier, setIdentifier] = useState(() => localStorage.getItem(REMEMBERED_IDENTIFIER_KEY) ?? '');
  const [rememberIdentifier, setRememberIdentifier] = useState(() => Boolean(localStorage.getItem(REMEMBERED_IDENTIFIER_KEY)));
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const loginMutation = useMutation({
    mutationFn: () => login(identifier, password),
    onSuccess: (signedInUser) => {
      if (rememberIdentifier && identifier.trim()) {
        localStorage.setItem(REMEMBERED_IDENTIFIER_KEY, identifier.trim());
      } else {
        localStorage.removeItem(REMEMBERED_IDENTIFIER_KEY);
      }
      queryClient.setQueryData(queryKeys.auth.me, signedInUser);
      onLogin(signedInUser);
      navigate(homePathForRole(getRoleName(signedInUser)));
    },
    onError: (err) => {
      setError(err instanceof Error ? err.message : 'Đăng nhập thất bại');
    },
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    loginMutation.mutate();
  }

  return (
    <main className="grid min-h-screen place-items-center bg-muted/40 px-6 py-7 max-sm:px-4 max-sm:py-4">
      <section className="grid min-h-[min(820px,calc(100vh-56px))] w-full max-w-[1180px] grid-cols-[minmax(390px,0.9fr)_minmax(0,1.1fr)] overflow-hidden rounded-xl border border-border bg-card shadow-lg max-[980px]:min-h-[calc(100vh-32px)] max-[980px]:grid-cols-1">
        <div className="grid content-between gap-8 bg-card px-12 py-10 max-[980px]:px-8 max-[620px]:px-5 max-[620px]:py-6">
          <div className="flex items-center justify-between gap-4">
            <Brand size="large" />
            <span className="text-xs font-medium text-muted-foreground">Cổng nội bộ</span>
          </div>

          <div className="grid max-w-[480px] content-center gap-7 self-center justify-self-center py-10 max-[980px]:w-full max-[980px]:max-w-[560px] max-[620px]:py-6">
            <div className="grid gap-3">
              <span className="text-xs font-semibold uppercase tracking-[0.12em] text-primary">VietMed Kỹ Thuật</span>
              <h1 className="max-w-[420px] text-4xl font-semibold leading-tight tracking-tight text-foreground max-sm:text-[32px]">
                Đăng nhập hệ thống kỹ thuật
              </h1>
            </div>

            <form autoComplete="on" className="grid gap-4 rounded-lg border border-border bg-card p-5" onSubmit={handleSubmit}>
              <label className="grid gap-2 text-sm font-medium text-foreground">
                Email hoặc tên đăng nhập
                <Input
                  className="h-11 font-normal"
                  autoComplete="username"
                  name="username"
                  onChange={(event) => setIdentifier(event.target.value)}
                  placeholder="nguyenvana hoặc name@vietmed.com.vn"
                  type="text"
                  value={identifier}
                />
              </label>
              <label className="grid gap-2 text-sm font-medium text-foreground">
                Mật khẩu
                <Input
                  className="h-11 font-normal"
                  autoComplete="current-password"
                  name="password"
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Nhập mật khẩu"
                  type="password"
                  value={password}
                />
              </label>
              <div>
                <label className="inline-flex w-fit cursor-pointer items-center gap-2 text-sm font-medium text-foreground">
                  <input
                    checked={rememberIdentifier}
                    className="h-4 w-4 accent-[#8d1825]"
                    onChange={(event) => {
                      const checked = event.target.checked;
                      setRememberIdentifier(checked);
                      if (!checked) localStorage.removeItem(REMEMBERED_IDENTIFIER_KEY);
                    }}
                    type="checkbox"
                  />
                  Ghi nhớ tài khoản trên thiết bị này
                </label>
              </div>
              {error ? (
                <p className="rounded-md border border-destructive/20 bg-destructive/5 px-3.5 py-3 text-sm font-medium leading-5 text-destructive">
                  {error}
                </p>
              ) : null}
              <Button
                className="h-11 w-full"
                disabled={loginMutation.isPending}
                type="submit"
              >
                {loginMutation.isPending ? 'Đang đăng nhập' : 'Đăng nhập'}
                <ChevronRight size={18} />
              </Button>
            </form>

            <div className="grid gap-2 border-t border-[#e4e4e7] pt-5 text-[13px] leading-5 text-[#666666]">
                <span className="inline-flex items-center gap-2 font-bold text-[#333333]">
                  <ShieldCheck size={16} />
                  Dành cho nhân sự được phân quyền
                </span>
            </div>
          </div>

          <span className="text-xs font-medium text-muted-foreground">VietMed Kỹ Thuật · Hệ thống nội bộ</span>
        </div>

        <aside className="relative overflow-hidden border-l border-border bg-muted/30 p-8 text-foreground max-[980px]:min-h-[360px] max-[620px]:p-5 max-[980px]:border-l-0 max-[980px]:border-t">
          <div className="absolute inset-0 opacity-35 [background-image:linear-gradient(hsl(var(--border))_1px,transparent_1px),linear-gradient(90deg,hsl(var(--border))_1px,transparent_1px)] [background-size:36px_36px]" />

          <div className="relative grid h-full content-center gap-8">
            <div className="max-w-[620px]">
              <span className="inline-flex rounded-md border border-border bg-card px-3 py-2 text-xs font-semibold text-primary">
                Không gian vận hành kỹ thuật
              </span>
              <h2 className="mt-5 max-w-[560px] text-4xl font-semibold leading-tight tracking-tight text-foreground max-[980px]:text-3xl max-sm:text-[28px]">
                Theo dõi thiết bị và công việc kỹ thuật.
              </h2>
            </div>

            <div className="grid max-w-[620px] grid-cols-3 gap-3 max-[620px]:grid-cols-1">
              <LoginFeature icon={<PackageSearch size={18} />} label="Hồ sơ thiết bị" />
              <LoginFeature icon={<Wrench size={18} />} label="Phiếu kỹ thuật" />
              <LoginFeature icon={<ClipboardCheck size={18} />} label="Lịch bảo trì" />
            </div>
          </div>
        </aside>
      </section>
    </main>
  );
}

function LoginFeature({ icon, label }: { icon: ReactNode; label: string }) {
  return (
    <div className="flex min-h-[72px] items-center gap-3 rounded-lg border border-border bg-card px-4 text-foreground shadow-sm">
      <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
        {icon}
      </span>
      <span className="text-sm font-medium">{label}</span>
    </div>
  );
}
