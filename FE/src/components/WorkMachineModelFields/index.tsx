import { AsyncEntityPicker } from '../../pages/EngineerTasksPage/components/AsyncEntityPicker';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { ModelInfoFields } from '../ModelInfoFields';
import { machineDisplayName, machineModelOptionLabel, machineProductName } from '../../utils/machineDisplayName';
import { getWarrantyStatus } from '../../utils/warrantyStatus';

export type WorkMachineOption = {
  id: string;
  machineCode?: string | null;
  serialNumber?: string | null;
  modelName?: string | null;
  name?: string | null;
  warrantyEndDate?: string | null;
  machineModel?: { id?: string | null } | null;
};

export type WorkMachineModelOption = {
  id: string;
  code?: string | null;
  name?: string | null;
  displayName?: string | null;
  manufacturer?: string | null;
  countryOfOrigin?: string | null;
  productCategory?: string | null;
  businessLine?: {
    name?: string | null;
    countryOfOrigin?: string | null;
    productCategory?: string | null;
    productIndustry?: {
      name?: string | null;
    } | null;
  } | null;
};

type WorkMachineModelFieldsProps = {
  deviceName: string;
  fieldClassName: string;
  installedMachines: WorkMachineOption[];
  onMachinePick: (machine: WorkMachineOption) => void;
  labelClassName: string;
  lockedByMachine?: boolean;
  machineModelId: string;
  machineModels: WorkMachineModelOption[];
  selectedMachineId?: string;
  modelName: string;
  onChange: (patch: {
    deviceName?: string;
    machineId?: string;
    machineModelId?: string;
    modelName?: string;
    serialNumber?: string;
  }) => void;
  serialNumber: string;
  serialRequired?: boolean;
};

export function WorkMachineModelFields({
  deviceName: _deviceName,
  fieldClassName,
  installedMachines,
  onMachinePick,
  labelClassName,
  lockedByMachine = false,
  machineModelId,
  machineModels,
  selectedMachineId = '',
  modelName,
  onChange,
  serialNumber,
  serialRequired = false,
}: WorkMachineModelFieldsProps) {
  const selectedModelId = machineModelId || modelIdByName(machineModels, modelName);
  const selectedModel = machineModels.find((model) => model.id === selectedModelId);
  const selectedMachine = selectedMachineId ? installedMachines.find((machine) => machine.id === selectedMachineId) : null;

  const formatMachine = (row: WorkMachineOption) => ({
    row,
    value: row.id,
    label: [row.machineCode, row.serialNumber && `S/N ${row.serialNumber}`, row.modelName || row.name].filter(Boolean).join(' · '),
  });

  return (
    <>
      <div className={`${labelClassName} md:col-span-2`}>
        <AsyncEntityPicker<WorkMachineOption>
          label="Chọn máy đã lắp đặt"
          endpoint="/machines?inventoryStatus=INSTALLED"
          placeholder="Tìm mã máy, model hoặc S/N"
          inputClassName={fieldClassName}
          initialOptions={installedMachines.map(formatMachine)}
          formatOption={formatMachine}
          value={selectedMachineId}
          onChange={(_, machine) => {
            if (!machine) return;
            onMachinePick(machine);
            const machineModelName = machine.modelName || machine.name || '';
            onChange({
              machineId: machine.id,
              serialNumber: machine.serialNumber || '',
              modelName: machineModelName,
              deviceName: machine.name || machine.modelName || '',
              machineModelId: machine.machineModel?.id || modelIdByName(machineModels, machineModelName),
            });
          }}
        />
        {selectedMachine ? (
          <span className={`-mt-1 text-xs font-semibold ${getWarrantyStatus(selectedMachine.warrantyEndDate).className}`}>
            Bảo hành: {getWarrantyStatus(selectedMachine.warrantyEndDate).label}
            {selectedMachine.warrantyEndDate ? ` · đến ${new Date(selectedMachine.warrantyEndDate).toLocaleDateString('vi-VN')}` : ''}
          </span>
        ) : null}
      </div>
      <label className={labelClassName}>
        {lockedByMachine ? 'Model máy' : 'Model / tên thiết bị'}
        <NativeSelect
          className={fieldClassName}
          disabled={lockedByMachine}
          onChange={(event) => {
            const model = machineModels.find((item) => item.id === event.target.value);
            onChange({
              machineModelId: event.target.value,
              modelName: model?.name || model?.displayName || model?.code || '',
              deviceName: machineProductName(model) || machineDisplayName(model) || model?.displayName || model?.name || model?.code || '',
            });
          }}
          value={selectedModelId}
        >
          <option value="">Chọn model</option>
          {machineModels.map((model) => (
            <option key={model.id} value={model.id}>
              {machineModelLabel(model)}
            </option>
          ))}
        </NativeSelect>
      </label>
      <label className={labelClassName}>
        S/N máy
        <Input className={fieldClassName} onChange={(event) => onChange({ serialNumber: event.target.value })} required={serialRequired} value={serialNumber} />
      </label>
      <ModelInfoFields className="md:col-span-2" model={selectedModel} />
    </>
  );
}

export function modelIdByName(models: WorkMachineModelOption[], value: string) {
  const normalized = value.trim().toLowerCase();
  if (!normalized) return '';
  return models.find((model) => [model.name, model.displayName, model.code].filter(Boolean).some((item) => String(item).trim().toLowerCase() === normalized))?.id || '';
}

function machineModelLabel(model: WorkMachineModelOption) {
  return machineModelOptionLabel(model) || model.code || model.displayName || model.name || 'Model';
}
