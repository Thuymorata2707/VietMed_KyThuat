import {
  MachineInventoryStatus,
  MachineStatus,
} from '@prisma/client';
import {
  getMachineStatusAfterWork,
  validateMachineState,
} from './machine-state.rules';

describe('machine state rules', () => {
  it('rejects an in-stock machine linked to a customer', () => {
    expect(() =>
      validateMachineState(
        MachineStatus.ACTIVE,
        MachineInventoryStatus.IN_STOCK,
        'customer-1',
      ),
    ).toThrow('customerId must be empty when inventoryStatus is IN_STOCK');
  });

  it('allows an unassigned in-stock machine', () => {
    expect(() =>
      validateMachineState(
        MachineStatus.ACTIVE,
        MachineInventoryStatus.IN_STOCK,
        null,
      ),
    ).not.toThrow();
  });

  it('keeps a returned device in repair state after work is closed', () => {
    const status = getMachineStatusAfterWork(MachineInventoryStatus.RETURNED);

    expect(status).toBe(MachineStatus.REPAIRING);
    expect(() =>
      validateMachineState(
        status,
        MachineInventoryStatus.RETURNED,
        'customer-1',
      ),
    ).not.toThrow();
  });

  it('returns installed devices to active after work is closed', () => {
    expect(
      getMachineStatusAfterWork(MachineInventoryStatus.INSTALLED),
    ).toBe(MachineStatus.ACTIVE);
  });
});
