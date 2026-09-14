/** Who may do what, worked out in one place so every screen agrees. */

import type { BillPeriod, Role } from './types';

export interface Access {
  runBills: boolean;
  allBills: boolean;
  unlocked: boolean;
  managePeople: boolean;
  hasAdminMode: boolean;
}

export function accessFor(role: Role | undefined, adminMode: boolean): Access {
  switch (role) {
    case 'admin':
      return { runBills: true, allBills: true, unlocked: true, managePeople: true, hasAdminMode: false };
    case 'manager':
      return { runBills: true, allBills: true, unlocked: adminMode, managePeople: false, hasAdminMode: true };
    case 'collector':
      return { runBills: true, allBills: false, unlocked: adminMode, managePeople: false, hasAdminMode: true };
    default:
      return { runBills: false, allBills: false, unlocked: false, managePeople: false, hasAdminMode: false };
  }
}

export function runsBill(
  access: Access,
  period: Pick<BillPeriod, 'collectorUid'>,
  uid: string | undefined,
): boolean {
  if (access.allBills) return true;
  return access.runBills && !!uid && period.collectorUid === uid;
}

export function collectsBill(
  access: Access,
  period: Pick<BillPeriod, 'collectorUid'>,
  uid: string | undefined,
): boolean {
  if (period.collectorUid) return !!uid && period.collectorUid === uid;
  return access.allBills;
}

export function canEditPeriod(
  access: Access,
  period: Pick<BillPeriod, 'status' | 'collectorUid'>,
  uid?: string,
): boolean {
  return runsBill(access, period, uid) && (access.unlocked || period.status === 'draft');
}
