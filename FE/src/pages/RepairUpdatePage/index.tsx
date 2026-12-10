import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { ArrowLeft, Loader2, Save, Trash2 } from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ApiUser, apiFetch, apiFetchAllPages } from '../../api';
import { getRoleName } from '../../auth/roles';
import { CustomerSiteFields } from '../../components/CustomerSiteFields';
import { DateInput } from '../../components/DateInput';
import { EngineerPicker } from '../../components/EngineerPicker';
import { DeleteRequestReviewPanel } from '../../components/DeleteRequestReviewPanel';
import { DeleteTicketDialog } from '../../components/DeleteTicketDialog';
import { Notice } from '../../components/Notice';
import { PageFrame } from '../../components/PageFrame';
import { PageTitle } from '../../components/PageTitle';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { WorkAttachmentsPanel } from '../../components/WorkAttachmentsPanel';
import { WorkMachineModelFields, modelIdByName } from '../../components/WorkMachineModelFields';
import { UsedPartDraft, WorkAccessoryOption, WorkUsedPartsEditor } from '../../components/WorkUsedPartsEditor';
import { checklistForCategory } from '../../config/medicalDeviceChecklists';
import { useWorkAttachments } from '../../hooks/useWorkAttachments';
import {
  workEyebrowClass,
  workFieldClass,
  workLabelClass,
  workPanelClass,
  workSectionHeaderClass,
  workSectionTitleClass,
  workSidePanelClass,
  workStepBadgeClass,
  workTextareaClass,
} from '../../styles/workFormClasses';
import { deleteRequestReason, deleteWorkTicket, invalidateWorkTicketQueries, isDeletedResponse, isDeleteRequest, reviewDeleteWorkTicket } from '../../utils/workDeleteRequests';
import { buildUsedParts, fetchModelAccessories, normalizeUsedPartsPayload } from '../../utils/workParts';
import { attachmentOptionsByKind } from '../EngineerTasksPage/constants';
import type { RepairTask } from '../EngineerTasksPage/types';
import { statusLabel } from '../EngineerTasksPage/utils';
import { isTechnicalUser } from '../../utils/technicalUsers';

type EngineerOption = {
  id: string;
  fullName?: string | null;
  email: string;
  engineerProfile?: unknown;
  role?: { name?: string | null } | null;
  roleName?: string | null;
  status?: string | null;
};

type StockMachine = {
  id: string;
  machineCode?: string | null;
  serialNumber?: string | null;
  warrantyEndDate?: string | null;
  modelName?: string | null;
  name?: string | null;
  machineModel?: { id?: string | null } | null;
  customer?: { id?: string | null; name?: string | null } | null;
};

type RepairForm = {
  completedAt: string;
  scheduledDate: string;
  reportedAt: string;
  status: string;
  priority: string;
  engineerId: string;
  machineId: string;
  resultNote: string;
  customerFeedback: string;
  conditionAssessment: string;
  preliminaryCause: string;
  repairMethod: string;
  receivedAccessories: string;
  repairCostInWords: string;
  repairCostItems: string;
  usingDepartment: string;
  representative: string;
  representativePosition: string;
  address: string;
  contactPhone: string;
  deviceName: string;
  machineModelId: string;
  modelName: string;
  serialNumber: string;
  totalRepairCost: string;
  warrantyTerm: string;
};

type MachineModelOption = {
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

export function RepairUpdatePage({ user }: { user: ApiUser }) {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const returnTo = searchParams.get('returnTo') || '/service-tickets';
  const isAdmin = getRoleName(user) === 'admin';
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [detail, setDetail] = useState<RepairTask | null>(null);
  const [engineers, setEngineers] = useState<EngineerOption[]>([]);
  const [machineModels, setMachineModels] = useState<MachineModelOption[]>([]);
  const [installedMachines, setInstalledMachines] = useState<StockMachine[]>([]);
  const [accessories, setAccessories] = useState<WorkAccessoryOption[]>([]);
  const [usedParts, setUsedParts] = useState<UsedPartDraft[]>([]);
  const [loadingAccessories, setLoadingAccessories] = useState(false);
  const [form, setForm] = useState<RepairForm>(() => emptyForm());
  const attachmentsPanel = useWorkAttachments({
    entityId: id,
    entityType: 'Repair',
    initialType: 'ERROR_PHOTO',
    onError: setError,
    onSuccess: setSuccess,
    uploadSuccessMessage: (count) => `Đã tải ${count} ảnh/tài liệu lên phiếu sửa chữa.`,
  });
  const repairChecklist = checklistForCategory(form.modelName || form.deviceName || detail?.machine?.productCategory, 'repair');
  const detailMachineModelId = form.machineId === (detail?.machine?.id || '') ? detail?.machine?.machineModel?.id || '' : '';
  const selectedMachineModelId = form.machineModelId || modelIdByName(machineModels, form.modelName) || detailMachineModelId;
  const selectedAccessoryModel = machineModels.find((model) => model.id === selectedMachineModelId);
  const selectedAccessoryModelLabel = selectedAccessoryModel
    ? [selectedAccessoryModel.code, selectedAccessoryModel.displayName || selectedAccessoryModel.name].filter(Boolean).join(' - ')
    : form.modelName;
  const installedMachineOptions =
    detail?.machine?.id && !installedMachines.some((machine) => machine.id === detail.machine?.id)
      ? [detail.machine as StockMachine, ...installedMachines]
      : installedMachines;
  const selectedRepairMachine = installedMachineOptions.find((machine) => machine.id === form.machineId);
  const pendingDeleteRequest = isDeleteRequest(detail);

  useEffect(() => {
    void loadDetail();
  }, [id]);

  useEffect(() => {
    void loadAccessories(selectedMachineModelId);
  }, [selectedMachineModelId]);

  async function loadDetail() {
    if (!id) return;

    setLoading(true);
    setError('');

    try {
      const repair = await apiFetch<RepairTask>(`/repairs/${id}`);
      setDetail(repair);
      setForm(buildForm(repair));
      setUsedParts(buildUsedParts(repair.usedParts));
      await loadMachineModels();
      await loadInstalledMachines();
      if (isAdmin) {
        await loadEngineers();
      }
      await attachmentsPanel.loadAttachments();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tải được phiếu sửa chữa.');
    } finally {
      setLoading(false);
    }
  }

  function updateForm(patch: Partial<RepairForm>) {
    setForm((current) => ({ ...current, ...patch }));
  }

  function updateMachineForm(patch: Partial<RepairForm>) {
    const nextModelId = patch.machineModelId ?? form.machineModelId;
    if ((patch.machineId && patch.machineId !== form.machineId) || (nextModelId && nextModelId !== selectedMachineModelId)) {
      setUsedParts([]);
    }
    updateForm(patch);
  }

  async function loadEngineers() {
    try {
      const response = await apiFetchAllPages<EngineerOption>('/users?status=ACTIVE');
      setEngineers(response.filter(isTechnicalUser));
    } catch {
      setEngineers([]);
    }
  }

  async function loadMachineModels() {
    try {
      const result = await apiFetchAllPages<MachineModelOption>('/machine-models');
      setMachineModels(result);
    } catch {
      setMachineModels([]);
    }
  }

  async function loadInstalledMachines() {
    try {
      const result = await apiFetchAllPages<StockMachine>('/machines?inventoryStatus=INSTALLED');
      setInstalledMachines(result);
    } catch {
      setInstalledMachines([]);
    }
  }

  async function loadAccessories(machineModelId: string) {
    if (!machineModelId) {
      setAccessories([]);
      return;
    }

    setLoadingAccessories(true);
    try {
      setAccessories(await fetchModelAccessories(machineModelId));
    } catch {
      setAccessories([]);
    } finally {
      setLoadingAccessories(false);
    }
  }

  function syncAddressFromCustomer() {
    const c = detail?.customer || detail?.machine?.customer;
    if (!c) return;
    updateForm({
      usingDepartment: (c as { name?: string | null }).name || form.usingDepartment,
      representative: (detail?.customer ? detail.customer.contactPerson : '') || form.representative,
      address: (detail?.customer ? (detail.customer.fullAddress || detail.customer.address || '') : '') || form.address,
      contactPhone: (detail?.customer ? (detail.customer.contactPhone || detail.customer.phone || '') : '') || form.contactPhone,
    });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (form.status === 'COMPLETED' && !form.machineId && !form.serialNumber.trim()) {
      setError('Vui lòng nhập đầy đủ S/N máy trước khi hoàn thành phiếu sửa chữa.');
      return;
    }
    setSaving(true);
    setError('');
    setSuccess('');

    try {
      await apiFetch(`/repairs/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: form.status,
          reportedAt: form.reportedAt || undefined,
          scheduledDate: form.scheduledDate || null,
          completedAt: form.completedAt || undefined,
          ...(isAdmin
            ? {
                priority: form.priority,
                engineerId: form.engineerId || null,
              }
            : {}),
          machineId: form.machineId || undefined,
          resultNote: form.resultNote.trim() || undefined,
          customerFeedback: form.customerFeedback.trim() || undefined,
          conditionAssessment: form.conditionAssessment.trim() || undefined,
          preliminaryCause: form.preliminaryCause.trim() || undefined,
          repairMethod: form.repairMethod.trim() || undefined,
          receivedAccessories: form.receivedAccessories.trim() || undefined,
          repairCostInWords: form.repairCostInWords.trim() || undefined,
          repairCostItems: form.repairCostItems.trim() || undefined,
          usingDepartment: form.usingDepartment.trim() || undefined,
          representative: form.representative.trim() || undefined,
          representativePosition: form.representativePosition.trim() || undefined,
          address: form.address.trim() || undefined,
          contactPhone: form.contactPhone.trim() || undefined,
          deviceName: form.deviceName.trim() || undefined,
          modelName: form.modelName.trim() || undefined,
          serialNumber: form.serialNumber.trim() || undefined,
          totalRepairCost: form.totalRepairCost.trim() || undefined,
          warrantyTerm: form.warrantyTerm.trim() || undefined,
          usedParts: normalizeUsedPartsPayload(usedParts),
        }),
      });
      setSuccess('Đã cập nhật phiếu sửa chữa.');
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không cập nhật được phiếu sửa chữa.');
    } finally {
      setSaving(false);
    }
  }

  async function deleteTicket() {
    if (!isAdmin) return;

    setSaving(true);
    setError('');
    setSuccess('');

    try {
      const response = await deleteWorkTicket(`/repairs/${id}`, '');

      if (response.deleted) {
        setShowDeleteConfirm(false);
        await invalidateWorkTicketQueries(queryClient);
        navigate(returnTo);
        return;
      }

      if (response.deleteRequested) {
        setSuccess('Đã gửi yêu cầu xóa phiếu, chờ quản trị viên phê duyệt.');
        await loadDetail();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không xóa được phiếu sửa chữa.');
    } finally {
      setSaving(false);
    }
  }

  async function reviewDeleteRequest(approved: boolean) {
    const reviewNote = approved ? '' : window.prompt('Nhập lý do không duyệt xóa phiếu:')?.trim();
    if (!approved && !reviewNote) return;

    setSaving(true);
    setError('');
    setSuccess('');

    try {
      const response = await reviewDeleteWorkTicket<RepairTask>(`/repairs/${id}/review`, approved, reviewNote);

      if (isDeletedResponse(response)) {
        await invalidateWorkTicketQueries(queryClient);
        navigate(returnTo);
        return;
      }

      setSuccess(approved ? 'Đã phê duyệt yêu cầu xóa phiếu sửa chữa.' : 'Đã từ chối yêu cầu xóa phiếu sửa chữa.');
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không duyệt được yêu cầu xóa phiếu.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <PageFrame>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageTitle
          eyebrow="Sửa chữa"
          meta={detail?.code ? `${detail.code} · ${statusLabel(detail.status || '')}` : undefined}
          title="Cập nhật phiếu sửa chữa"
        />
        <Button variant="outline" onClick={() => navigate(returnTo)} type="button">
          <ArrowLeft size={17} />
          Quay lại
        </Button>
      </div>

      {error ? <Notice message={error} /> : null}
      {success ? <div className="success-notice">{success}</div> : null}

      {loading ? (
        <Card className="grid min-h-64 place-items-center gap-2 text-sm font-medium text-muted-foreground shadow-none">
          <Loader2 className="spin-icon" size={18} />
          Đang tải phiếu sửa chữa...
        </Card>
      ) : (
        <form className="grid min-w-0 gap-5 min-[1320px]:grid-cols-[minmax(0,1fr)_380px]" onSubmit={submit}>
          <section className="grid min-w-0 gap-5">
            <div className={panelClass}>
              <div className={sectionHeaderClass}>
                <span className={stepBadgeClass}>1</span>
                <div>
                  <span className={eyebrowClass}>Điều phối</span>
                  <h2 className={sectionTitleClass}>Thông tin xử lý</h2>
                </div>
              </div>

              <div className="grid min-w-0 gap-5">
                <div className="grid min-w-0 gap-4 md:grid-cols-2 xl:grid-cols-3">
                  <label className={labelClass}>
                    Trạng thái xử lý
                    <NativeSelect className={fieldClass} onChange={(event) => updateForm({ status: event.target.value })} required value={form.status}>
                      {statusOptionsForCurrent(form.status).map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </NativeSelect>
                  </label>
                  {isAdmin ? (
                    <label className={labelClass}>
                      Mức ưu tiên
                      <NativeSelect className={fieldClass} onChange={(event) => updateForm({ priority: event.target.value })} value={form.priority}>
                        <option value="LOW">Thấp</option>
                        <option value="NORMAL">Bình thường</option>
                        <option value="HIGH">Cao</option>
                        <option value="URGENT">Khẩn cấp</option>
                      </NativeSelect>
                    </label>
                  ) : null}
                  <DateInput className={labelClass} label="Ngày báo lỗi" onChange={(value) => updateForm({ reportedAt: value })} value={form.reportedAt} />
                </div>

                {isAdmin ? (
                  <EngineerPicker className="content-start" engineers={engineers} label="Kỹ sư xử lý" mode="single" onChange={(ids) => updateForm({ engineerId: ids[0] || '' })} value={form.engineerId ? [form.engineerId] : []} />
                ) : null}
              </div>
            </div>

            <div className={panelClass}>
              <div className={sectionHeaderClass}>
                <span className={stepBadgeClass}>2</span>
                <div>
                  <span className={eyebrowClass}>Kế hoạch</span>
                  <h2 className={sectionTitleClass}>Lịch sửa chữa</h2>
                </div>
              </div>
              <div className="grid min-w-0 gap-4 sm:grid-cols-2">
                <DateInput className={labelClass} label="Ngày dự kiến sửa chữa" onChange={(value) => updateForm({ scheduledDate: value })} value={form.scheduledDate} />
                <DateInput className={labelClass} label="Ngày kết thúc sửa chữa" onChange={(value) => updateForm({ completedAt: value })} value={form.completedAt} />
              </div>
            </div>

            <div className={panelClass}>
              <div className={sectionHeaderClass}>
                <span className={stepBadgeClass}>3</span>
                <div>
                  <span className={eyebrowClass}>Tiếp nhận</span>
                  <h2 className={sectionTitleClass}>Thiết bị sửa chữa</h2>
                </div>
              </div>
              <div className="grid min-w-0 gap-4 md:grid-cols-2">
                <WorkMachineModelFields
                  deviceName={form.deviceName}
                  fieldClassName={fieldClass}
                  installedMachines={installedMachineOptions}
                  labelClassName={labelClass}
                  lockedByMachine={Boolean(form.machineId)}
                  machineModelId={form.machineModelId}
                  machineModels={machineModels}
                  modelName={form.modelName}
                  onChange={updateMachineForm}
                  selectedMachineId={form.machineId}
                  serialNumber={form.serialNumber}
                  serialRequired={form.status === 'COMPLETED' && !form.machineId}
                />
                <div className="md:col-span-2 mt-1 border-t border-[#eee9e5] pt-4">
                  <span className="text-sm font-semibold text-[#292524]">Thông tin tiếp nhận</span>
                </div>
                <label className={labelClass}>
                  Thời hạn bảo hành
                  <Input className={fieldClass} onChange={(event) => updateForm({ warrantyTerm: event.target.value })} value={form.warrantyTerm} />
                </label>
                <label className={labelClass}>
                  Tình trạng lúc nhận
                  <Textarea className={`${textareaClass} !min-h-24`} onChange={(event) => updateForm({ conditionAssessment: event.target.value })} value={form.conditionAssessment} />
                </label>
                <label className={`${labelClass} md:col-span-2`}>
                  Phụ kiện nhận kèm
                  <Textarea className={`${textareaClass} !min-h-24`} onChange={(event) => updateForm({ receivedAccessories: event.target.value })} value={form.receivedAccessories} />
                </label>
              </div>
            </div>

            <div className={panelClass}>
              <div className={sectionHeaderClass}>
                <span className={stepBadgeClass}>3</span>
                <div>
                  <span className={eyebrowClass}>Xử lý</span>
                  <h2 className={sectionTitleClass}>Chẩn đoán & chi phí</h2>
                </div>
              </div>
              <div className="grid min-w-0 gap-4 md:grid-cols-2">
                <label className={`${labelClass} md:col-span-2`}>
                  Nguyên nhân
                  <Textarea className={textareaClass} onChange={(event) => updateForm({ preliminaryCause: event.target.value })} value={form.preliminaryCause} />
                </label>
                <label className={`${labelClass} md:col-span-2`}>
                  Phương án sửa chữa
                  <Textarea className={textareaClass} onChange={(event) => updateForm({ repairMethod: event.target.value })} value={form.repairMethod} />
                </label>
                <label className={`${labelClass} md:col-span-2`}>
                  Hư hỏng, biện pháp và chi phí
                  <Textarea className={textareaClass} onChange={(event) => updateForm({ repairCostItems: event.target.value })} value={form.repairCostItems} />
                </label>
                <label className={labelClass}>
                  Tổng chi phí
                  <Input className={fieldClass} onChange={(event) => updateForm({ totalRepairCost: event.target.value })} value={form.totalRepairCost} />
                </label>
                <label className={labelClass}>
                  Bằng chữ
                  <Input className={fieldClass} onChange={(event) => updateForm({ repairCostInWords: event.target.value })} value={form.repairCostInWords} />
                </label>
              </div>
            </div>

            <WorkUsedPartsEditor
              accessories={accessories}
              items={usedParts}
              loading={loadingAccessories}
              modelLabel={selectedAccessoryModelLabel}
              modelSelected={Boolean(selectedMachineModelId)}
              onChange={setUsedParts}
            />

            <div className={panelClass}>
              <div className={sectionHeaderClass}>
                <span className={stepBadgeClass}>4</span>
                <div>
                  <span className={eyebrowClass}>Khách hàng</span>
                  <h2 className={sectionTitleClass}>Thông tin tại điểm sửa chữa</h2>
                </div>
              </div>
              <CustomerSiteFields
                address={form.address}
                contactPhone={form.contactPhone}
                fieldClassName={fieldClass}
                labelClassName={labelClass}
                onChange={updateForm}
                onSync={syncAddressFromCustomer}
                representative={form.representative}
                usingDepartment={form.usingDepartment}
              />
              <label className={`${labelClass} mt-5`}>
                Chức vụ người đại diện
                <Input className={fieldClass} onChange={(event) => updateForm({ representativePosition: event.target.value })} value={form.representativePosition} />
              </label>
            </div>

            <div className={panelClass}>
              <div className={sectionHeaderClass}>
                <span className={stepBadgeClass}>5</span>
                <div>
                  <span className={eyebrowClass}>Kết quả</span>
                  <h2 className={sectionTitleClass}>Ghi nhận sau xử lý</h2>
                </div>
              </div>
              <div className="grid min-w-0 gap-5">
                <label className={labelClass}>
                  Kết quả xử lý
                  <Textarea className={textareaClass} onChange={(event) => updateForm({ resultNote: event.target.value })} value={form.resultNote} />
                </label>
                <label className={labelClass}>
                  Phản hồi khách hàng
                  <Textarea className={textareaClass} onChange={(event) => updateForm({ customerFeedback: event.target.value })} value={form.customerFeedback} />
                </label>
              </div>
            </div>

          </section>

          <aside className="grid min-w-0 gap-4 self-start min-[1320px]:sticky min-[1320px]:top-5">
            {isAdmin && pendingDeleteRequest ? (
              <DeleteRequestReviewPanel
                disabled={saving}
                onApprove={() => void reviewDeleteRequest(true)}
                onReject={() => void reviewDeleteRequest(false)}
                reason={deleteRequestReason(detail)}
              />
            ) : null}

            <div className={sidePanelClass}>
              <span className={eyebrowClass}>Tóm tắt máy</span>
              <div className="mt-3 grid gap-3 text-sm text-[#333333]">
                <SummaryRow label="Mã máy" value={selectedRepairMachine?.machineCode || '-'} />
                <SummaryRow label="S/N máy" value={form.serialNumber || '-'} />
                <SummaryRow label="Model" value={form.modelName || form.deviceName || '-'} />
                <SummaryRow label="Khách hàng" value={form.usingDepartment || detail?.machine?.customer?.name || '-'} />
              </div>
            </div>

            <StandardRepairChecklist
              items={repairChecklist}
              onApplyPartsTemplate={() => updateForm({
                repairMethod: appendTextBlock(form.repairMethod, 'Linh kiện/phụ kiện:\n- Đã thay:\n- Cần chờ:\n- Mã/Số lượng:'),
              })}
            />
            <WorkAttachmentsPanel
              {...attachmentsPanel}
              descriptionClassName={textareaClass}
              fieldClassName={fieldClass}
              labelClassName={labelClass}
              loading={attachmentsPanel.loadingAttachments}
              onDescriptionChange={attachmentsPanel.setAttachmentDescription}
              onDownload={attachmentsPanel.downloadAttachment}
              onDelete={attachmentsPanel.deleteAttachment}
              onFilesChange={attachmentsPanel.setAttachmentFiles}
              onTitleChange={attachmentsPanel.setAttachmentTitle}
              onTypeChange={attachmentsPanel.setAttachmentType}
              onUpload={attachmentsPanel.uploadAttachment}
              onView={attachmentsPanel.viewAttachment}
              options={attachmentOptionsByKind.repair}
              titlePlaceholder=""
              uploading={attachmentsPanel.uploadingAttachment}
            />

            <div className="rounded-2xl border border-[#e7e2dc] bg-white p-3">
              <div className="grid gap-2 sm:grid-cols-2 min-[1320px]:grid-cols-1">
                <Button variant="outline" onClick={() => navigate(returnTo)} type="button">
                  Hủy
                </Button>
                {isAdmin && detail?.status === 'PENDING' ? (
                  <Button variant="destructive" disabled={saving} onClick={() => setShowDeleteConfirm(true)} type="button">
                    <Trash2 size={17} />
                    Xóa phiếu
                  </Button>
                ) : isAdmin && detail ? (
                  <span className="inline-flex items-center rounded-md border border-[#e5e7eb] bg-white px-2 py-1 text-xs font-semibold text-[#667085]">Chỉ xóa phiếu chờ xử lý</span>
                ) : null}
                <Button disabled={saving} type="submit">
                  {saving ? <Loader2 className="spin-icon" size={17} /> : <Save size={17} />}
                  {saving ? 'Đang lưu' : 'Lưu phiếu'}
                </Button>
              </div>
            </div>
          </aside>
        </form>
      )}
      {showDeleteConfirm && detail ? (
        <DeleteTicketDialog
          details={[
            { label: 'Mã phiếu', value: detail.code },
            { label: 'Khách hàng', value: detail.customer?.name || detail.usingDepartment },
            { label: 'Thiết bị', value: detail.deviceName || detail.machine?.name || detail.modelName },
            { label: 'Serial', value: detail.serialNumber || detail.machine?.serialNumber },
            { label: 'Trạng thái', value: statusLabel(detail.status) },
          ]}
          loading={saving}
          onCancel={() => setShowDeleteConfirm(false)}
          onConfirm={() => void deleteTicket()}
          title="Xác nhận xóa phiếu sửa chữa"
          warning="Phiếu và dữ liệu liên kết sẽ bị xóa vĩnh viễn. Kỹ sư có thể tạo lại phiếu sau đó."
        />
      ) : null}
    </PageFrame>
  );
}

function emptyForm(): RepairForm {
  return {
    completedAt: '',
    scheduledDate: '',
    reportedAt: '',
    status: 'IN_PROGRESS',
    priority: 'NORMAL',
    engineerId: '',
    machineId: '',
    resultNote: '',
    customerFeedback: '',
    conditionAssessment: '',
    preliminaryCause: '',
    repairMethod: '',
    receivedAccessories: '',
    repairCostInWords: '',
    repairCostItems: '',
    usingDepartment: '',
    representative: '',
    representativePosition: '',
    address: '',
    contactPhone: '',
    deviceName: '',
    machineModelId: '',
    modelName: '',
    serialNumber: '',
    totalRepairCost: '',
    warrantyTerm: '',
  };
}

function buildForm(repair: RepairTask): RepairForm {
  const c = repair.customer || repair.machine?.customer;
  return {
    completedAt: dateInputValue(repair.completedAt),
    scheduledDate: dateInputValue(repair.scheduledDate),
    reportedAt: dateInputValue(repair.reportedAt),
    status: repair.status || 'IN_PROGRESS',
    priority: repair.priority || 'NORMAL',
    engineerId: repair.engineer?.id || '',
    machineId: repair.machine?.id || '',
    resultNote: repair.resultNote || '',
    customerFeedback: repair.customerFeedback || '',
    conditionAssessment: repair.conditionAssessment || '',
    preliminaryCause: repair.preliminaryCause || '',
    repairMethod: repair.repairMethod || '',
    receivedAccessories: repair.receivedAccessories || '',
    repairCostInWords: repair.repairCostInWords || '',
    repairCostItems: repair.repairCostItems || '',
    usingDepartment: repair.usingDepartment || c?.name || '',
    representative: repair.representative || (repair.customer ? (repair.customer.contactPerson || '') : ''),
    representativePosition: repair.representativePosition || '',
    address: repair.address || (repair.customer ? (repair.customer.fullAddress || repair.customer.address || '') : ''),
    contactPhone: repair.contactPhone || (repair.customer ? (repair.customer.contactPhone || repair.customer.phone || '') : ''),
    deviceName: repair.deviceName || repair.machine?.modelName || '',
    machineModelId: repair.machine?.machineModel?.id || '',
    modelName: repair.modelName || repair.machine?.modelName || '',
    serialNumber: repair.serialNumber || repair.machine?.serialNumber || '',
    totalRepairCost: repair.totalRepairCost || '',
    warrantyTerm: repair.warrantyTerm || '',
  };
}

function dateInputValue(value?: string | null) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function statusOptionsForCurrent(status: string) {
  const optionsByStatus: Record<string, Array<{ value: string; label: string }>> = {
    PENDING: [
      { value: 'PENDING', label: statusLabel('PENDING') },
      { value: 'ASSIGNED', label: statusLabel('ASSIGNED') },
      { value: 'IN_PROGRESS', label: statusLabel('IN_PROGRESS') },
      { value: 'COMPLETED', label: statusLabel('COMPLETED') },
      { value: 'CANCELLED', label: statusLabel('CANCELLED') },
    ],
    ASSIGNED: [
      { value: 'ASSIGNED', label: statusLabel('ASSIGNED') },
      { value: 'IN_PROGRESS', label: statusLabel('IN_PROGRESS') },
      { value: 'WAITING_PARTS', label: statusLabel('WAITING_PARTS') },
      { value: 'COMPLETED', label: statusLabel('COMPLETED') },
      { value: 'CANCELLED', label: statusLabel('CANCELLED') },
    ],
    IN_PROGRESS: [
      { value: 'IN_PROGRESS', label: statusLabel('IN_PROGRESS') },
      { value: 'WAITING_PARTS', label: statusLabel('WAITING_PARTS') },
      { value: 'COMPLETED', label: statusLabel('COMPLETED') },
      { value: 'CANCELLED', label: statusLabel('CANCELLED') },
    ],
    WAITING_PARTS: [
      { value: 'WAITING_PARTS', label: statusLabel('WAITING_PARTS') },
      { value: 'IN_PROGRESS', label: statusLabel('IN_PROGRESS') },
      { value: 'COMPLETED', label: statusLabel('COMPLETED') },
      { value: 'CANCELLED', label: statusLabel('CANCELLED') },
    ],
    COMPLETED: [{ value: 'COMPLETED', label: statusLabel('COMPLETED') }],
    CANCELLED: [{ value: 'CANCELLED', label: statusLabel('CANCELLED') }],
  };

  return optionsByStatus[status] || [{ value: status, label: statusLabel(status) }];
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid min-w-0 gap-1 border-b border-[#eee9e5] pb-2 last:border-b-0 last:pb-0">
      <span className="text-xs font-medium text-[#78716c]">{label}</span>
      <strong className="break-words text-sm font-semibold text-[#292524]">{value}</strong>
    </div>
  );
}

function StandardRepairChecklist({
  items,
  onApplyPartsTemplate,
}: {
  items: string[];
  onApplyPartsTemplate: () => void;
}) {
  return (
    <section className={panelClass}>
      <div className="mb-4 border-b border-[#eeeeee] pb-4">
        <h2 className="mt-1 text-lg font-medium text-[#1f1f1f]">Checklist sửa chữa</h2>
      </div>
      <ul className="divide-y divide-[#eee9e5]">
        {items.map((item) => (
          <li className="py-2.5 text-sm leading-5 text-[#44403c] first:pt-0 last:pb-0" key={item}>{item}</li>
        ))}
      </ul>
      <Button className="mt-4 w-full" onClick={onApplyPartsTemplate} type="button" variant="outline">
        Thêm mẫu linh kiện
      </Button>
    </section>
  );
}

function appendTextBlock(current: string, block: string) {
  return [current.trim(), block.trim()].filter(Boolean).join('\n\n');
}

const panelClass = workPanelClass;
const sidePanelClass = workSidePanelClass;
const sectionHeaderClass = workSectionHeaderClass;
const stepBadgeClass = workStepBadgeClass;
const eyebrowClass = workEyebrowClass;
const sectionTitleClass = workSectionTitleClass;
const labelClass = workLabelClass;
const fieldClass = workFieldClass;
const textareaClass = workTextareaClass;
