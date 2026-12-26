import { Fragment, type KeyboardEvent, useMemo, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { ChevronDown, ChevronRight, Download, Search } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { NativeSelect } from '../../components/ui/native-select';
import { PaginationBar } from '../../components/DataListControls';
import { exportReportXlsx } from '../../utils/xlsxExport';
import { analyze, families, fold, sections, stage, topics, type Analysis, type Family, type Topic } from './statistics';
import type { WorkReportRow } from './index';
import { TripDaysPanel } from './TripDaysPanel';
import './statistics.css';

const format = (value: string | number) => (typeof value === 'number' ? value.toLocaleString('vi-VN') : value);
function titleOf(family: Family, topic: Topic) {
  if (family === 'installation') {
    if (topic === 'customer') return 'Lắp đặt theo đơn vị sử dụng';
    if (topic === 'serial') return 'Số máy đã lắp đặt';
    if (topic === 'progress') return 'Tiến độ lắp đặt';
  }
  return topics[topic];
}

const groups = { ...families, trips: 'Ngày công tác' };
const groupKeys = Object.keys(groups) as Array<keyof typeof groups>;

function useStatisticsSelection(from: string, to: string) {
  const [params, setParams] = useSearchParams();
  const trips = params.get('group') === 'trips';
  const family = (Object.keys(families) as Family[]).find((item) => item === params.get('group')) ?? 'service';
  const topic = sections[family].find((item) => item === params.get('topic')) ?? sections[family][0];
  function choose(group: Family | 'trips', nextTopic?: Topic) {
    if (trips ? group === 'trips' : group === family && topic === nextTopic) return;
    const next = new URLSearchParams(params);
    next.set('view', 'statistics');
    next.set('group', group);
    if (nextTopic) next.set('topic', nextTopic);
    else next.delete('topic');
    next.set('from', from);
    next.set('to', to);
    setParams(next);
  }
  return { params, trips, family, topic, choose };
}

function moveFocus(event: KeyboardEvent<HTMLElement>) {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const buttons = Array.from(event.currentTarget.querySelectorAll('button'));
  const index = buttons.findIndex((button) => button === event.target);
  if (index < 0) return;
  const columns = buttons.filter((button) => button.offsetTop === buttons[0].offsetTop).length;
  let next: number;
  switch (event.key) {
    case 'Home': next = 0; break;
    case 'End': next = buttons.length - 1; break;
    case 'ArrowLeft': next = index - 1; break;
    case 'ArrowRight': next = index + 1; break;
    case 'ArrowUp': next = index - (columns === buttons.length ? 1 : columns); break;
    case 'ArrowDown': next = index + (columns === buttons.length ? 1 : columns); break;
    default: return;
  }
  event.preventDefault();
  buttons[(next + buttons.length) % buttons.length].focus();
}

export function StatisticsGroups({ from, to }: { from: string; to: string }) {
  const { trips, family, choose } = useStatisticsSelection(from, to);
  const selected = trips ? 'trips' : family;
  return (
    <nav className="stats-groups" aria-label="Nhóm thống kê" onKeyDown={moveFocus}>
      {groupKeys.map((key) => (
        <button
          type="button"
          key={key}
          aria-pressed={selected === key}
          onClick={() => {
            if (selected !== key) choose(key, key === 'trips' ? undefined : sections[key][0]);
          }}
        >
          <span>{groups[key]}</span>
        </button>
      ))}
    </nav>
  );
}

export function StatisticsPanel({
  accountId,
  rows,
  from,
  to,
  completed,
}: {
  accountId: string;
  rows?: WorkReportRow[];
  from: string;
  to: string;
  completed: boolean;
}) {
  const { params, trips, family, topic, choose } = useStatisticsSelection(from, to);
  const data = useMemo(() => rows && analyze(rows, family, topic, from, to), [rows, family, topic, from, to]);
  if (!trips && !data) return null;
  const label = titleOf(family, topic);
  return (
    <section className="stats-panel" aria-label="Thống kê nghiệp vụ">
      {trips ? (
        <TripDaysPanel accountId={accountId} />
      ) : (
        data && (
          <div className="stats-layout">
            <nav onKeyDown={moveFocus} className="stats-menu" aria-label="Mục thống kê">
              {sections[family].map((key) => (
                <button key={key} type="button" aria-pressed={topic === key} onClick={() => choose(family, key)}>
                  {titleOf(family, key)}
                </button>
              ))}
            </nav>
            <NativeSelect
              className="stats-picker"
              aria-label="Chọn mục thống kê"
              value={topic}
              onChange={(event) => choose(family, event.target.value as Topic)}
            >
              {sections[family].map((key) => (
                <option key={key} value={key}>
                  {titleOf(family, key)}
                </option>
              ))}
            </NativeSelect>
            <StatisticsResult
              key={params.toString()}
              data={data}
              topic={topic}
              label={label}
              family={family}
              from={from}
              to={to}
              completed={completed}
            />
          </div>
        )
      )}
    </section>
  );
}

function StatisticsResult({
  data,
  topic,
  family,
  label,
  from,
  to,
  completed,
}: {
  data: Analysis;
  topic: Topic;
  family: Family;
  label: string;
  from: string;
  to: string;
  completed: boolean;
}) {
  const [filter, setFilter] = useState('');
  const [page, setPage] = useState(1);
  const [expanded, setExpanded] = useState<number>();
  const pageSize = 12;
  const search = fold(filter);
  const entries = search ? data.entries.filter((item) => fold(item.label).includes(search)) : data.entries;
  const pages = Math.max(1, Math.ceil(entries.length / pageSize));
  const current = Math.min(page, pages);
  const visible = entries.slice((current - 1) * pageSize, current * pageSize);
  const period = [from, to].map((day) => day.split('-').reverse().join('/')).join(' – ');
  const basis = completed
    ? 'Ngày hoàn thành'
    : family === 'installation'
      ? 'Ngày lắp đặt'
      : family === 'compare'
        ? 'Ngày lắp đặt, ngày báo sửa hoặc lịch bảo trì'
        : ['serial', 'fault', 'condition', 'money'].includes(topic)
          ? 'Ngày báo sửa'
          : 'Ngày báo sửa hoặc lịch bảo trì';
  function download() {
    exportReportXlsx({
      filename: `thong-ke-${family}-${topic}-${from}-${to}.xlsx`,
      title: families[family] + ' · ' + label,
      subtitle: `${basis} · ${period} · Không tính phiếu đã hủy`,
      filterHeaders: true,
      columns: data.headers,
      rows: entries.map((entry) => [entry.label, ...entry.values]),
    });
  }
  return (
    <article className="stats-result">
      <header>
        <div className="stats-heading">
          <h2 aria-live="polite">{label}</h2>
          <Button type="button" variant="outline" size="sm" disabled={!entries.length} onClick={download}>
            <Download size={15} />
            Xuất Excel
          </Button>
        </div>
        {data.lead && <p aria-live="polite">{data.lead}</p>}
      </header>
      {entries.length > 0 && topic !== 'issues' && (
        <Chart entries={entries} headers={data.headers} topic={topic} unit={data.unit} />
      )}
      {data.entries.length ? (
        <>
          <div className="stats-table" tabIndex={0} role="region" aria-label={'Bảng ' + label}>
            <table>
              <thead>
                <tr>
                  {data.headers.map((header, i) => (
                    <th scope="col" key={header}>
                      {i === 0 && topic !== 'year' && topic !== 'month' ? (
                        <label className="stats-search">
                          <Search size={15} aria-hidden="true" />
                          <Input
                            aria-label={'Lọc ' + header}
                            type="search"
                            placeholder={topic === 'progress' ? 'Lọc trạng thái' : 'Lọc ' + header.toLowerCase()}
                            value={filter}
                            onChange={(event) => {
                              setFilter(event.target.value);
                              setPage(1);
                              setExpanded(undefined);
                            }}
                          />
                        </label>
                      ) : (
                        header
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visible.map((entry, i) => (
                  <Fragment key={i}>
                    <tr>
                      <th scope="row">
                        <button
                          type="button"
                          disabled={!entry.rows.length}
                          aria-expanded={expanded === i}
                          onClick={() => setExpanded(expanded === i ? undefined : i)}
                        >
                          {expanded === i ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                          {entry.label}
                        </button>
                      </th>
                      {entry.values.map((value, index) => (
                        <td key={index} className={typeof value === 'string' ? 'stats-text' : ''}>
                          {format(value)}
                        </td>
                      ))}
                    </tr>
                    {expanded === i && (
                      <tr>
                        <td className="stats-records" colSpan={data.headers.length}>
                          <Records rows={entry.rows} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
          {!entries.length && <p className="stats-empty">Không có dòng phù hợp với từ khóa.</p>}
          {pages > 1 && (
            <PaginationBar
              count={entries.length}
              itemLabel="dòng"
              page={current}
              pageSize={pageSize}
              totalPages={pages}
              onPageChange={(value) => {
                setExpanded(undefined);
                setPage(value);
              }}
            />
          )}
        </>
      ) : (
        <p className="stats-empty">
          {topic === 'issues'
            ? 'Không có phiếu cần kiểm tra trong kỳ.'
            : topic === 'serial'
              ? family === 'installation'
                ? 'Chưa có máy đã lắp đặt có số sê-ri hợp lệ.'
                : 'Không có máy nào có từ hai phiếu sửa chữa đã hoàn thành.'
              : 'Không có dữ liệu phù hợp trong kỳ.'}
        </p>
      )}
    </article>
  );
}

function Records({ rows }: { rows: WorkReportRow[] }) {
  const [limit, setLimit] = useState(10);
  return (
    <div>
      {rows.slice(0, limit).map((row) => {
        const path = row.kind === 'repair' ? 'repairs' : row.kind === 'maintenance' ? 'maintenance' : 'installations';
        return (
          <div key={row.kind + row.id}>
            <Link to={`/${path}/${row.id}/update`}>{row.code}</Link> ·{' '}
            {row.kind === 'repair' ? 'Sửa chữa' : row.kind === 'maintenance' ? 'Bảo trì' : 'Lắp đặt'} · {stage(row)} ·{' '}
            {row.date?.slice(0, 10).split('-').reverse().join('/') || 'Chưa rõ ngày'} · {row.customer} · {row.model} ·{' '}
            {row.serialNumber} · {row.engineer || row.installerName || 'Chưa phân công'}
            {row.kind === 'repair' && (row.faultDescription || row.condition) && (
              <p>{row.faultDescription || row.condition}</p>
            )}
          </div>
        );
      })}
      {rows.length > limit && (
        <button type="button" onClick={() => setLimit(limit + 10)}>
          Xem thêm ({rows.length - limit})
        </button>
      )}
    </div>
  );
}

function Chart({ entries, headers, topic, unit }: Omit<Analysis, 'lead'> & { topic: Topic }) {
  if (topic === 'month') return <MonthlyChart entries={entries} />;
  const segments =
    topic === 'common' || topic === 'match'
      ? 3
      : (topic === 'year' || topic === 'progress') && headers.length === 4
        ? 2
        : 0;
  const bars = topic === 'year' || topic === 'progress' ? entries : entries.slice(0, 8);
  const caption =
    topic === 'year'
      ? 'Số phiếu theo năm'
      : topic === 'serial' && headers[0] === 'Số sê-ri'
        ? entries.length > bars.length
          ? '8 máy có số lần sửa nhiều nhất'
          : 'Số lần sửa theo máy'
        : headers[1] + (entries.length > bars.length ? ' · 8 dòng đầu bảng' : '');
  const max = Math.max(...bars.map(({ values }) => Number(values[0])));
  if (!max) return null;
  return (
    <figure className="stats-chart">
      <figcaption>
        {caption}
        {segments > 0 && (
          <span>
            {headers.slice(2, 2 + segments).map((name) => (
              <Fragment key={name}>
                <i />
                {name}
              </Fragment>
            ))}
          </span>
        )}
      </figcaption>
      {bars.map(({ label, values }, index) => (
        <div className="stats-bar" key={index}>
          <span title={label}>{label}</span>
          <div aria-hidden="true">
            {(segments ? values.slice(1, 1 + segments) : values.slice(0, 1)).map((value, i) => (
              <i key={i} style={{ width: (Number(value) / max) * 100 + '%' }} />
            ))}
          </div>
          <b>
            {format(values[0])}
            {unit ? ' ' + unit : ''}
          </b>
        </div>
      ))}
    </figure>
  );
}

function MonthlyChart({ entries }: Pick<Analysis, 'entries'>) {
  const [year, setYear] = useState('');
  const years = entries.filter((entry) => entry.label !== 'Không rõ năm');
  const visible = year ? years.filter((entry) => entry.label === year) : years;
  const totals = Array.from({ length: 12 }, (_, i) =>
    visible.reduce((sum, entry) => sum + Number(entry.values[i + 1]), 0),
  );
  const peak = Math.max(...totals, 1);
  return (
    <figure className="stats-chart">
      <figcaption>
        Số phiếu theo tháng
        {years.length > 1 && (
          <NativeSelect
            aria-label="Năm trên biểu đồ"
            className="text-sm"
            value={year}
            onChange={(event) => setYear(event.target.value)}
          >
            <option value="">Tất cả các năm</option>
            {years.map((entry) => (
              <option key={entry.label}>{entry.label}</option>
            ))}
          </NativeSelect>
        )}
      </figcaption>
      <div className="stats-months">
        {totals.map((total, i) => (
          <div key={i} title={`Tháng ${i + 1} · ${format(total)} phiếu`}>
            <b>{format(total)}</b>
            <div>
              <i style={{ height: (total / peak) * 100 + '%' }} />
            </div>
            <span>T{i + 1}</span>
          </div>
        ))}
      </div>
    </figure>
  );
}
