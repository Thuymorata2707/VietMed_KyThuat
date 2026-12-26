import { expect, it } from 'vitest';
import { installationSerialError } from './serials';

it('checks each installation row against the serial count accepted by the API', () => {
  expect(installationSerialError('A; B, C\nD', 4)).toBe('');
  expect(installationSerialError('A, ,', 2)).toContain('Đã nhập 1');
  expect(installationSerialError(' ', 1)).toContain('Đã nhập 0');
  expect(installationSerialError('A, A ', 2)).toContain('trùng');
  expect(installationSerialError('A, B', 1)).toContain('Đã nhập 2');
});
