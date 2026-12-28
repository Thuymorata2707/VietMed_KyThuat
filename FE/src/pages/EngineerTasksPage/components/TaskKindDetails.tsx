import { TicketField } from '@/components/TicketDialog';
import { DataTable } from '@/components/DataTable';
import type { EngineerTask, InstallationDeviceItem } from '../types';
import { deviceConditionLabel, formatDate, taskModelText, warrantyStatusLabel } from '../utils';

export function TaskKindDetails({ task }: { task: EngineerTask }) {
  return (
    <div className="grid min-w-0 gap-4">
      {task.kind === 'repair' ? <RepairDetails task={task} /> : null}
      {task.kind === 'maintenance' ? <MaintenanceDetails task={task} /> : null}
      {task.kind === 'installation' && task.accessories?.length ? <SimpleListBlock items={task.accessories} title="Phụ kiện lắp đặt" /> : null}
      {task.kind === 'installation' ? <InstallationDetails task={task} /> : null}
      {task.usedParts?.length ? <SimpleListBlock title="Linh kiện" items={task.usedParts.map(part =>
        [part.name, part.serialNumber, part.status && ({ PLANNED: 'Dự kiến', USED: 'Đã dùng', WAITING: 'Đang chờ', RETURNED: 'Đã trả' })[part.status], [part.quantity, part.unit].filter(Boolean).join(' ')].filter(Boolean).join(' · ')
      )} /> : null}
    </div>
  );
}

function RepairDetails({ task }: { task: Extract<EngineerTask, { kind: 'repair' }> }) {
  return (
    <div className="grid min-w-0 gap-3 [overflow-wrap:anywhere]">
      <h3 className="text-[15px] font-semibold">Thông tin sửa chữa</h3>
      <div className="grid min-w-0 gap-x-6 gap-y-2 md:grid-cols-2">
        <TicketField label="Ngày tiếp nhận" value={task.reportedAt ? formatDate(task.reportedAt) : '-'} />
        <TicketField label="Ngày dự kiến sửa chữa" value={task.scheduledDate ? formatDate(task.scheduledDate) : '-'} />
        <TicketField label="Ngày kết thúc sửa chữa" value={task.completedAt ? formatDate(task.completedAt) : '-'} />
        <TicketField label="Mức độ ưu tiên" value={priorityLabel(task.priority)} />
        <TicketField label="Người tạo phiếu" value={task.createdBy?.fullName || task.createdBy?.email || '-'} />
        <TicketField label="Kỹ sư phụ trách" value={task.assignments?.map((assignment) => assignment.engineer?.fullName || assignment.engineer?.email).filter(Boolean).join(', ') || task.engineer?.fullName || task.engineer?.email || 'Chưa phân công'} />
        <TicketField label="Đơn vị sử dụng" value={task.usingDepartment || '-'} />
        <TicketField label="Người đại diện" value={task.representative || task.customer?.contactPerson || '-'} />
        <TicketField label="Chức vụ người đại diện" value={task.representativePosition || '-'} />
        <TicketField label="Số điện thoại" value={task.contactPhone || task.customer?.contactPhone || task.customer?.phone || '-'} />
        <TicketField label="Địa chỉ" value={task.address || task.customer?.fullAddress || task.customer?.address || '-'} wide />
        {(task.deviceName || task.machine?.name) !== (task.modelName || task.machine?.modelName) &&
          <TicketField label="Tên thiết bị" value={task.deviceName || task.machine?.name || '-'} />}
        <TicketField label="Model" value={task.modelName || task.machine?.modelName || '-'} />
        <TicketField label="S/N" value={task.serialNumber || task.machine?.serialNumber || '-'} />
        <TicketField label="Bảo hành" value={warrantyStatusLabel(task.warrantyStatus)} />
        <TicketField label="Thời hạn bảo hành" value={task.warrantyTerm || '-'} />
        <TicketField label="Mô tả lỗi" value={task.description || '-'} wide />
        <TicketField label="Kiểm tra tình trạng thiết bị" value={task.conditionAssessment || '-'} wide />
        <TicketField label="Phụ kiện tiếp nhận" value={task.receivedAccessories || '-'} wide />
        <TicketField label="Nguyên nhân sơ bộ" value={task.preliminaryCause || '-'} wide />
        {task.repairMethod && task.resultNote !== task.repairMethod && !task.resultNote?.startsWith(task.repairMethod + ' · ') &&
          <TicketField label="Phương pháp sửa chữa" value={task.repairMethod} wide />}
        <TicketField label="Hư hỏng, khắc phục và chi phí" value={task.repairCostItems || '-'} wide />
        <TicketField label="Tổng chi phí sửa chữa" value={task.totalRepairCost && /^\d+$/.test(task.totalRepairCost) ? Number(task.totalRepairCost).toLocaleString('vi-VN') + ' đ' : task.totalRepairCost || '-'} />
        <TicketField label="Chi phí bằng chữ" value={task.repairCostInWords || '-'} />
        <TicketField label="Kết quả xử lý" value={task.resultNote || '-'} wide />
        <TicketField label="Phản hồi khách hàng" value={task.customerFeedback || '-'} wide />
      </div>
    </div>
  );
}

function MaintenanceDetails({ task }: { task: Extract<EngineerTask, { kind: 'maintenance' }> }) {
  return (
    <div className="grid min-w-0 gap-3 [overflow-wrap:anywhere]">
      <h3 className="text-[15px] font-semibold">Thông tin bảo trì</h3>
      <div className="grid min-w-0 gap-x-6 gap-y-2 md:grid-cols-2">
        <TicketField label="Loại bảo trì" value={maintenanceTypeLabel(task.type)} />
        <TicketField label="Ngày bảo trì" value={task.scheduledDate ? formatDate(task.scheduledDate) : '-'} />
        <TicketField label="Ngày hoàn thành" value={task.completedAt ? formatDate(task.completedAt) : '-'} />
        <TicketField label="Lịch bảo trì tiếp theo" value={task.nextDueDate ? formatDate(task.nextDueDate) : '-'} />
        <TicketField label="Kỹ sư phụ trách" value={task.assignments?.map((assignment) => assignment.engineer?.fullName || assignment.engineer?.email).filter(Boolean).join(', ') || task.engineer?.fullName || task.engineer?.email || 'Chưa phân công'} />
        <TicketField label="Đơn vị sử dụng" value={task.usingDepartment || '-'} />
        <TicketField label="Người đại diện" value={task.representative || task.customer?.contactPerson || '-'} />
        <TicketField label="Số điện thoại" value={task.contactPhone || task.customer?.contactPhone || task.customer?.phone || '-'} />
        <TicketField label="Địa chỉ" value={task.address || task.customer?.fullAddress || task.customer?.address || '-'} wide />
        {(task.deviceName || task.machine?.name) !== (task.modelName || task.machine?.modelName) &&
          <TicketField label="Tên thiết bị" value={task.deviceName || task.machine?.name || '-'} />}
        <TicketField label="Model" value={task.modelName || task.machine?.modelName || '-'} />
        <TicketField label="S/N" value={task.serialNumber || task.machine?.serialNumber || '-'} />
        <TicketField label="Checklist công việc" value={task.checklist?.join('\n') || '-'} wide />
        <TicketField label="Phụ kiện tiếp nhận" value={task.receivedAccessories || '-'} wide />
        <TicketField label="Ghi chú bảo trì" value={task.description || '-'} wide />
        <TicketField label="Kết quả bảo trì" value={task.resultNote || '-'} wide />
      </div>
    </div>
  );
}

function InstallationDetails({ task }: { task: Extract<EngineerTask, { kind: 'installation' }> }) {
  const deviceItems = task.installedDeviceItems || [];

  return (
    <div className="grid min-w-0 gap-3 [overflow-wrap:anywhere]">
      <h3 className="text-[15px] font-semibold">Phiếu bàn giao và bảo hành thiết bị</h3>
      <div className="grid min-w-0 gap-x-6 gap-y-2 md:grid-cols-2">
        <TicketField label="Ngày lắp đặt" value={task.installedAt ? formatDate(task.installedAt) : '-'} />
        <TicketField label="Kỹ sư thực hiện" value={task.assignments?.map((assignment) => assignment.engineer?.fullName || assignment.engineer?.email).filter(Boolean).join(', ') || task.installedBy?.fullName || '-'} />
        <TicketField label="Model" value={taskModelText(task) || '-'} />
        <TicketField label="S/N" value={task.machine?.serialNumber || '-'} />
        <TicketField label="Người kiểm tra" value={task.checkedByNameSnapshot || '-'} />
        <TicketField label="Người lắp đặt" value={task.handoverInstallerName || '-'} />
        <TicketField label="Chức vụ bên bàn giao" value={task.handoverInstallerPosition || '-'} />
        <TicketField label="Phương tiện đi" value={task.handoverVehicle || '-'} />
        <TicketField label="Ngày đi" value={task.handoverDepartureDate ? formatDate(task.handoverDepartureDate) : '-'} />
        <TicketField label="Địa chỉ lắp đặt" value={task.receiverInstallAddress || '-'} wide />
        <TicketField label="Người đại diện" value={task.receiverRepresentative || '-'} />
        <TicketField label="Chức vụ bên nhận" value={task.receiverPosition || '-'} />
        <TicketField label="SĐT bên nhận" value={task.receiverPhone || '-'} />
        <TicketField label="Tình trạng thiết bị" value={deviceConditionLabel(task.deviceCondition, task.deviceConditionNote)} wide />
        <TicketField label="Bắt đầu bảo hành" value={task.warrantyStartDate || task.warrantyCard?.startDate ? formatDate((task.warrantyStartDate || task.warrantyCard?.startDate)!) : '-'} />
        <TicketField label="Kết thúc bảo hành" value={task.warrantyEndDate || task.warrantyCard?.endDate ? formatDate((task.warrantyEndDate || task.warrantyCard?.endDate)!) : '-'} />
        <TicketField label="Ghi chú bảo hành" value={task.warrantyNote || task.warrantyCard?.note || '-'} wide />
        <TicketField label="Ghi chú lắp đặt" value={task.note || '-'} wide />
      </div>
      {deviceItems.length ? <InstalledDeviceItemsTable items={deviceItems} /> : null}
    </div>
  );
}

function priorityLabel(value?: string | null) {
  if (value === 'URGENT') return 'Khẩn cấp';
  if (value === 'HIGH') return 'Cao';
  if (value === 'LOW') return 'Thấp';
  if (value === 'NORMAL') return 'Bình thường';
  return value || '-';
}

function maintenanceTypeLabel(value?: string | null) {
  if (value === 'PERIODIC') return 'Định kỳ';
  if (value === 'WARRANTY') return 'Bảo hành';
  if (value === 'CONTRACT') return 'Hợp đồng';
  if (value === 'INTERNAL') return 'Nội bộ';
  if (value === 'OTHER') return 'Khác';
  return value || '-';
}

function SimpleListBlock({ items, title }: { items: string[]; title: string }) {
  return (
    <div className="grid min-w-0 gap-3 [overflow-wrap:anywhere]">
      <h3 className="text-[15px] font-semibold">{title}</h3>
      <ul>
        {items.map((item, index) => (
          <li key={index}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

function InstalledDeviceItemsTable({ items }: { items: InstallationDeviceItem[] }) {
  return (
    <div className="min-w-0 overflow-x-auto rounded-lg border border-border">
      <DataTable className="min-w-[760px]">
        <thead>
          <tr>
            <th>Vai trò</th>
            <th>Tên hàng</th>
            <th>Model</th>
            <th>S/N</th>
            <th>NSX</th>
            <th>SL</th>
            <th>Bảo hành</th>
            <th>Phụ kiện</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item, index) => (
            <tr key={`${item.itemName}-${index}`}>
              <td>{item.isPrimary ? 'Máy chính' : 'Thiết bị'}</td>
              <td>{item.itemName || '-'}</td>
              <td>{item.model || '-'}</td>
              <td>{item.serialNumber || '-'}</td>
              <td>{item.manufactureDate ? formatDate(item.manufactureDate) : '-'}</td>
              <td>{item.quantity || 1}</td>
              <td>{item.warrantyPeriod || '-'}</td>
              <td>{typeof item.accessoriesText === 'string' ? item.accessoriesText : '-'}</td>
            </tr>
          ))}
        </tbody>
      </DataTable>
    </div>
  );
}
