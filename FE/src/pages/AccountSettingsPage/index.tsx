import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Camera, ImageOff, Loader2, Save, ShieldCheck, UserRound } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { ApiUser, apiFetch } from '../../api';
import { getRoleName, roleLabel } from '../../auth/roles';
import { Notice } from '../../components/Notice';
import { DateInput } from '../../components/DateInput';
import { PageFrame } from '../../components/PageFrame';
import { initials } from '../../utils/format';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';

type AccountSettingsPageProps = {
  user: ApiUser;
  onUserUpdated: (user: ApiUser) => void;
};

type AccountFormState = {
  email: string;
  username: string;
  password: string;
  fullName: string;
  phone: string;
  employeeCode: string;
  dateOfBirth: string;
  position: string;
  department: string;
  workStartDate: string;
  expertiseGroups: Array<'IMAGING' | 'LAB_TESTING'>;
  specialties: string;
  certificateNo: string;
  photoUrl: string;
  profileNote: string;
};

export function AccountSettingsPage({ user, onUserUpdated }: AccountSettingsPageProps) {
  const [form, setForm] = useState<AccountFormState>(() => toFormState(user));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [photoFailed, setPhotoFailed] = useState(false);
  const role = getRoleName(user);
  const canEditEngineerProfile = role === 'engineer' || role === 'admin' || Boolean(user.engineerProfile);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setSuccess('');

    try {
      const updatedUser = await apiFetch<ApiUser>('/auth/me', {
        method: 'PATCH',
        body: JSON.stringify(buildPayload(form, canEditEngineerProfile)),
      });

      onUserUpdated(updatedUser);
      setForm(toFormState(updatedUser));
      setSuccess('Đã cập nhật thông tin tài khoản.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được thông tin tài khoản');
    } finally {
      setSaving(false);
    }
  }

  function updateField<Key extends keyof AccountFormState>(key: Key, value: AccountFormState[Key]) {
    setForm((current) => ({ ...current, [key]: value }));
    if (key === 'photoUrl') {
      setPhotoFailed(false);
    }
  }

  return (
    <PageFrame>
      <Card className="flex items-center justify-between gap-5 p-5 sm:p-6 max-[760px]:grid">
        <div className="flex min-w-0 items-center gap-4 max-[760px]:items-start">
          <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-muted text-2xl font-semibold text-foreground">
            {form.photoUrl && !photoFailed ? (
              <img alt="" className="h-full w-full object-cover" onError={() => setPhotoFailed(true)} src={form.photoUrl} />
            ) : form.photoUrl && photoFailed ? (
              <ImageOff size={30} />
            ) : (
              initials(form.fullName || form.email)
            )}
          </div>
          <div>
            <span className="mb-1 inline-flex text-xs font-semibold text-primary">Hồ sơ tài khoản</span>
            <h1 className="text-2xl font-semibold leading-tight tracking-tight text-foreground">{form.fullName || user.email}</h1>
          </div>
        </div>

        <div className="grid min-w-60 gap-1 self-center rounded-md border border-border bg-muted/30 p-4 text-sm max-[760px]:min-w-0">
          <span className="font-medium text-muted-foreground">{roleLabel(role)}</span>
          <strong className="font-semibold text-foreground">{user.region?.name || 'Chưa gán khu vực'}</strong>
          <span className="text-muted-foreground">{user.email}</span>
        </div>
      </Card>

      {error ? <Notice message={error} /> : null}
      {success ? <div className="success-notice">{success}</div> : null}

      <form className="grid grid-cols-[minmax(260px,300px)_minmax(0,1fr)] items-start gap-x-5 gap-y-4 max-[1120px]:grid-cols-1" onSubmit={handleSubmit}>
        <Card className="sticky top-[88px] grid gap-4 p-5 shadow-none max-[1120px]:static">
          <div className="grid grid-cols-[38px_minmax(0,1fr)] items-start gap-3">
            <span className="flex h-[38px] w-[38px] items-center justify-center rounded-md bg-[#f4f4f5] text-[#18181b]">
              <ShieldCheck size={18} />
            </span>
            <div>
              <strong className="block text-base font-semibold text-[#1f1f1f]">Quyền truy cập</strong>
            </div>
          </div>

          <dl className="m-0 grid border-t border-[#eeeeee] pt-2">
            <div className="flex justify-between gap-3 border-b border-[#eeeeee] py-[11px]">
              <dt className="text-sm font-semibold text-[#666666]">Vai trò</dt>
              <dd className="m-0 text-right text-sm font-medium text-[#1f1f1f]">{roleLabel(role)}</dd>
            </div>
            <div className="flex justify-between gap-3 border-b border-[#eeeeee] py-[11px]">
              <dt className="text-sm font-semibold text-[#666666]">Khu vực</dt>
              <dd className="m-0 text-right text-sm font-medium text-[#1f1f1f]">{user.region?.name || 'Chưa gán'}</dd>
            </div>
            <div className="flex justify-between gap-3 border-b border-[#eeeeee] py-[11px]">
              <dt className="text-sm font-semibold text-[#666666]">Trạng thái</dt>
              <dd className="m-0 text-right text-sm font-medium text-[#1f1f1f]">{user.status === 'ACTIVE' ? 'Đang hoạt động' : 'Tạm khóa'}</dd>
            </div>
          </dl>

          <label className="grid gap-2 text-sm font-medium text-[#333333] [&_svg]:text-[#18181b]">
            <Camera size={17} />
            URL ảnh đại diện
            <Input
              className="min-h-[42px] w-full rounded-lg border border-[#d6d6d6] bg-white px-3 text-[#1f1f1f] outline-none focus:border-[#18181b] focus:shadow-[0_0_0_3px_rgba(24,24,27,0.12)]"
              onChange={(event) => updateField('photoUrl', event.target.value)}
              placeholder="https://..."
              type="url"
              value={form.photoUrl}
            />
          </label>
        </Card>

        <Card className="col-start-2 grid gap-5 p-5 shadow-none max-[1120px]:col-auto">
          <div className="grid gap-3">
            <div className="grid grid-cols-[38px_minmax(0,1fr)] items-start gap-3 border-b border-[#eeeeee] pb-3">
              <UserRound className="h-[38px] w-[38px] rounded-md border border-[#eeeeee] bg-[#fafafa] p-[9px] text-[#18181b]" size={18} />
              <div>
                <h2 className="text-lg font-semibold text-[#1f1f1f]">Thông tin cá nhân</h2>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-x-4 gap-y-4 max-[760px]:grid-cols-1 [&_input]:h-10 [&_input]:w-full [&_input]:rounded-md [&_input]:border [&_input]:border-input [&_input]:bg-background [&_input]:px-3 [&_input]:text-sm [&_input]:text-foreground [&_input]:outline-none [&_input:focus-visible]:ring-2 [&_input:focus-visible]:ring-ring/30 [&_label]:grid [&_label]:min-w-0 [&_label]:gap-2 [&_label]:text-sm [&_label]:font-medium [&_label]:text-foreground">
              <label>
                Họ và tên
                <Input
                  onChange={(event) => updateField('fullName', event.target.value)}
                  required
                  value={form.fullName}
                />
              </label>

              <label>
                Tên đăng nhập
                <Input
                  onChange={(event) => updateField('username', event.target.value)}
                  placeholder="nguyenvana"
                  value={form.username}
                />
              </label>

              <label>
                Email đăng nhập
                <Input
                  onChange={(event) => updateField('email', event.target.value)}
                  required
                  type="email"
                  value={form.email}
                />
              </label>

              <label>
                Số điện thoại
                <Input onChange={(event) => updateField('phone', event.target.value)} value={form.phone} />
              </label>

              <label>
                Đổi mật khẩu
                <Input
                  autoComplete="new-password"
                  minLength={15}
                  onChange={(event) => updateField('password', event.target.value)}
                  placeholder="Bỏ trống nếu không đổi"
                  type="password"
                  value={form.password}
                />
              </label>
            </div>
          </div>

          {canEditEngineerProfile ? (
            <div className="grid gap-4 border-t border-[#e9eef5] pt-4">
              <div className="grid grid-cols-[38px_minmax(0,1fr)] items-start gap-3 border-b border-[#eeeeee] pb-3">
                <UserRound className="h-[38px] w-[38px] rounded-md border border-[#eeeeee] bg-[#fafafa] p-[9px] text-[#18181b]" size={18} />
                <div>
                <h2 className="text-lg font-semibold text-[#1f1f1f]">Hồ sơ kỹ sư</h2>
                </div>
              </div>

            <div className="grid grid-cols-2 items-start gap-x-4 gap-y-4 max-[760px]:grid-cols-1 [&_input]:h-10 [&_input]:w-full [&_input]:rounded-md [&_input]:border [&_input]:border-input [&_input]:bg-background [&_input]:px-3 [&_input]:text-sm [&_input]:text-foreground [&_input]:outline-none [&_input:focus-visible]:ring-2 [&_input:focus-visible]:ring-ring/30 [&_select]:h-10 [&_select]:w-full [&_select]:rounded-md [&_select]:border [&_select]:border-input [&_select]:bg-background [&_select]:px-3 [&_select]:text-sm [&_select]:text-foreground [&_select]:outline-none [&_select:focus-visible]:ring-2 [&_select:focus-visible]:ring-ring/30 [&_textarea]:min-h-28 [&_textarea]:w-full [&_textarea]:resize-y [&_textarea]:rounded-md [&_textarea]:border [&_textarea]:border-input [&_textarea]:bg-background [&_textarea]:px-3 [&_textarea]:py-2.5 [&_textarea]:text-sm [&_textarea]:text-foreground [&_textarea]:outline-none [&_textarea:focus-visible]:ring-2 [&_textarea:focus-visible]:ring-ring/30 [&_label]:grid [&_label]:min-w-0 [&_label]:gap-2 [&_label]:text-sm [&_label]:font-medium [&_label]:text-foreground [&_fieldset]:min-w-0 [&_fieldset]:rounded-md [&_fieldset]:border-border [&_fieldset]:px-4 [&_fieldset]:py-3">
                <label>
                  Mã nhân sự
                  <Input onChange={(event) => updateField('employeeCode', event.target.value)} value={form.employeeCode} />
                </label>

                <label>
                  Chức danh
                  <Input onChange={(event) => updateField('position', event.target.value)} value={form.position} />
                </label>

                <label>
                  Phòng ban
                  <Input onChange={(event) => updateField('department', event.target.value)} value={form.department} />
                </label>

                <label>
                  Số chứng chỉ
                  <Input onChange={(event) => updateField('certificateNo', event.target.value)} value={form.certificateNo} />
                </label>

                <fieldset className="col-span-full grid grid-cols-2 gap-x-4 gap-y-2 bg-[#fafafa] max-[760px]:grid-cols-1">
                  <legend className="px-1">Nhóm chuyên môn</legend>
                  {[
                    { label: 'Chẩn đoán hình ảnh', value: 'IMAGING' as const },
                    { label: 'Xét nghiệm', value: 'LAB_TESTING' as const },
                  ].map((option) => (
                    <label className="!flex min-h-8 grid-cols-[18px_1fr] !items-center !gap-2" key={option.value}>
                      <Input
                        className="!h-4 !min-h-4 !w-4 !p-0 accent-[#8d1825]"
                        checked={form.expertiseGroups.includes(option.value)}
                        onChange={(event) => updateField(
                          'expertiseGroups',
                          event.target.checked
                            ? [...new Set([...form.expertiseGroups, option.value])]
                            : form.expertiseGroups.filter((group) => group !== option.value),
                        )}
                        type="checkbox"
                      />
                      {option.label}
                    </label>
                  ))}
                </fieldset>

                <DateInput className="[&>button]:h-11 [&>button]:rounded-xl [&>button]:border-[#d6d6d6] [&>button]:px-3.5 [&>button]:shadow-none" label="Ngày sinh" onChange={(value) => updateField('dateOfBirth', value)} value={form.dateOfBirth} />

                <DateInput className="[&>button]:h-11 [&>button]:rounded-xl [&>button]:border-[#d6d6d6] [&>button]:px-3.5 [&>button]:shadow-none" label="Ngày bắt đầu làm" onChange={(value) => updateField('workStartDate', value)} value={form.workStartDate} />

                <label className="col-span-full">
                  Chuyên môn
                  <Textarea
                    onChange={(event) => updateField('specialties', event.target.value)}
                    placeholder="Chuyên môn"
                    value={form.specialties}
                  />
                </label>

                <label className="col-span-full">
                  Ghi chú hồ sơ
                  <Textarea onChange={(event) => updateField('profileNote', event.target.value)} value={form.profileNote} />
                </label>
              </div>
            </div>
          ) : null}
        </Card>

        <Card className="col-span-full flex items-center justify-between gap-4 px-5 py-4 shadow-none max-[760px]:grid max-[760px]:items-stretch">
          <span className="text-sm text-muted-foreground">Thông tin sẽ được lưu vào tài khoản hiện tại.</span>
          <Button disabled={saving} type="submit">
            {saving ? <Loader2 className="spin-icon" size={18} /> : <Save size={18} />}
            {saving ? 'Đang lưu' : 'Lưu thay đổi'}
          </Button>
        </Card>
      </form>
    </PageFrame>
  );
}

function toFormState(user: ApiUser): AccountFormState {
  const profile = user.engineerProfile;

  return {
    email: user.email,
    username: user.username || '',
    password: '',
    fullName: user.fullName || '',
    phone: user.phone || '',
    employeeCode: profile?.employeeCode || '',
    dateOfBirth: toDateInput(profile?.dateOfBirth),
    position: profile?.position || '',
    department: profile?.department || '',
    workStartDate: toDateInput(profile?.workStartDate),
    expertiseGroups: profile?.expertiseGroups?.length
      ? profile.expertiseGroups
      : profile?.expertiseGroup ? [profile.expertiseGroup] : [],
    specialties: profile?.specialties?.join('\n') || '',
    certificateNo: profile?.certificateNo || '',
    photoUrl: profile?.photoUrl || '',
    profileNote: profile?.note || '',
  };
}

function buildPayload(form: AccountFormState, includeEngineerProfile: boolean) {
  return {
    email: form.email.trim(),
    username: form.username.trim() || null,
    fullName: form.fullName.trim(),
    phone: form.phone.trim() || null,
    password: form.password.trim() || undefined,
    engineerProfile: includeEngineerProfile
      ? {
          employeeCode: form.employeeCode.trim() || null,
          dateOfBirth: form.dateOfBirth || null,
          position: form.position.trim() || null,
          department: form.department.trim() || null,
          workStartDate: form.workStartDate || null,
          expertiseGroups: form.expertiseGroups,
          specialties: form.specialties
            .split('\n')
            .map((item) => item.trim())
            .filter(Boolean),
          certificateNo: form.certificateNo.trim() || null,
          photoUrl: form.photoUrl.trim() || null,
          note: form.profileNote.trim() || null,
        }
      : undefined,
  };
}

function toDateInput(value?: string | null) {
  if (!value) return '';
  return value.slice(0, 10);
}
