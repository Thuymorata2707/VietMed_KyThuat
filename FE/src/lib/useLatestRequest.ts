import { useCallback, useEffect, useRef } from 'react';

// One controller per list, shared by filter changes, paging and manual refreshes.
export function useLatestRequest() {
  const current = useRef<AbortController | null>(null);
  const cancel = useCallback(() => current.current?.abort(), []);
  useEffect(() => cancel, [cancel]);
  const start = useCallback(() => {
    cancel();
    const controller = new AbortController();
    current.current = controller;
    return controller.signal;
  }, [cancel]);
  return { start, cancel };
}
