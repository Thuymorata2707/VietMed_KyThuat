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
import './login.css';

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
    <main className="login-page">
      <section className="login-shell">
        <div className="login-form-side">
          <div className="login-brand-row">
            <Brand size="large" />
          </div>

          <div className="login-content">
            <div className="login-title-group">
              <span className="login-eyebrow">VIETMED KỸ THUẬT</span>
              <h1>
                Đăng nhập hệ thống kỹ thuật
              </h1>
            </div>

            <form autoComplete="on" className="login-form" onSubmit={handleSubmit}>
              <label>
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
              <label>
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
              <div className="login-remember-row">
                <label>
                  <Input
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
                className="login-submit"
                disabled={loginMutation.isPending}
                type="submit"
              >
                {loginMutation.isPending ? 'Đang đăng nhập' : 'Đăng nhập'}
                <ChevronRight size={18} />
              </Button>
            </form>

            <div className="login-access-note">
                <span>
                  <ShieldCheck size={16} />
                  Dành cho nhân sự được phân quyền
                </span>
            </div>
          </div>

          <span className="login-footer">VietMed Kỹ Thuật · Hệ thống nội bộ</span>
        </div>

        <aside className="login-visual-side">
          <div className="login-visual-content">
            <div className="login-visual-intro">
              <span className="login-visual-tag">
                Không gian vận hành kỹ thuật
              </span>
              <h2>
                Theo dõi thiết bị và công việc kỹ thuật.
              </h2>
            </div>

            <div className="login-features">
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
    <div className="login-feature">
      <span className="login-feature-icon">
        {icon}
      </span>
      <span>{label}</span>
    </div>
  );
}
