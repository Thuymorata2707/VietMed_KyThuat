import { forwardRef, type ComponentProps } from 'react';
import { cn } from '@/lib/utils';

/** Shared table primitive for all data views in the web client. */
export const DataTable = forwardRef<HTMLTableElement, ComponentProps<'table'>>(
  function DataTable({ className, ...props }, ref) {
    return <table className={cn('data-table', className)} ref={ref} {...props} />;
  },
);

DataTable.displayName = 'DataTable';
