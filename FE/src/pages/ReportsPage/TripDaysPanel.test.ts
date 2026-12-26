import { expect, it } from 'vitest';
import { tripDayRows } from './TripDaysPanel';

const engineers = [
  { id: 'a', fullName: 'An', workDates: [] },
  {
    id: 'b',
    fullName: 'Bình',
    workDates: ['2023-12-31', '2024-01-01', '2024-01-01', '2024-02-29', '2024-12-31', '2025-01-01'],
  },
];

it('counts distinct days per engineer by month and keeps engineers with zero days', () => {
  const rows = tripDayRows(engineers, 2024, false);
  expect(rows.map((row) => row.total)).toEqual([3, 0]);
  expect(rows[0].counts).toEqual([1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]);
});

it('compares five calendar years without counting the next year', () => {
  expect(tripDayRows(engineers, 2024, true)[0].counts).toEqual([0, 0, 0, 1, 3]);
});
