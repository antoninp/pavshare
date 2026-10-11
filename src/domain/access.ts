/** Who may do what, worked out in one place so every screen agrees. */

import type { BillPeriod, Role } from './types';

export interface Access {
  member: boolean;
  runBills: boolean;
  unlocked: boolean;
  managePeople: boolean;
  manageAdmins: boolean;
  hasAdminMode: boolean;
  collectsAny: boolean;
}

export function accessFor(
  role: Role | undefined,
  adminMode: boolean,
  roomId?: string | null,
): Access {
  switch (role) {
    case 'admin':
      return { member: true, runBills: true, unlocked: true, managePeople: true, manageAdmins: true, hasAdminMode: false, collectsAny: true };
    case 'manager':
      return { member: true, runBills: true, unlocked: adminMode, managePeople: true, manageAdmins: false, hasAdminMode: true, collectsAny: false };
    default:
      return { member: !!roomId, runBills: false, unlocked: false, managePeople: false, manageAdmins: false, hasAdminMode: false, collectsAny: false };
  }
}

export function collectsBill(
  access: Access,
  period: Pick<BillPeriod, 'collectorUid'>,
  uid: string | undefined,
): boolean {
  if (access.collectsAny) return true;
  if (period.collectorUid) return !!uid && period.collectorUid === uid;
  return access.runBills;
}

export function canEditPeriod(access: Access, period: Pick<BillPeriod, 'status'>): boolean {
  return access.runBills && (access.unlocked || period.status === 'draft');
}
