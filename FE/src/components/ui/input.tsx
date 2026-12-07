import * as React from 'react';
import { cn } from '@/lib/utils';

export type InputProps = React.ComponentProps<'input'>;

export function Input({ className, type, ...props }: InputProps) {
  return (
    <input
      className={cn(
        'flex h-10 w-full border border-input bg-background px-3 py-2 text-sm outline-none transition-[background-color,border-color,box-shadow] duration-200 ease-out placeholder:text-muted-foreground hover:border-ring/50 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/35 disabled:cursor-not-allowed disabled:opacity-50',
        className,
        'rounded-lg',
      )}
      type={type}
      {...props}
    />
  );
}
