import { Input } from '@/components/ui/input';
import { useMemo, useState } from 'react';

export type EngineerPickerOption = {
  id: string;
  fullName?: string | null;
  email?: string | null;
};

export function EngineerPicker({
  className = '',
  disabled = false,
  engineers,
  label = 'Kỹ sư',
  mode = 'multiple',
  onChange,
  required = false,
  value,
}: {
  className?: string;
  disabled?: boolean;
  engineers: EngineerPickerOption[];
  label?: string;
  mode?: 'multiple' | 'single';
  onChange: (ids: string[]) => void;
  required?: boolean;
  value: string[];
}) {
  const [query, setQuery] = useState('');
  const visibleEngineers = useMemo(() => {
    const normalizedQuery = normalize(query);
    if (!normalizedQuery) return engineers;
    return engineers.filter((engineer) => normalize(`${engineer.fullName || ''} ${engineer.email || ''}`).includes(normalizedQuery));
  }, [engineers, query]);
  const selectedEngineers = value.map((id) => engineers.find((engineer) => engineer.id === id)).filter((engineer): engineer is EngineerPickerOption => Boolean(engineer));

  function toggle(id: string) {
    if (mode === 'single') {
      onChange(value[0] === id ? [] : [id]);
      return;
    }
    onChange(value.includes(id) ? value.filter((selectedId) => selectedId !== id) : [...value, id]);
  }

  return (
    <fieldset aria-label={label} className={`grid min-w-0 gap-2 ${className}`} disabled={disabled}>
      <legend className="text-sm font-semibold text-foreground">
        {label}{required ? <span className="ml-1 text-destructive" aria-hidden="true">*</span> : null}
      </legend>
      <Input
        aria-label={`Tìm ${label.toLocaleLowerCase('vi')}`}
        autoComplete="off"
        className="h-10"
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Tìm theo tên hoặc email"
        type="search"
        value={query}
      />
      {selectedEngineers.length ? (
        <div aria-live="polite" className="flex flex-wrap gap-1.5">
          {selectedEngineers.map((engineer) => (
            <span className="inline-flex min-h-7 max-w-full items-center gap-1.5 rounded-md border border-[#ead6d8] bg-[#fbf4f4] px-2 text-xs font-medium text-[#70202a]" key={engineer.id}>
              <span className="truncate">{engineer.fullName || engineer.email || 'Kỹ sư'}</span>
              <button aria-label={`Bỏ chọn ${engineer.fullName || engineer.email || 'kỹ sư'}`} className="grid size-5 shrink-0 place-items-center rounded hover:bg-white" onClick={() => toggle(engineer.id)} type="button">×</button>
            </span>
          ))}
        </div>
      ) : null}
      <div className="grid max-h-48 gap-1 overflow-y-auto rounded-lg border border-input bg-white p-1.5" role={mode === 'single' ? 'radiogroup' : 'group'} aria-label={label}>
        {visibleEngineers.map((engineer) => {
          const selected = value.includes(engineer.id);
          return (
            <label className={`flex min-h-10 min-w-0 cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition ${selected ? 'bg-[#fbf3f4] text-[#70202a]' : 'text-foreground hover:bg-muted/60'} ${disabled ? 'cursor-not-allowed opacity-60' : ''}`} key={engineer.id}>
              <input
                checked={selected}
                className="size-4 shrink-0 accent-[#8d1825]"
                disabled={disabled}
                name={mode === 'single' ? label : undefined}
                onChange={() => toggle(engineer.id)}
                required={required && mode === 'single' && value.length === 0}
                type={mode === 'single' ? 'radio' : 'checkbox'}
                value={engineer.id}
              />
              <span className="min-w-0 flex-1 truncate font-medium">{engineer.fullName || engineer.email || 'Kỹ sư'}</span>
              {engineer.fullName && engineer.email ? <span className="hidden max-w-[45%] truncate text-xs text-muted-foreground sm:block">{engineer.email}</span> : null}
            </label>
          );
        })}
        {!visibleEngineers.length ? <p className="px-2.5 py-3 text-sm text-muted-foreground">{engineers.length ? 'Không tìm thấy kỹ sư phù hợp.' : 'Chưa có kỹ sư trong phạm vi.'}</p> : null}
      </div>
    </fieldset>
  );
}

function normalize(value: string) {
  return value.trim().toLocaleLowerCase('vi').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}
