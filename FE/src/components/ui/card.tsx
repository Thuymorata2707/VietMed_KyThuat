import * as React from 'react';
import { cn } from '@/lib/utils';

export function Card({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'border border-border bg-card text-card-foreground shadow-sm',
        className,
        'rounded-xl',
      )}
      {...props}
    />
  );
}
