import { displayLabel } from '../../utils/displayLabels';
import { categoryLabel } from '../../utils/machineDisplayName';
import type { WorkReportRow } from './index';

export const families = {
  service: 'Sửa chữa và bảo trì',
  installation: 'Lắp đặt',
  compare: 'Đối chiếu thiết bị',
};
export type Family = keyof typeof families;
export const topics = {
  progress: 'Tiến độ xử lý phiếu',
  year: 'Khối lượng theo năm',
  month: 'Khối lượng theo tháng',
  engineer: 'Khối lượng theo kỹ sư',
  model: 'Số phiếu theo model',
  type: 'Số phiếu theo loại máy',
  condition: 'Tình trạng máy khi tiếp nhận',
  fault: 'Nhóm lỗi thường gặp',
  province: 'Phân bố theo tỉnh, thành phố',
  customer: 'Khách hàng theo số phiếu',
  dealer: 'Lắp đặt theo đại lý',
  serial: 'Máy đã sửa nhiều lần',
  money: 'Chi phí sửa chữa theo model',
  common: 'Đối chiếu theo model',
  match: 'Lịch sử theo số sê-ri',
  issues: 'Hồ sơ cần kiểm tra',
};
export type Topic = keyof typeof topics;
export const sections: Record<Family, Topic[]> = {
  service: [
    'progress',
    'engineer',
    'year',
    'month',
    'model',
    'serial',
    'fault',
    'condition',
    'money',
    'customer',
    'province',
  ],
  installation: ['progress', 'engineer', 'year', 'month', 'model', 'type', 'serial', 'customer', 'dealer', 'province'],
  compare: ['common', 'match', 'issues'],
};
type Row = WorkReportRow;
type Entry = { label: string; values: (number | string)[]; rows: Row[] };
export type Analysis = { headers: string[]; entries: Entry[]; lead: string; unit?: string };
const number = (value: number) => value.toLocaleString('vi-VN');
export const fold = (value: string) =>
  value.normalize('NFD').replace(/\p{M}/gu, '').replace(/[Đđ]/g, 'd').toLowerCase().trim();
const keyOf = (text: string) => text.trim().toUpperCase();
const known = (text?: string | null) =>
  text?.trim() && !/^(?:-+|—|n\/?a|chưa có .*|không rõ.*)$/i.test(text.trim()) ? text.trim() : '';
const serial = (row: Row) => keyOf(known(row.serialNumber));
const model = (row: Row) => known(row.model);
const service = (row: Row) => row.kind === 'repair' || row.kind === 'maintenance';
const isInstallation = (row: Row) => row.kind === 'installation';
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

export function repairAmount(raw?: string | null) {
  const value = (raw ?? '')
    .trim()
    .replace(/(?:vnd|vnđ|đ|₫)$/i, '')
    .trim();
  if (!/^(?:\d+|\d{1,3}([., ])\d{3}(?:\1\d{3})*)$/.test(value)) return 0;
  const amount = Number(value.replace(/[., ]/g, ''));
  return Number.isSafeInteger(amount) ? amount : 0;
}

function dateParts(row: Row) {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:T|$)/.exec(row.date || '');
  if (!match) return null;
  const date = new Date(row.date);
  if (
    !Number.isFinite(date.getTime()) ||
    new Date(Date.UTC(+match[1], +match[2] - 1, +match[3])).toISOString().slice(0, 10) !== row.date.slice(0, 10)
  )
    return null;
  return { year: match[1], month: Number(match[2]) };
}

function people(row: Row) {
  if (row.engineers?.length) return row.engineers;
  if (row.engineerId) return [{ id: row.engineerId, name: row.engineer }];
  const names = row.installerName || (row.engineer && !/^Chưa /i.test(row.engineer) ? row.engineer : '');
  return names
    .split(/[,;+/&\n]|\s+và\s+/i)
    .map((name) => name.trim())
    .filter(Boolean)
    .map((name) => ({ id: keyOf(name), name }));
}

const patterns: [string, RegExp][] = [
  ['Nguồn và pin', /\b(nguon|pin|ac quy|khong len dien|sap nguon)\b/],
  ['Đầu dò và cảm biến', /\b(dau do|cam bien|probe|sensor)\b/],
  ['Hình ảnh và màn hình', /\b(hinh anh|man hinh|nhieu anh|mo anh|hien thi)\b/],
  ['Kết nối và truyền dữ liệu', /\b(ket noi|mang|wifi|lan|dicom|lis|pacs)\b/],
  ['Phần mềm và khởi động', /\b(phan mem|khoi dong|treo|windows|he dieu hanh)\b/],
  ['Cơ khí và đường dịch', /\b(bom|van|ong dan|ro ri|tac|co khi|dong co)\b/],
  ['Bo mạch', /\b(bo mach|board|main|mach dien)\b/],
  ['In ấn', /\b(may in|ket giay|khong in)\b/],
];

function groups(rows: Row[], labels: (row: Row) => { id: string; name: string }[]) {
  const result = new Map<string, { label: string; rows: Row[] }>();
  for (const row of rows) {
    for (const [id, name] of new Map(labels(row).map((person) => [person.id, person.name]))) {
      if (!id) continue;
      const group = result.get(id) ?? { label: name, rows: [] };
      group.rows.push(row);
      result.set(id, group);
    }
  }
  return [...result.values()];
}
function groupBy(rows: Row[], label: (row: Row) => string) {
  return groups(rows, (row) => {
    const name = label(row);
    return [{ name, id: keyOf(name) }];
  });
}
function rank(entries: Entry[]) {
  return entries.sort(
    (a, b) => Number(b.values[0]) - Number(a.values[0]) || a.label.localeCompare(b.label, 'vi', { numeric: true }),
  );
}
function counts(list: ReturnType<typeof groups>) {
  return rank(list.map(({ label, rows }) => ({ label, rows, values: [rows.length] })));
}

function finished(row: Row) {
  return (
    row.reviewStatus !== 'PENDING' &&
    row.reviewStatus !== 'NEEDS_REVISION' &&
    row.status === (isInstallation(row) ? 'INSTALLED' : 'COMPLETED')
  );
}

const vietnamDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });

export function stage(row: Row, today = vietnamDate.format(new Date())) {
  if (row.reviewStatus === 'NEEDS_REVISION') return 'Cần bổ sung';
  if (row.reviewStatus === 'PENDING') return 'Chờ duyệt';
  if (finished(row)) return 'Đã hoàn thành';
  if (overdue(row, today)) return 'Bảo trì quá hạn';
  if (row.status === 'WAITING_PARTS') return 'Chờ linh kiện';
  if (!people(row).length) return 'Chưa phân công';
  if (isInstallation(row)) return 'Chờ lắp đặt';
  return displayLabel(row.status);
}

function overdue(row: Row, today: string) {
  return (
    row.kind === 'maintenance' &&
    !finished(row) &&
    row.reviewStatus !== 'PENDING' &&
    row.reviewStatus !== 'NEEDS_REVISION' &&
    (row.status === 'OVERDUE' || Boolean(row.scheduledDate && row.scheduledDate.slice(0, 10) < today))
  );
}

function progress(rows: Row[], installation: boolean, today: string): Analysis {
  const entries = counts(groupBy(rows, (row) => stage(row, today)));
  const waiting = rows.filter((row) => row.reviewStatus === 'PENDING').length;
  const revised = rows.filter((row) => row.reviewStatus === 'NEEDS_REVISION').length;
  const done = rows.filter(finished).length;
  const late = rows.filter((row) => overdue(row, today)).length;
  const remaining = [
    [rows.length - done - waiting - revised, 'phiếu đang mở'],
    [waiting, 'phiếu chờ duyệt'],
    [revised, 'phiếu cần bổ sung'],
  ] as const;
  const pending = remaining.filter(([count]) => count > 0).map(([count, label]) => `${number(count)} ${label}`);
  const status =
    `Đã hoàn thành ${number(done)} trong ${number(rows.length)} phiếu.` +
    (pending.length ? ' Còn ' + new Intl.ListFormat('vi').format(pending) + '.' : '');
  return {
    headers: ['Trạng thái hiện tại', 'Số phiếu', ...(installation ? [] : ['Sửa chữa', 'Bảo trì'])],
    entries: entries.map((entry) => ({
      ...entry,
      values: installation
        ? entry.values
        : [
            entry.rows.length,
            entry.rows.filter((row) => row.kind === 'repair').length,
            entry.rows.filter((row) => row.kind === 'maintenance').length,
          ],
    })),
    lead: !rows.length
      ? 'Không có phiếu trong kỳ đã chọn.'
      : status + (late ? ` Có ${late} phiếu bảo trì quá hạn tính đến hôm nay.` : ''),
  };
}

function equipment(rows: Row[], installation: boolean): Analysis {
  const completed = [...new Map(rows.filter(finished).map((row) => [row.kind + '/' + row.id, row])).values()];
  const eligible = completed.filter((row) => installation || row.kind === 'repair');
  const missing = eligible.filter((row) => !serial(row)).length;
  const candidates = groupBy(eligible, serial);
  const identified = candidates.filter(
    (group) =>
      new Set(group.rows.map(model).filter(Boolean).map(keyOf)).size <= 1 &&
      new Set(group.rows.map((row) => row.machineId).filter(Boolean)).size <= 1,
  );
  const conflicts = candidates.length - identified.length;
  const excluded =
    (missing ? ` Bỏ qua ${missing} phiếu thiếu số sê-ri.` : '') +
    (conflicts ? ` Có ${conflicts} số sê-ri cần đối chiếu do khác model hoặc mã máy.` : '');
  if (installation) {
    const byModel = new Map<string, Entry>();
    for (const group of identified) {
      const name = group.rows.map(model).find(Boolean) || 'Chưa có model';
      const key = keyOf(name);
      const entry = byModel.get(key) ?? { label: name, values: [0, 0], rows: [] };
      entry.values[0] = Number(entry.values[0]) + 1;
      entry.values[1] = Number(entry.values[1]) + group.rows.length;
      entry.rows.push(...group.rows);
      byModel.set(key, entry);
    }
    return {
      headers: ['Model', 'Số máy', 'Phiếu lắp đặt'],
      entries: rank([...byModel.values()]),
      lead: `${identified.length} máy chính đã lắp đặt.${excluded}`,
    };
  }
  const entries = identified
    .filter((group) => group.rows.length >= 2)
    .map((group) => {
      const ordered = [...group.rows].sort((a, b) =>
        (b.completedAt || b.date || '').localeCompare(a.completedAt || a.date || ''),
      );
      const latest = ordered[0];
      return {
        label: group.label,
        rows: ordered,
        values: [
          ordered.length,
          ordered.map(model).find(Boolean) || '—',
          latest.customer,
          latest.completedAt?.slice(0, 10).split('-').reverse().join('/') || '—',
        ],
      };
    });
  return {
    headers: ['Số sê-ri', 'Số lần sửa', 'Model', 'Khách hàng gần nhất', 'Ngày sửa gần nhất'],
    entries: rank(entries),
    lead: `${entries.length} trong ${identified.length} máy có từ hai phiếu sửa chữa đã hoàn thành trong kỳ.${excluded}`,
  };
}

export function analyze(
  input: Row[],
  family: Family,
  topic: Topic,
  from: string,
  to: string,
  today = vietnamDate.format(new Date()),
): Analysis {
  const pool = input.filter((row) => (service(row) || isInstallation(row)) && row.status !== 'CANCELLED');
  const rows = family === 'compare' ? pool : pool.filter(family === 'installation' ? isInstallation : service);
  if (topic === 'progress') return progress(rows, family === 'installation', today);
  if (topic === 'serial') return equipment(rows, family === 'installation');
  const years = Array.from({ length: Math.min(11, Number(to.slice(0, 4)) - Number(from.slice(0, 4)) + 1) }, (_, i) =>
    String(Number(from.slice(0, 4)) + i),
  );
  const dates = new Map(rows.map((row) => [row, dateParts(row)]));
  const unknown = rows.filter((row) => !dates.get(row));
  const yearsWithData = [...years];
  const yearOf = (row: Row) =>
    dates.get(row)?.year ?? (years.includes(row.date?.slice(0, 4)) ? row.date.slice(0, 4) : 'Không rõ năm');
  if (unknown.some((row) => yearOf(row) === 'Không rõ năm')) yearsWithData.push('Không rõ năm');
  const total = number(rows.length);
  const subject = family === 'installation' ? 'lắp đặt' : 'sửa chữa và bảo trì';

  if (topic === 'year' || topic === 'month') {
    const months = topic === 'month';
    const entries = yearsWithData.map((label) => {
      const items = rows.filter((row) => yearOf(row) === label);
      const values = months
        ? Array.from({ length: 13 }, (_, i) => items.filter((row) => (dates.get(row)?.month ?? 13) === i + 1).length)
        : family === 'service'
          ? [
              items.filter((row) => row.kind === 'repair').length,
              items.filter((row) => row.kind === 'maintenance').length,
            ]
          : [];
      return { label, rows: items, values: [items.length, ...values] };
    });
    const peak = [...entries]
      .filter((entry) => entry.label !== 'Không rõ năm')
      .sort((a, b) => b.rows.length - a.rows.length)[0];
    const headers = months
      ? [...Array.from({ length: 12 }, (_, i) => 'T' + (i + 1)), 'Không rõ tháng']
      : family === 'service'
        ? ['Sửa chữa', 'Bảo trì']
        : [];
    return {
      headers: ['Năm', 'Số phiếu', ...headers],
      entries,
      lead: months
        ? `${total} phiếu ${subject} trong kỳ.${unknown.length ? ' Có ' + unknown.length + ' phiếu chưa xác định được tháng.' : ''}`
        : `${total} phiếu ${subject} trong kỳ.${years.length > 1 && peak?.rows.length ? ' Năm ' + peak.label + ' ghi nhận ' + number(peak.rows.length) + ' phiếu, nhiều nhất trong kỳ.' : ''}`,
    };
  }
  if (topic === 'model' || topic === 'type') {
    const byModel = topic === 'model';
    const entries = rank(
      groupBy(rows, (row) =>
        byModel
          ? model(row) || 'Chưa có model'
          : row.productCategory === 'OTHER'
            ? 'Máy khác'
            : categoryLabel(row.productCategory) || 'Chưa rõ loại máy',
      ).map(({ label, rows }) => ({
        label,
        rows,
        values: [rows.length, ...yearsWithData.map((year) => rows.filter((row) => yearOf(row) === year).length)],
      })),
    );
    return {
      headers: [byModel ? 'Model' : 'Loại máy', 'Số phiếu', ...yearsWithData],
      entries,
      lead: `${total} phiếu ${subject} trong kỳ, phân theo ${byModel ? 'model' : 'loại'} máy chính.`,
    };
  }
  if (topic === 'money') {
    const paid = rows.filter((row) => row.kind === 'repair' && repairAmount(row.repairCost) > 0);
    const cost = (list: Row[]) => sum(list.map((row) => repairAmount(row.repairCost)));
    return {
      headers: ['Model', 'Chi phí (đ)', 'Số phiếu'],
      unit: 'đ',
      entries: rank(
        groupBy(paid, (row) => model(row) || 'Chưa có model').map(({ label, rows }) => ({
          label,
          rows,
          values: [cost(rows), rows.length],
        })),
      ),
      lead: `${number(cost(paid))} đ trên ${paid.length} phiếu sửa chữa có chi phí lớn hơn 0.`,
    };
  }
  if (topic === 'common' || topic === 'match') {
    const bySerial = topic === 'match';
    const all = groupBy(rows, bySerial ? serial : model).map(({ label, rows }) => {
      const installed = rows.filter(isInstallation).length;
      const repaired = rows.filter((row) => row.kind === 'repair').length;
      const maintained = rows.length - installed - repaired;
      return {
        label,
        rows,
        values: [
          rows.length,
          installed,
          repaired,
          maintained,
          ...(bySerial ? [[...new Set(rows.map(model).filter(Boolean))].join(', ') || '—'] : []),
        ],
      };
    });
    const both = all.filter(({ values }) => values[1] && (values[2] || values[3]));
    return {
      headers: [
        bySerial ? 'Số sê-ri' : 'Model',
        'Tổng số phiếu',
        'Lắp đặt',
        'Sửa chữa',
        'Bảo trì',
        ...(bySerial ? ['Model'] : []),
      ],
      entries: bySerial ? rank(all) : rank(both).slice(0, 30),
      lead: bySerial
        ? `${both.length} trong ${all.length} số sê-ri có cả phiếu lắp đặt và phiếu sửa chữa hoặc bảo trì trong kỳ.`
        : `${both.length} model có cả phiếu lắp đặt và phiếu sửa chữa hoặc bảo trì trong kỳ.${both.length > 30 ? ' (Top 30)' : ''}`,
    };
  }
  if (topic === 'issues') {
    const models = new Map(
      groupBy(rows, serial).map((group) => [group.label, new Set(group.rows.map(model).filter(Boolean).map(keyOf))]),
    );
    const machineIds = new Map(
      groupBy(rows, serial).map((group) => [
        group.label,
        new Set(group.rows.map((item) => item.machineId).filter(Boolean)),
      ]),
    );
    const entries = rows.flatMap((row) => {
      const reasons = [
        !dates.get(row) && 'Ngày không hợp lệ',
        !model(row) && 'Thiếu model',
        !serial(row) && finished(row) && 'Thiếu số sê-ri',
        (models.get(serial(row))?.size ?? 0) > 1 && 'Cùng số sê-ri nhưng khác model',
        (machineIds.get(serial(row))?.size ?? 0) > 1 && 'Cùng số sê-ri nhưng khác mã máy',
        !known(row.province) && 'Thiếu tỉnh, thành phố',
        !known(row.customer) && 'Thiếu khách hàng',
        finished(row) && !people(row).length && 'Thiếu người thực hiện',
        row.repairCost?.trim() &&
          !repairAmount(row.repairCost) &&
          !/^0+\s*(đ|vnd|vnđ)?$/i.test(row.repairCost.trim()) &&
          'Kiểm tra số tiền',
      ].filter(Boolean);
      return reasons.length
        ? [{ label: row.code, rows: [row], values: [reasons.length, reasons.join(' · '), row.source || '—'] }]
        : [];
    });
    return {
      headers: ['Mã phiếu', 'Số vấn đề', 'Cần kiểm tra', 'Nguồn nhập'],
      entries: rank(entries),
      lead: `${entries.length} trong ${total} phiếu có thông tin cần kiểm tra.`,
    };
  }
  if (topic === 'engineer') {
    const entries = counts(groups(rows, people));
    const unassigned = rows.filter((row) => !people(row).length).length;
    return {
      headers: ['Kỹ sư', 'Lượt tham gia', 'Đang mở', 'Chờ duyệt', 'Cần bổ sung', 'Đã hoàn thành'],
      entries: entries.map((entry) => {
        const done = entry.rows.filter(finished).length;
        const waiting = entry.rows.filter((row) => row.reviewStatus === 'PENDING').length;
        const revised = entry.rows.filter((row) => row.reviewStatus === 'NEEDS_REVISION').length;
        return {
          ...entry,
          values: [entry.rows.length, entry.rows.length - done - waiting - revised, waiting, revised, done],
        };
      }),
      lead: `${entries.length} kỹ sư tham gia ${rows.length - unassigned} phiếu, tổng cộng ${sum(entries.map((entry) => entry.rows.length))} lượt.${unassigned ? ' Còn ' + unassigned + ' phiếu chưa có người thực hiện.' : ''}`,
    };
  }
  if (topic === 'fault') {
    const entries = counts(
      groups(
        rows.filter((row) => row.kind === 'repair'),
        (row) => {
          const text = fold([row.condition, row.faultDescription, row.title].join(' '));
          const matches = patterns.filter(([, regex]) => regex.test(text)).map(([label]) => label);
          return (matches.length ? matches : ['Chưa phân loại']).map((name) => ({ name, id: name }));
        },
      ),
    );
    const first = entries.find((item) => item.label !== 'Chưa phân loại');
    return {
      headers: ['Nhóm lỗi', 'Số phiếu'],
      entries,
      lead: first ? `${first.label} · ${first.rows.length} phiếu` : '',
    };
  }
  if (topic === 'dealer' || topic === 'customer') {
    const dealer = topic === 'dealer';
    const entries = counts(
      groups(rows, (row) =>
        dealer
          ? row.dealer
            ? [row.dealer]
            : []
          : known(row.customer)
            ? [{ id: row.customerId || row.customer, name: row.customer }]
            : [],
      ),
    );
    const name = dealer ? 'Đại lý' : family === 'installation' ? 'Đơn vị sử dụng' : 'Khách hàng';
    return {
      headers: [name, 'Số phiếu'],
      entries,
      lead: `${entries.length} ${name.toLowerCase()} có thông tin trong kỳ, trong đó ${entries.filter((item) => item.rows.length > 1).length} có từ hai phiếu trở lên.`,
    };
  }
  if (topic === 'province') {
    const entries = counts(groups(rows, (row) => [{ id: known(row.province), name: row.province }]));
    return {
      headers: ['Tỉnh, thành phố', 'Số phiếu'],
      entries: entries.slice(0, 20),
      lead: `Có phiếu tại ${entries.length} tỉnh, thành phố.${entries.length > 20 ? ' Hiển thị 20 địa phương có nhiều phiếu nhất.' : ''}`,
    };
  }
  return {
    headers: ['Tình trạng', 'Số phiếu'],
    entries: counts(
      groupBy(
        rows.filter((row) => row.kind === 'repair'),
        (row) => row.condition?.trim() || 'Chưa ghi tình trạng',
      ),
    ),
    lead: '',
  };
}
