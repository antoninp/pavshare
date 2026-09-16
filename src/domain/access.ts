/** Who may do what, worked out in one place so every screen agrees. */

import type { BillPeriod, Role } from './types';

export interface Access {
  runBills: boolean;
  unlocked: boolean;
  managePeople: boolean;
  manageAdmins: boolean;
  hasAdminMode: boolean;
}

export function accessFor(role: Role | undefined, adminMode: boolean): Access {
  switch (role) {
    case 'admin':
      return { runBills: true, unlocked: true, managePeople: true, manageAdmins: true, hasAdminMode: false };
    case 'manager':
      return { runBills: true, unlocked: adminMode, managePeople: true, manageAdmins: false, hasAdminMode: true };
    default:
      return { runBills: false, unlocked: false, managePeople: false, manageAdmins: false, hasAdminMode: false };
  }
}

export function collectsBill(
  access: Access,
  period: Pick<BillPeriod, 'collectorUid'>,
  uid: string | undefined,
): boolean {
  if (period.collectorUid) return !!uid && period.collectorUid === uid;
  return access.runBills;
}

export function canEditPeriod(access: Access, period: Pick<BillPeriod, 'status'>): boolean {
  return access.runBills && (access.unlocked || period.status === 'draft');
}
