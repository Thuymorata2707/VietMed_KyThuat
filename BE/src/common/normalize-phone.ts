export function normalizePhone(value?: string | null): string | null {
  const digits = value?.replace(/\D/g, '') ?? '';
  if (!digits) return null;
  if (digits.startsWith('84') && digits.length >= 11 && digits.length <= 12) {
    return `0${digits.slice(2)}`;
  }
  return digits;
}

export function normalizeCustomerName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .trim()
    .replace(/\s+/g, ' ')
    .toLocaleLowerCase('vi');
}
