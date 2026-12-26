import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { pageForIntent, useNavigationIntent } from './useNavigationIntent';

const loaded = vi.hoisted(() => vi.fn());
vi.mock('../../pages/ReportsPage', () => {
  loaded();
  return {};
});

function Navigation() {
  return <nav {...useNavigationIntent('admin')}><a href="/reports">Báo cáo</a></nav>;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('skips unrelated destinations and respects the dispatch role', () => {
  expect(pageForIntent('/', 'admin')).toBeUndefined();
  expect(pageForIntent('/my-tasks', 'manager')).toBeUndefined();
  expect(pageForIntent('/my-tasks', 'engineer')).toBeTypeOf('function');
  expect(pageForIntent('/my-tasks', 'admin')).toBeTypeOf('function');
});

it('skips speculative downloads on metered connections, then warms on keyboard focus', async () => {
  render(<Navigation />);
  const link = screen.getByRole('link');
  vi.stubGlobal('navigator', { connection: { saveData: true } });
  fireEvent.pointerDown(link);
  await vi.dynamicImportSettled();
  expect(loaded).not.toHaveBeenCalled();
  vi.unstubAllGlobals();
  fireEvent.focus(link);
  await vi.dynamicImportSettled();
  expect(loaded).toHaveBeenCalledTimes(1);
  expect(location.pathname).toBe('/');
});
