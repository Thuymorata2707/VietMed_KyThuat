import * as React from 'react';
import { cn } from '@/lib/utils';

export type NativeSelectProps = React.ComponentProps<'select'>;

export function NativeSelect({ className, ...props }: NativeSelectProps) {
  return (
    <select
      className={cn(
        'min-h-10 border border-input bg-background px-3 py-2 text-sm text-foreground outline-none transition-[background-color,border-color,box-shadow] duration-200 ease-out hover:border-ring/50 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/35 disabled:cursor-not-allowed disabled:opacity-50',
        className,
        'rounded-md',
      )}
      {...props}
    />
  );
}
