import { Brand } from '../Brand';

export function Splash({ label = 'Đang kiểm tra phiên làm việc' }: { label?: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center gap-3 bg-[#f4f7fb] p-6">
      <Brand />
      <span role="status">{label}</span>
    </div>
  );
}
