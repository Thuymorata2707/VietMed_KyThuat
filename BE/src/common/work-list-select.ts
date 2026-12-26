import { Prisma } from '@prisma/client';

type View = 'dispatch' | 'board';
const person = { select: { id: true, email: true, fullName: true } };
const industry = {
  select: { name: true, productIndustry: { select: { name: true } } },
};

function commonFields(view: View) {
  const board = view === 'board';
  const customer = {
    select: {
      id: true,
      name: true,
      province: true,
      hospitalName: board,
      address: board,
      fullAddress: board,
    },
  };
  return {
    id: true,
    code: true,
    status: true,
    reviewStatus: true,
    reviewNote: true,
    createdAt: board,
    updatedAt: board,
    completedAt: true,
    assignments: {
      select: { isLead: true, engineer: person },
      orderBy: [{ isLead: 'desc' as const }, { assignedAt: 'asc' as const }],
    },
    customer,
    machine: {
      select: {
        id: true,
        name: true,
        machineCode: true,
        serialNumber: true,
        modelName: true,
        productCategory: true,
        customer,
        warrantyEndDate: board,
        businessLine: board && industry,
      },
    },
  };
}

function serviceFields(view: View) {
  return {
    ...commonFields(view),
    title: true,
    scheduledDate: true,
    engineer: person,
    usingDepartment: view === 'board',
    address: view === 'board',
  };
}

export function repairListSelect(view: View) {
  return {
    ...serviceFields(view),
    reportedAt: true,
    priority: true,
    createdBy: view === 'dispatch' && person,
  } satisfies Prisma.RepairSelect;
}

export function maintenanceListSelect(view: View) {
  return {
    ...serviceFields(view),
    type: true,
  } satisfies Prisma.MaintenanceSelect;
}

export function installationListSelect(view: View) {
  const board = view === 'board';
  return {
    ...commonFields(view),
    installedAt: true,
    installedBy: person,
    installedDeviceItems: true,
    plannedModelName: true,
    plannedMachineModel: {
      select: {
        name: true,
        displayName: true,
        businessLine: board && industry,
      },
    },
    businessLine: board && industry,
    warrantyEndDate: board,
    warrantyCard: board && { select: { endDate: true } },
  } satisfies Prisma.MachineInstallationSelect;
}
