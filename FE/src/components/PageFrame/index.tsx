import { ReactNode } from 'react';

export function PageFrame({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`mx-auto grid min-w-0 w-full max-w-[1560px] gap-6 px-7 py-6 font-sans max-[1366px]:gap-5 max-[1366px]:px-5 max-[1180px]:gap-4 max-[1180px]:px-4 max-sm:gap-4 max-sm:px-4 max-sm:py-5 [&>*]:min-w-0 ${className}`}>{children}</section>;
}
