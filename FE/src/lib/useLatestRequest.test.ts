import { renderHook } from '@testing-library/react';
import { expect, it } from 'vitest';
import { useLatestRequest } from './useLatestRequest';

it('cancels the previous list request and stops the last one on unmount', () => {
  const { result, unmount, rerender } = renderHook(useLatestRequest);
  const first = result.current.start();
  rerender();
  expect(first.aborted).toBe(false);
  const second = result.current.start();
  expect(first.aborted).toBe(true);
  expect(second.aborted).toBe(false);
  unmount();
  expect(second.aborted).toBe(true);
});
