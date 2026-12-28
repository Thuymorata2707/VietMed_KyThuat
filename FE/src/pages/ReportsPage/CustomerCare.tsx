import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Download, Phone, Search } from 'lucide-react';
import { PaginationBar } from '@/components/DataListControls';
import { exportReportXlsx } from '@/utils/xlsxExport';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import type { TechnicalReportGroup, WorkReportRow } from './index';

export type FleetCustomer = {
  id: string;
  name: string;
  province?: string | null;
  phone?: string | null;
  contactPerson?: string | null;
  engineer?: string | null;
  installed: number;
};

type Props = {
  from: string;
  to: string;
  fleet?: FleetCustomer[];
  groups: TechnicalReportGroup[];
  rows: WorkReportRow[];
  onOpen: (id: string) => void;
};

const closed = new Set(['CANCELLED', 'COMPLETED', 'INSTALLED', 'RETURNED', 'RESOLVED']);
const rankings = {
  installed: 'Nhiều máy đang lắp',
  total: 'Nhiều công việc',
  repair: 'Nhiều lượt sửa chữa',
  open: 'Việc chưa xong',
  quiet: 'Có máy, không có việc khớp bộ lọc',
};
type Ranking = keyof typeof rankings;

export function customerActivity({ fleet = [], groups, rows }: Pick<Props, 'fleet' | 'groups' | 'rows'>) {
  const open = new Map<string, number>();
  const provinces = new Map<string, string>();
  for (const row of rows) {
    if (!row.customerId) continue;
    provinces.set(row.customerId, row.province);
    if (!closed.has(row.status)) open.set(row.customerId, (open.get(row.customerId) ?? 0) + 1);
  }
  const customers = new Map(fleet.map(item => [item.id, item]));
  const activity = new Map(groups.filter(group => provinces.has(group.id)).map(group => [group.id, group]));
  const ids = new Set([...customers.keys(), ...activity.keys()]);
  return Array.from(ids, id => {
    const customer = customers.get(id);
    const group = activity.get(id);
    return {
      id, name: customer?.name || group?.label || '',
      province: customer?.province || provinces.get(id),
      installed: customer?.installed, customer, group,
      total: group?.total ?? 0, repair: group?.repair ?? 0, open: open.get(id) ?? 0,
    };
  }).filter(item => item.installed || item.total);
}

type Item = ReturnType<typeof customerActivity>[number];

function rank(items: Item[], key: Ranking) {
  const metric = key === 'quiet' ? 'installed' : key;
  return items.filter(item => (item[metric] ?? 0) > 0 && (key !== 'quiet' || !item.total))
    .sort((a, b) => (b[metric] ?? 0) - (a[metric] ?? 0) || b.total - a.total || a.name.localeCompare(b.name, 'vi'));
}

function normalize(text: string) {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/đ/g, 'd').replace(/\s/g, '');
}

function Leaders({ items, metric, onOpen }: { items: Item[]; metric: 'installed' | 'total'; onOpen: Props['onOpen'] }) {
  const leaders = rank(items, metric).slice(0, 5);
  const peak = leaders[0]?.[metric] || 1;
  return (
    <Card className="min-w-0 p-4">
      <h2 className="mb-2 text-sm font-semibold">{metric === 'installed' ? 'Top 5 khách hàng theo số máy đang lắp' : 'Top 5 khách hàng theo số việc trong kỳ'}</h2>
      {leaders.map((item, index) => {
        const count = item[metric] ?? 0;
        const content = <>
          <span className="text-muted-foreground">{index + 1}</span>
          <span className="truncate text-left font-medium" title={item.name}>{item.name}</span>
          <span className="h-2 overflow-hidden rounded-sm bg-muted">
            <span className={metric === 'installed' ? 'block h-full bg-primary/80' : 'block h-full bg-slate-500'} style={{ width: (100 * count / peak) + '%' }} />
          </span>
          <strong className="text-right">{count}</strong>
        </>;
        const style = 'grid w-full grid-cols-[16px_minmax(0,1fr)_22%_36px] items-center gap-2 py-2 text-[13px] tabular-nums hover:text-primary';
        return metric === 'installed'
          ? <Link key={item.id} className={style} to={'/customers/' + item.id}>{content}</Link>
          : <button key={item.id} className={style} type="button" onClick={() => onOpen(item.id)}>{content}</button>;
      })}
      {!leaders.length && <p className="py-5 text-sm text-muted-foreground">{metric === 'installed' ? 'Không có máy đang lắp.' : 'Không có công việc trong kỳ.'}</p>}
    </Card>
  );
}

export function CustomerCare({ from, to, fleet, groups, rows, onOpen }: Props) {
  const [params, setParams] = useSearchParams();
  const requested = params.get('rank') || 'installed';
  const sort = Object.hasOwn(rankings, requested) ? requested as Ranking : 'installed';
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const items = useMemo(() => customerActivity({ fleet, groups, rows }), [fleet, groups, rows]);
  const filtered = useMemo(() => rank(items.filter(item => normalize(
    [item.name, item.province, item.customer?.contactPerson, item.customer?.phone, item.customer?.engineer].join(' '),
  ).includes(normalize(search))), sort), [items, search, sort]);
  function exportRanking() {
    exportReportXlsx({
      filename: `cham-soc-khach-hang-${from}-${to}.xlsx`,
      title: rankings[sort],
      subtitle: `Công việc từ ${from} đến ${to} · Số máy đang lắp tại thời điểm xuất`,
      columns: ['Khách hàng', 'Tỉnh', 'Máy đang lắp', 'Tổng việc', 'Chưa xong', 'Lắp đặt', 'Sửa chữa', 'Bảo trì', 'Demo', 'Nhận/trả', 'Hỗ trợ ứng dụng', 'Gần nhất trong kỳ', 'Kỹ sư', 'Liên hệ', 'Điện thoại'],
      rows: filtered.map(({ name, province, installed, total, open, group, customer }) => [
        name, province, installed, total, open, group?.installation ?? 0, group?.repair ?? 0,
        group?.maintenance ?? 0, group?.demo ?? 0, group?.deviceService ?? 0, group?.applicationSupport ?? 0,
        group?.lastWorkedAt && new Date(group.lastWorkedAt).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }),
        customer?.engineer, customer?.contactPerson, customer?.phone,
      ]),
    });
  }
  const size = 10;
  const pages = Math.max(1, Math.ceil(filtered.length / size));
  const current = Math.min(pages, page);
  const start = (current - 1) * size;
  const columns = 'grid gap-2 lg:grid-cols-[minmax(0,2fr)_72px_minmax(0,1.6fr)_minmax(0,1.2fr)_minmax(0,1.2fr)]';
  if (!fleet) return <p role="alert">Chưa tải được số máy đang lắp. Vui lòng kiểm tra phiên bản API.</p>;
  return (
    <div className="grid min-w-0 gap-4">
      <div className="grid min-w-0 gap-4 xl:grid-cols-2">
        <Leaders items={items} metric="installed" onOpen={onOpen} />
        <Leaders items={items} metric="total" onOpen={onOpen} />
      </div>
      <Card className="min-w-0 overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 p-4">
          <h2 className="mr-auto text-base font-semibold">Chăm sóc khách hàng <span className="text-sm font-normal text-muted-foreground">({filtered.length})</span></h2>
          <NativeSelect aria-label="Xếp hạng khách hàng" className="w-full sm:w-72" value={sort} onChange={event => {
            const next = new URLSearchParams(params);
            next.set('rank', event.target.value);
            setParams(next, { replace: true });
            setPage(1);
          }}>
            {Object.entries(rankings).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
          </NativeSelect>
          <label className="relative w-full sm:w-60">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={16} />
            <Input className="pl-9" aria-label="Tìm khách hàng trong xếp hạng" type="search" placeholder="Tên, tỉnh, SĐT, kỹ sư" value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} />
          </label>
          <Button variant="outline" disabled={!filtered.length} onClick={exportRanking} type="button">
            <Download size={16} /> Xuất Excel
          </Button>
        </div>
        <div className={columns + ' hidden border-y bg-muted/50 px-4 py-3 text-xs font-semibold text-muted-foreground lg:grid'}>
          <span>Khách hàng</span><span>Máy lắp</span><span>Công việc trong kỳ</span><span>Gần nhất</span><span>Liên hệ</span>
        </div>
        {filtered.slice(start, start + size).map(({ id, customer, name, installed, province, group, total, open }, index) => {
          const phone = customer?.phone?.replace(/[ .()-]/g, '');
          const details = group && [
            ['Lắp', group.installation], ['Sửa', group.repair], ['Bảo trì', group.maintenance],
            ['Demo', group.demo], ['Nhận/trả', group.deviceService], ['Ứng dụng', group.applicationSupport],
          ].filter(([, count]) => count).map(pair => pair.join(' ')).join(' · ');
          return (
            <div key={id} className={columns + ' items-center border-b px-4 py-3 text-sm tabular-nums last:border-0 hover:bg-muted/25'}>
              <div className="flex items-start gap-2">
                <span className="min-w-5 text-muted-foreground">{start + index + 1}</span>
                <div className="min-w-0 break-words">
                  {customer ? <Link className="font-semibold hover:text-primary" to={'/customers/' + id}>{name}</Link> : <strong>{name}</strong>}
                  <div className="mt-1 text-xs text-muted-foreground">{[province, customer?.engineer].filter(Boolean).join(' · ')}</div>
                </div>
              </div>
              <span className="font-semibold">{installed ?? '—'}<span className="lg:hidden"> máy đang lắp</span></span>
              {total ? <button type="button" className="text-left hover:underline" onClick={() => onOpen(id)}>
                <span className="font-semibold text-primary">{total} việc</span>
                {open > 0 && <span className="text-xs font-medium text-amber-800"> · {open} chưa xong</span>}
                <span className="mt-1 block text-xs text-muted-foreground">{details}</span>
              </button> : <span className="text-muted-foreground">Không có việc khớp bộ lọc</span>}
              <span className="text-[13px]"><span className="lg:hidden">Gần nhất trong kỳ · </span>{group?.lastWorkedAt ? new Date(group.lastWorkedAt).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : '—'}</span>
              <div className="min-w-0 break-words text-[13px]">
                {customer?.contactPerson && <div>{customer.contactPerson}</div>}
                {phone && /^\+?\d{8,15}$/.test(phone) ? <a className="inline-flex items-center gap-1 text-primary" href={'tel:' + phone}><Phone size={13} />{phone}</a> : customer?.phone || '—'}
              </div>
            </div>
          );
        })}
        {!filtered.length && <p className="px-4 py-8 text-center text-sm text-muted-foreground">Không có khách hàng phù hợp.</p>}
        <PaginationBar count={filtered.length} itemLabel="khách hàng" page={current} pageSize={size} totalPages={pages} onPageChange={setPage} />
      </Card>
    </div>
  );
}
