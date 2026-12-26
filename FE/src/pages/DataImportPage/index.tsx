import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { useState } from 'react';
import { AlertTriangle, Box, CheckCircle2, ClipboardCheck, Download, FileSpreadsheet, Loader2, Upload, Users } from 'lucide-react';
import { apiFetch, apiFetchAllPages } from '../../api';
import { Notice } from '../../components/Notice';
import { PageFrame } from '../../components/PageFrame';
import { PageTitle } from '../../components/PageTitle';
import { useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { queryKeys } from '../../lib/queryKeys';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';

type ImportSummary = {
  sourceFileName: string;
  machineRows: number;
  probeRows: number;
  distinctCustomerNames: number;
  duplicateMachineSerialGroups: number;
  existingMachineSerials: number;
  duplicateProbeSerialGroups: number;
  existingProbeSerials: number;
  rowsMissingCustomer: number;
  rowsMissingModel: number;
  rowsMissingCatalogModel: number;
  rowsMissingManufacturer: number;
  rowsMissingInstallDate: number;
  unresolvedInstallerNames: string[];
  unresolvedCheckerNames: string[];
  rowsMissingInstaller: number;
  warnings: string[];
  customerRows?: number;
  duplicateCustomerRows?: number;
  existingCustomers?: number;
  missingPhone?: number;
};

type PreviewResponse = {
  batchId: string;
  status: string;
  summary: ImportSummary;
};

type ImportResult = {
  createdCustomers: number;
  reusedCustomers: number;
  createdMachines: number;
  createdProbes: number;
  createdInstallationHistory: number;
  createdInventoryMovements: number;
  skippedDuplicateMachines: number;
  skippedProbeSerials: number;
  skippedMissingParty: number;
  missingInstallDate: number;
  alreadyImported?: boolean;
  customerResults?: Array<{ name: string; outcome: 'created' | 'reused' }>;
};

type QualityIssue = {
  key: string;
  label: string;
  count: number;
  examples?: string[];
  samples?: Array<{ ids: string[]; names: string[]; phone?: string | null }>;
};

type QualityReport = {
  generatedAt: string;
  issues: QualityIssue[];
  note: string;
};

type QualityRecord = Record<string, unknown>;

const numberFormatter = new Intl.NumberFormat('vi-VN');

export function DataImportPage() {
  const queryClient = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [importKind, setImportKind] = useState<'machines' | 'customers'>('machines');
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [acknowledged, setAcknowledged] = useState(false);
  const [qualityReport, setQualityReport] = useState<QualityReport | null>(null);
  const [qualityLoading, setQualityLoading] = useState(false);
  const [qualityExportKey, setQualityExportKey] = useState('');
  const [error, setError] = useState('');

  async function createPreview() {
    if (!file) return;
    setBusy(true);
    setError('');
    setResult(null);
    setPreview(null);
    setAcknowledged(false);
    try {
      const body = new FormData();
      body.append('file', file);
      body.append('kind', importKind);
      const response = await apiFetch<PreviewResponse>('/data-imports/preview', { method: 'POST', body });
      setPreview(response);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Không thể phân tích tệp Excel.');
    } finally {
      setBusy(false);
    }
  }

  async function commitImport() {
    if (!preview || !acknowledged) return;
    setBusy(true);
    setError('');
    try {
      const response = await apiFetch<ImportResult>('/data-imports/commit', {
        method: 'POST',
        body: JSON.stringify({ batchId: preview.batchId }),
      });
      setResult(response);
      setPreview(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['customers'] }),
        queryClient.invalidateQueries({ queryKey: ['resources'] }),
        queryClient.invalidateQueries({ queryKey: queryKeys.productCatalog.overview }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.overview }),
        queryClient.invalidateQueries({ queryKey: queryKeys.regions.list }),
      ]);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Không thể nhập dữ liệu.');
    } finally {
      setBusy(false);
    }
  }

  async function loadQualityReport() {
    setQualityLoading(true);
    setError('');
    try {
      setQualityReport(await apiFetch<QualityReport>('/data-imports/quality'));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Không tải được báo cáo chất lượng dữ liệu.');
    } finally {
      setQualityLoading(false);
    }
  }

  async function exportQualityIssue(issue: QualityIssue) {
    setQualityExportKey(issue.key);
    setError('');
    try {
      const params = new URLSearchParams({ issue: issue.key });
      const rows = await apiFetchAllPages<QualityRecord>(`/data-imports/quality/records?${params.toString()}`);
      const columns = [...new Set(rows.flatMap((row) => Object.keys(row)))];
      const escapeCsv = (value: unknown) => {
        let text = Array.isArray(value) ? value.join(' | ') : value instanceof Date ? value.toISOString() : String(value ?? '');
        if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
        return `"${text.replace(/"/g, '""')}"`;
      };
      const csv = [columns, ...rows.map((row) => columns.map((column) => row[column]))]
        .map((line) => line.map(escapeCsv).join(','))
        .join('\r\n');
      const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `kiem-tra-chat-luong-${issue.key}.csv`;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Không thể xuất danh sách cảnh báo.');
    } finally {
      setQualityExportKey('');
    }
  }

  return (
    <PageFrame>
      <div className="grid gap-5">
        <PageTitle eyebrow="Khách hàng & thiết bị" title="Nhập dữ liệu từ Excel" />

        {error ? <Notice message={error} /> : null}

        <Card className="grid gap-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#202124]">Kiểm tra chất lượng dữ liệu hiện có</h2>
              <p className="mt-1 text-sm text-[#667085]">Rà soát trường thiếu và bản ghi có khả năng trùng trước khi đưa dữ liệu chuẩn vào vận hành.</p>
            </div>
            <Button variant="outline" disabled={qualityLoading} onClick={() => void loadQualityReport()} type="button">
              {qualityLoading ? <Loader2 className="spin-icon" size={16} /> : <ClipboardCheck size={16} />}
              {qualityLoading ? 'Đang rà soát' : qualityReport ? 'Rà soát lại' : 'Kiểm tra dữ liệu'}
            </Button>
          </div>
          {qualityReport ? (
            <>
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {qualityReport.issues.map((issue) => (
                  <div className={`grid gap-1.5 rounded-md border p-3 ${issue.count ? 'border-amber-200 bg-amber-50/70' : 'border-emerald-200 bg-emerald-50/60'}`} key={issue.key}>
                    <span className="block text-xs font-semibold text-[#667085]">{issue.label}</span>
                    <strong className={`mt-1 block text-xl tabular-nums ${issue.count ? 'text-[#9a3412]' : 'text-[#166534]'}`}>{numberFormatter.format(issue.count)}</strong>
                    {issue.count > 0 ? (
                      <Button className="mt-1 w-fit" size="sm" variant="outline" disabled={Boolean(qualityExportKey)} onClick={() => void exportQualityIssue(issue)} type="button">
                        {qualityExportKey === issue.key ? <Loader2 className="spin-icon" size={14} /> : <Download size={14} />}
                        {qualityExportKey === issue.key ? 'Chuẩn bị tệp' : 'Xuất danh sách CSV'}
                      </Button>
                    ) : null}
                    {issue.samples?.length ? (
                      <div className="mt-2 grid gap-1 border-t border-black/5 pt-2 text-xs text-[#475467]">
                        {issue.samples.slice(0, 5).map((sample) => (
                          <span key={sample.ids.join('-')}>{sample.names.join(' / ')}{sample.phone ? ` · ${sample.phone}` : ''}</span>
                        ))}
                      </div>
                    ) : null}
                    {issue.examples?.length ? (
                      <div className="mt-2 grid gap-1 border-t border-black/5 pt-2 text-xs text-[#475467]">
                        {issue.examples.slice(0, 5).map((example) => <span className="break-words" key={example}>{example}</span>)}
                        {issue.count > issue.examples.length ? <span>… và {numberFormatter.format(issue.count - issue.examples.length)} bản ghi khác</span> : null}
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
              <p className="text-xs text-[#667085]">{qualityReport.note} Cập nhật lúc {new Date(qualityReport.generatedAt).toLocaleString('vi-VN')}.</p>
            </>
          ) : null}
        </Card>

        <Card className="grid gap-4 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-primary/10 text-primary"><FileSpreadsheet size={20} /></span>
            <div>
              <h2 className="text-base font-semibold text-[#202124]">{importKind === 'customers' ? 'Chọn tệp khách hàng' : 'Chọn tệp Excel'}</h2>
              <p className="mt-1 text-sm leading-6 text-[#667085]">{importKind === 'customers' ? 'Nhập danh sách hồ sơ khách hàng từ sheet Excel. Tệp cần có cột Tên khách hàng; các cột khác như điện thoại, email, mã số thuế, tỉnh thành, địa chỉ và người liên hệ là tùy chọn.' : 'Hỗ trợ các sheet Siêu âm, Xét nghiệm và Máy khác. Hệ thống xem trước serial trùng, giữ tên kỹ sư lịch sử và lưu model theo đúng nội dung Excel, không tự tạo model trong danh mục.'}</p>
            </div>
            </div>
            <label className="grid gap-1 text-xs font-medium text-muted-foreground">Loại dữ liệu
              <NativeSelect className="h-10 min-w-48 rounded-md border border-input bg-background px-3 text-sm text-foreground" value={importKind} onChange={(event) => { setImportKind(event.target.value as 'machines' | 'customers'); setFile(null); setPreview(null); setResult(null); setAcknowledged(false); }}>
                <option value="machines">Máy và đầu dò</option>
                <option value="customers">Khách hàng</option>
              </NativeSelect>
            </label>
          </div>

          <label className="relative grid min-h-32 cursor-pointer place-items-center gap-2 rounded-lg border border-dashed border-border bg-muted/30 p-5 text-center transition hover:border-primary/50 hover:bg-muted/50 focus-within:ring-2 focus-within:ring-ring/30">
            <Upload className="text-primary" size={22} />
            <span className="text-sm font-semibold text-foreground">{file?.name || (importKind === 'customers' ? 'Chọn tệp khách hàng .xlsx' : 'Chọn tệp .xlsx từ máy tính')}</span>
            <span className="text-xs text-muted-foreground">Dung lượng tối đa 15 MB</span>
            <Input
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="sr-only left-0 top-0"
              onChange={(event) => {
                setFile(event.target.files?.[0] ?? null);
                setPreview(null);
                setResult(null);
                setAcknowledged(false);
                setError('');
              }}
              type="file"
            />
          </label>

          <div className="flex flex-wrap justify-end gap-2">
            <Button disabled={!file || busy} onClick={() => void createPreview()} type="button">
              {busy && !result ? <Loader2 className="spin-icon" size={17} /> : <FileSpreadsheet size={17} />}
              Phân tích và xem trước
            </Button>
          </div>
        </Card>

        {preview ? (
          <Card className="grid gap-4 p-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#eef0f3] pb-4">
              <div>
                <h2 className="text-base font-semibold text-[#202124]">Bản xem trước</h2>
                <p className="mt-1 break-all text-sm text-[#667085]">{preview.summary.sourceFileName}</p>
              </div>
              <span className="rounded-full bg-[#fff7ed] px-3 py-1 text-xs font-semibold text-[#9a3412]">Chưa ghi vào dữ liệu chính</span>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {preview.summary.customerRows !== undefined ? <>
                <SummaryCard icon={<Users size={17} />} label="Dòng khách hàng" value={preview.summary.customerRows} />
                <SummaryCard icon={<Users size={17} />} label="Khách hàng đã có" value={preview.summary.existingCustomers ?? 0} />
                <SummaryCard icon={<AlertTriangle size={17} />} label="Nhóm trùng trong file" value={preview.summary.duplicateCustomerRows ?? 0} warning={(preview.summary.duplicateCustomerRows ?? 0) > 0} />
                <SummaryCard icon={<AlertTriangle size={17} />} label="Thiếu số điện thoại" value={preview.summary.missingPhone ?? 0} warning={(preview.summary.missingPhone ?? 0) > 0} />
              </> : <>
              <SummaryCard icon={<Users size={17} />} label="Tên khách hàng nhận diện được" value={preview.summary.distinctCustomerNames} />
              <SummaryCard icon={<Box size={17} />} label="Dòng máy" value={preview.summary.machineRows} />
              <SummaryCard icon={<Box size={17} />} label="Đầu dò" value={preview.summary.probeRows} />
              <SummaryCard icon={<AlertTriangle size={17} />} label="Nhóm serial máy trùng" value={preview.summary.duplicateMachineSerialGroups} warning={preview.summary.duplicateMachineSerialGroups > 0} />
              </>}
            </div>

            {preview.summary.warnings.length ? (
              <div className="grid gap-2 rounded-xl border border-[#fed7aa] bg-[#fff7ed] p-4">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-[#9a3412]"><AlertTriangle size={16} />Cần lưu ý</h3>
                {preview.summary.warnings.map((warning) => <p className="text-sm leading-5 text-[#7c2d12]" key={warning}>{warning}</p>)}
              </div>
            ) : (
              <p className="rounded-xl border border-[#bbf7d0] bg-[#f0fdf4] p-4 text-sm text-[#166534]">Không phát hiện cảnh báo cơ bản.</p>
            )}

            <label className="flex items-start gap-2 rounded-md border border-border bg-muted/30 p-3 text-sm leading-5 text-foreground">
              <Input checked={acknowledged} className="mt-0.5 accent-[#8d1825]" onChange={(event) => setAcknowledged(event.target.checked)} type="checkbox" />
              <span>Tôi đã xem cảnh báo. Bản ghi khách hàng trùng sẽ được ghép; dữ liệu hiện có không bị ghi đè.</span>
            </label>
            <div className="flex flex-wrap justify-end gap-2">
              <Button disabled={!acknowledged || busy} onClick={() => void commitImport()} type="button">
                {busy ? <Loader2 className="spin-icon" size={17} /> : <CheckCircle2 size={17} />}
                Xác nhận nhập vào database
              </Button>
            </div>
          </Card>
        ) : null}

        {result ? (
          <Card className="grid gap-3 border-emerald-200 bg-emerald-50/60 p-5 text-emerald-950">
            <h2 className="flex items-center gap-2 text-base font-semibold text-[#166534]"><CheckCircle2 size={19} />Đã nhập dữ liệu</h2>
            <p className="text-sm leading-5 text-[#14532d]">{importKind === 'customers' ? 'Danh sách khách hàng đã được xử lý.' : 'Khách hàng và thiết bị đã được tạo trong dữ liệu chính.'} Mở danh sách tương ứng để xem hồ sơ.</p>
            <div className="grid gap-2 text-sm text-[#14532d] sm:grid-cols-2 xl:grid-cols-3">
              <p>Khách hàng mới: <strong>{numberFormatter.format(result.createdCustomers)}</strong> · Đã ghép: <strong>{numberFormatter.format(result.reusedCustomers)}</strong></p>
              <p>Máy mới: <strong>{numberFormatter.format(result.createdMachines)}</strong></p>
              <p>Đầu dò mới: <strong>{numberFormatter.format(result.createdProbes)}</strong></p>
              <p>Lịch sử lắp đặt: <strong>{numberFormatter.format(result.createdInstallationHistory)}</strong></p>
              <p>Serial máy bỏ qua: <strong>{numberFormatter.format(result.skippedDuplicateMachines)}</strong></p>
              <p>Đầu dò bỏ qua: <strong>{numberFormatter.format(result.skippedProbeSerials)}</strong></p>
            </div>
            {result.customerResults?.length ? (
              <div className="overflow-hidden rounded-md border border-emerald-200 bg-white">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 border-b border-emerald-100 bg-emerald-50/70 px-3 py-2 text-xs font-semibold text-emerald-900"><span>Khách hàng</span><span>Kết quả</span></div>
                <ul className="max-h-72 divide-y divide-emerald-100 overflow-y-auto">
                  {result.customerResults.map((customer, index) => <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-3 py-2 text-sm" key={`${customer.name}-${index}`}><span className="break-words">{customer.name}</span><span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${customer.outcome === 'created' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-700'}`}>{customer.outcome === 'created' ? 'Đã tạo' : 'Đã ghép'}</span></li>)}
                </ul>
              </div>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Button asChild><Link to="/customers">Mở danh sách khách hàng</Link></Button>
              <Button asChild variant="outline"><Link to="/technical-machines?installState=INSTALLED">Mở hồ sơ máy</Link></Button>
            </div>
          </Card>
        ) : null}
      </div>
    </PageFrame>
  );
}

function SummaryCard({ icon, label, value, warning = false }: { icon: React.ReactNode; label: string; value: number; warning?: boolean }) {
  return (
    <Card className={`grid gap-3 p-4 shadow-none ${warning ? 'border-amber-200 bg-amber-50/70' : 'bg-muted/30'}`}>
      <div className="flex items-center gap-2 text-sm text-muted-foreground">{icon}<span>{label}</span></div>
      <strong className={`text-2xl font-semibold tabular-nums ${warning ? 'text-amber-800' : 'text-foreground'}`}>{numberFormatter.format(value)}</strong>
    </Card>
  );
}
