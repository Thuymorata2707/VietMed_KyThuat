import * as React from 'react';
import { cn } from '@/lib/utils';

export type TextareaProps = React.ComponentProps<'textarea'>;

export function Textarea({ className, ...props }: TextareaProps) {
  return (
    <textarea
      className={cn(
        'flex min-h-20 w-full border border-input bg-background px-3 py-2 text-sm outline-none transition-[background-color,border-color,box-shadow] duration-200 ease-out placeholder:text-muted-foreground hover:border-ring/50 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/35 disabled:cursor-not-allowed disabled:opacity-50',
        className,
        'rounded-md',
      )}
      {...props}
    />
  );
}
