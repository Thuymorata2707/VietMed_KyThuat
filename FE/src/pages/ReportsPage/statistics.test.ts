import { describe, expect, it } from 'vitest';
import { analyze, repairAmount, type Family, type Topic } from './statistics';
import type { WorkReportRow } from './index';

const row = (fields: Partial<WorkReportRow> = {}): WorkReportRow => ({
  id: 'r',
  code: 'SC001',
  kind: 'repair',
  title: 'Máy không lên nguồn',
  status: 'COMPLETED',
  date: '2025-02-10',
  completedAt: null,
  engineerId: null,
  engineer: 'Chưa phân công',
  customerId: 'c',
  customer: 'Bệnh viện A',
  province: 'Hà Nội',
  machineId: 'm',
  machineModelId: 'model',
  model: 'DP-50',
  machineCode: 'M1',
  serialNumber: '001',
  note: null,
  ...fields,
});
const report = (rows: WorkReportRow[], topic: Topic, family: Family = 'service') =>
  analyze(rows, family, topic, '2025-01-01', '2026-12-31');

describe('technical statistics', () => {
  it('counts tickets once, keeps years in order and ranks all models by total', () => {
    const rows = [
      row({ model: 'A' }),
      row(),
      row({ kind: 'maintenance', date: '2026-02-10' }),
      row({ status: 'CANCELLED' }),
      row({ kind: 'demo' }),
      row({ kind: 'installation' }),
    ];
    expect(report(rows, 'year').entries.map((e) => e.values)).toEqual([
      [2, 2, 0],
      [1, 0, 1],
    ]);
    expect(report(rows, 'model').entries[0]).toMatchObject({ label: 'DP-50', values: [2, 1, 1] });
  });

  it('keeps invalid dates out of valid months', () => {
    const { entries } = report([row(), row({ date: '2025-02-30' }), row({ date: '' })], 'month');
    expect(entries[0].values[2]).toBe(1);
    expect(entries.reduce((n, e) => n + Number(e.values[13]), 0)).toBe(2);
  });

  it('deduplicates assigned people by ID and reads historical installer names', () => {
    const a = { name: 'An', id: 'a' };
    const b = { name: 'Bình', id: 'b' };
    expect(report([row({ engineers: [a, b, a] })], 'engineer').entries.map((e) => e.values)).toEqual([
      [1, 0, 0, 0, 1],
      [1, 0, 0, 0, 1],
    ]);
    expect(
      report([row({ kind: 'installation', installerName: 'An và Bình' })], 'engineer', 'installation').entries,
    ).toHaveLength(2);
  });

  it('preserves serial leading zeros, skips empty identifiers, and flags different models', () => {
    const rows = [
      row(),
      row({ kind: 'installation', model: 'B' }),
      row({ serialNumber: '1' }),
      row({ serialNumber: '-' }),
    ];
    const matched = report(rows, 'match', 'compare').entries;
    expect(matched).toHaveLength(2);
    expect(matched[0]).toMatchObject({ label: '001', values: [2, 1, 1, 0, 'DP-50, B'] });
    expect(report(rows, 'issues', 'compare').entries).toHaveLength(4);
  });

  it('only sums positive recorded VND amounts', () => {
    const amounts = ['1.200.000 đ', ' 500,000 VND ', '0', '-50', 'ước tính 200', '12.5', '3 000'];
    expect(amounts.map(repairAmount)).toEqual([1200000, 500000, 0, 0, 0, 0, 3000]);
    expect(
      report(
        amounts.map((repairCost) => row({ repairCost })),
        'money',
      ).entries[0].values,
    ).toEqual([1703000, 3]);
  });

  it('limits only the requested rankings and preserves province spellings', () => {
    const rows = Array.from({ length: 35 }, (_, i) => row({ model: 'Model ' + i, province: 'Tỉnh ' + i }));
    const both = [...rows, ...rows.map((item) => ({ ...item, kind: 'installation' as const }))];
    expect(report(both, 'common', 'compare').entries).toHaveLength(30);
    expect(report(rows, 'model').entries).toHaveLength(35);
    expect(report(rows, 'province').entries).toHaveLength(20);
    expect(report([row(), row({ province: 'TP Hà Nội' })], 'province').entries).toHaveLength(2);
  });

  it('counts each keyword group once and keeps raw data intact', () => {
    const item = row({ faultDescription: 'Nguồn yếu, màn hình bị sọc, pin yếu' });
    expect(report([item], 'fault').entries.map((e) => e.label)).toEqual(['Hình ảnh và màn hình', 'Nguồn và pin']);
    expect(item.faultDescription).toContain('Nguồn yếu');
  });
});

describe('technical team workflow', () => {
  it('requires two distinct completed repair tickets and excludes scheduled maintenance and pending reviews', () => {
    const rows = [
      row(),
      row(),
      row({ id: 'm', kind: 'maintenance' }),
      row({ id: 'a', status: 'IN_PROGRESS' }),
      row({ id: 'b', reviewStatus: 'PENDING' }),
      row({ id: 'c', reviewStatus: 'NEEDS_REVISION' }),
    ];
    expect(report(rows, 'serial').entries).toHaveLength(0);
    const next = row({ id: 'd', completedAt: '2026-05-01', reviewStatus: 'APPROVED' });
    expect(report([...rows, next], 'serial').entries[0].values).toEqual([2, 'DP-50', 'Bệnh viện A', '01/05/2026']);
    expect(report([row(), row({ id: 'e', model: 'Another' })], 'serial').entries).toHaveLength(0);
  });

  it('counts one installed machine even with two installation tickets', () => {
    const first = row({ kind: 'installation', status: 'INSTALLED' });
    const entries = report(
      [first, { ...first, id: 'b' }, { ...first, id: 'c', status: 'PENDING', serialNumber: '002' }],
      'serial',
      'installation',
    ).entries;
    expect(entries[0].values).toEqual([1, 2]);
  });

  it('does not double count late work or treat pending review as approved', () => {
    const rows = [
      row(),
      row({ reviewStatus: 'PENDING' }),
      row({ reviewStatus: 'NEEDS_REVISION' }),
      row({ kind: 'maintenance', status: 'SCHEDULED', scheduledDate: '2025-01-01' }),
      row({ status: 'WAITING_PARTS' }),
      row({ kind: 'maintenance', status: 'SCHEDULED', scheduledDate: '2025-01-02' }),
      row({ status: 'CANCELLED' }),
    ];
    const data = analyze(rows, 'service', 'progress', '2025-01-01', '2025-12-31', '2025-01-02');
    expect(Object.fromEntries(data.entries.map((entry) => [entry.label, entry.values[0]]))).toEqual({
      'Đã hoàn thành': 1,
      'Chờ duyệt': 1,
      'Cần bổ sung': 1,
      'Bảo trì quá hạn': 1,
      'Chờ linh kiện': 1,
      'Chưa phân công': 1,
    });
  });

  it('keeps maintenance out of the fault counts', () => {
    expect(report([row({ kind: 'maintenance' })], 'fault').entries).toHaveLength(0);
  });
});
