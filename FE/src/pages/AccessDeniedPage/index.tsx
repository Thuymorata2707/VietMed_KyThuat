import { ShieldX } from 'lucide-react';
import { PageFrame } from '../../components/PageFrame';
import { PageTitle } from '../../components/PageTitle';
import { Card } from '../../components/ui/card';

export function AccessDeniedPage({ message }: { message: string }) {
  return (
    <PageFrame>
      <PageTitle eyebrow="Phân quyền" title="Không có quyền truy cập" />
      <Card className="grid max-w-2xl gap-4 p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-primary/10 text-primary">
            <ShieldX size={19} />
          </span>
          <div className="grid gap-1.5">
            <h2 className="text-base font-semibold text-foreground">Trang này chưa được cấp cho tài khoản của bạn</h2>
            <p className="text-sm leading-6 text-muted-foreground">{message || 'Tài khoản hiện tại chưa được mở quyền cho màn này.'}</p>
          </div>
        </div>
      </Card>
    </PageFrame>
  );
}
