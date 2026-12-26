import { Fragment, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, ChevronRight, Download } from 'lucide-react';
import { apiFetch } from '../../api';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { NativeSelect } from '../../components/ui/native-select';
import { Notice } from '../../components/Notice';
import { exportReportXlsx } from '../../utils/xlsxExport';
import { fold } from './statistics';

type Engineer = { id: string; fullName?: string | null; email?: string | null; workDates: string[] };

export function tripDayRows(engineers: Engineer[], year: number, compare: boolean) {
  const start = compare ? year - 4 : year;
  return engineers
    .map((engineer) => {
      const counts = Array<number>(compare ? 5 : 12).fill(0);
      const dates = [...new Set(engineer.workDates.map((value) => value.slice(0, 10)))].sort().filter((date) => {
        const y = Number(date.slice(0, 4));
        const m = Number(date.slice(5, 7));
        if (!(y >= start && y <= year && m >= 1 && m <= 12)) return false;
        counts[compare ? y - start : m - 1]++;
        return true;
      });
      return {
        id: engineer.id,
        name: engineer.fullName || engineer.email || 'Chưa có tên',
        dates,
        counts,
        total: dates.length,
      };
    })
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, 'vi'));
}

export function TripDaysPanel({ accountId }: { accountId: string }) {
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
  const current = Number(today.slice(0, 4));
  const [year, setYear] = useState(current);
  const [compare, setCompare] = useState(false);
  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState('');
  const first = compare ? year - 4 : year;
  const period = compare ? `${first}–${year}` : String(year);
  const from = first + '-01-01';
  const to = year === current ? today : year + '-12-31';
  const query = useQuery({
    queryKey: ['reports', 'business-trip-days', accountId, from, to],
    queryFn: async ({ signal }) => {
      const result = await apiFetch<{ type: string; engineers: Engineer[] }>(
        `/daily-work-notes/workday-summary?type=BUSINESS_TRIP&from=${from}&to=${to}`,
        { signal },
      );
      if (result.type !== 'BUSINESS_TRIP') throw new Error('Chưa nhận được dữ liệu riêng cho lịch công tác.');
      return result.engineers;
    },
    retry: false,
  });
  const rows = useMemo(() => tripDayRows(query.data ?? [], year, compare), [query.data, year, compare]);
  const filtered = rows.filter((item) => fold(item.name).includes(fold(search)));
  const total = filtered.reduce((sum, row) => sum + row.total, 0);
  const columns = Array.from({ length: compare ? 5 : 12 }, (_, i) => (compare ? String(first + i) : 'T' + (i + 1)));
  const totals = columns.map((_, i) => filtered.reduce((sum, row) => sum + row.counts[i], 0));
  const title = 'Ngày công tác của kỹ sư';
  const cutoff = year === current ? ' · Đến ' + today.split('-').reverse().join('/') : '';
  function download() {
    exportReportXlsx({
      filename: `ngay-cong-tac-${period}.xlsx`,
      title: title + ' · ' + period,
      subtitle: 'Chỉ tính lịch công tác đã duyệt, mỗi kỹ sư tối đa một ngày cho mỗi ngày lịch' + cutoff,
      columns: ['Kỹ sư', 'Tổng số ngày', ...columns],
      filterHeaders: true,
      rows: filtered.map((row) => [row.name, row.total, ...row.counts]),
    });
  }
  return (
    <article className="stats-result trip-days">
      <header className="stats-heading">
        <h2>{title}</h2>
        <Button type="button" variant="outline" size="sm" disabled={!filtered.length} onClick={download}>
          <Download size={15} />
          Xuất Excel
        </Button>
      </header>
      <div className="flex flex-wrap items-center gap-2">
        <NativeSelect
          aria-label="Kỳ thống kê công tác"
          value={compare ? 'years' : 'months'}
          onChange={(event) => setCompare(event.target.value === 'years')}
        >
          <option value="months">Theo năm</option>
          <option value="years">So sánh 5 năm</option>
        </NativeSelect>
        <NativeSelect aria-label="Năm công tác" value={year} onChange={(event) => setYear(Number(event.target.value))}>
          {Array.from({ length: 11 }, (_, i) => current - i).map((y) => (
            <option key={y} value={y}>
              {compare ? `${y - 4}–${y}` : y}
            </option>
          ))}
        </NativeSelect>
        <Input
          type="search"
          className="w-full sm:ml-auto sm:w-64"
          placeholder="Tìm kỹ sư"
          aria-label="Tìm kỹ sư theo tên"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>
      {query.isLoading ? (
        <p role="status">Đang tải lịch công tác…</p>
      ) : query.error ? (
        <div className="flex flex-wrap items-center gap-2">
          <Notice message={query.error.message} />
          <Button type="button" variant="outline" onClick={() => void query.refetch()}>
            Thử tải lại
          </Button>
        </div>
      ) : !filtered.length ? (
        <p className="stats-empty">
          {search ? 'Không tìm thấy kỹ sư phù hợp.' : 'Chưa có kỹ sư trong phạm vi báo cáo.'}
        </p>
      ) : (
        <>
          <div aria-live="polite">
            <strong className="text-base">
              {total.toLocaleString('vi-VN')} ngày công tác · {filtered.filter((row) => row.total).length}/
              {filtered.length} kỹ sư đi công tác{cutoff}
            </strong>
          </div>
          <div className="stats-table" role="region" aria-label={title + ' ' + period} tabIndex={0}>
            <table>
              <thead>
                <tr>
                  {['Kỹ sư', 'Tổng ngày', ...columns].map((item) => (
                    <th key={item} scope="col">
                      {item}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map((row) => (
                  <Fragment key={row.id}>
                    <tr>
                      <th scope="row">
                        <button
                          type="button"
                          disabled={!row.total}
                          aria-expanded={expanded === row.id}
                          onClick={() => setExpanded(expanded === row.id ? '' : row.id)}
                        >
                          {expanded === row.id ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                          {row.name}
                        </button>
                      </th>
                      <td>
                        <div className="trip-total">
                          <span>
                            <i style={{ width: (row.total / Math.max(filtered[0].total, 1)) * 100 + '%' }} />
                          </span>
                          {row.total}
                        </div>
                      </td>
                      {row.counts.map((value, i) => (
                        <td key={i}>{value}</td>
                      ))}
                    </tr>
                    {expanded === row.id && row.total > 0 && (
                      <tr>
                        <td className="stats-records" colSpan={columns.length + 2}>
                          <div className="trip-dates">
                            {row.dates.map((date) => (
                              <time key={date} dateTime={date}>
                                {date.split('-').reverse().join('/')}
                              </time>
                            ))}
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row">Tổng cộng</th>
                  <td>{total}</td>
                  {totals.map((value, i) => (
                    <td key={i}>{value}</td>
                  ))}
                </tr>
              </tfoot>
            </table>
          </div>
        </>
      )}
    </article>
  );
}
