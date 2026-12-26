export function installationSerialError(value: string, quantity: number) {
  const serials = value.split(/[\n,;]+/).map((item) => item.trim()).filter(Boolean);
  if (serials.length !== quantity) {
    return `Cần nhập đủ ${quantity} S/N. Đã nhập ${serials.length}.`;
  }
  if (new Set(serials).size !== serials.length) return 'S/N bị trùng trong cùng dòng thiết bị.';
  return '';
}
