import { DailyWorkType } from '@prisma/client';
import { DailyWorkNotesService } from './daily-work-notes.service';

describe('workdaySummary', () => {
  const period = { from: '2024-01-01', to: '2024-12-31' };
  const load = () => {
    const users = jest.fn().mockResolvedValue([{ id: 'a' }, { id: 'b' }]);
    const notes = jest
      .fn()
      .mockResolvedValue(
        ['2024-02-29', '2024-02-29', '2024-12-31'].map((date) => ({
          userId: 'a',
          workDate: new Date(date),
        })),
      );
    const service = new DailyWorkNotesService(
      {
        user: { findMany: users },
        dailyWorkNote: { findMany: notes },
      } as never,
      {} as never,
    );
    return { service, notes, users };
  };

  it('counts distinct approved trip days, including Dec 31, within the manager region', async () => {
    const { service, notes, users } = load();
    const result = await service.workdaySummary(
      { ...period, type: DailyWorkType.BUSINESS_TRIP },
      { roleName: 'manager', regionId: 'north' } as never,
    );
    expect(notes.mock.calls[0][0].where).toEqual({
      user: { regionId: 'north' },
      type: 'BUSINESS_TRIP',
      status: 'APPROVED',
      workDate: { gte: new Date('2024-01-01'), lt: new Date('2025-01-01') },
    });
    expect(users.mock.calls[0][0].where.AND[0]).toEqual({ regionId: 'north' });
    expect(result.engineers.map((item) => item.workDates)).toEqual([
      ['2024-02-29', '2024-12-31'],
      [],
    ]);
  });

  it('keeps the existing non-leave summary and scopes engineers to their own notes', async () => {
    const { service, notes } = load();
    await service.workdaySummary(period, {
      id: 'a',
      roleName: 'engineer',
    } as never);
    expect(notes.mock.calls[0][0].where).toMatchObject({
      user: { id: 'a' },
      status: 'APPROVED',
      type: { notIn: ['LEAVE', 'UNPAID_LEAVE'] },
    });
  });

  it('excludes future approved trips using the calendar day in Vietnam', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2024-05-01T18:00:00Z'));
    try {
      const { service, notes } = load();
      await service.workdaySummary(
        { ...period, type: DailyWorkType.BUSINESS_TRIP },
        { roleName: 'admin' } as never,
      );
      expect(notes.mock.calls[0][0].where.workDate.lt).toEqual(
        new Date('2024-05-03'),
      );
    } finally {
      jest.useRealTimers();
    }
  });
});
