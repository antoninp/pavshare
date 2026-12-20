/** Domain model for splitting utility bills. */

export interface House {
  id: string;
  name: string;
}

export interface Room {
  id: string;
  name: string;
  houseId: string;
  persons: number;
  active: boolean;
  from?: string;
  until?: string;
  note?: string;
}

export type SplitBasis =
  | 'perPerson'
  | 'perRoom'
  | 'custom';

export interface Charge {
  id: string;
  label: string;
  source: string;
  reference?: string;
  amountCents: number;
  coversFrom?: string;
  coversTo?: string;
  daysCovered?: number;
  quantity?: number;
  unit?: string;
  unitRateCents?: number;
  dueDate?: string;
  houseIds: string[];
  basis: SplitBasis;
  customWeights?: Record<string, number>;
  collect: boolean;
}

export interface Occupancy {
  persons: number;
  occupiedDays: number;
}

export type PeriodStatus = 'draft' | 'published' | 'closed';

export interface BillPeriod {
  id: string;
  label: string;
  startDate: string;
  endDate: string;
  daysInPeriod: number;
  dueDate?: string;
  issueDate?: string;
  status: PeriodStatus;
  charges: Charge[];
  occupancy: Record<string, Occupancy>;
  notes?: string;
  collectorUid?: string;
  collectorRoom?: { uid: string; roomId?: string };
  kindId?: string;
  settlement?: Settlement;
  publishedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Settlement {
  paidTo: string;
  amountCents: number;
  paidOn: string;
  method?: string;
  note?: string;
  recordedBy: string;
  recordedAt: string;
}

export type PaymentStatus = 'claimed' | 'confirmed' | 'rejected';

export interface Payment {
  id: string;
  periodId: string;
  roomId: string;
  amountCents: number;
  paidOn: string;
  method?: string;
  note?: string;
  status: PaymentStatus;
  recordedBy: string;
  recordedAt: string;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewNote?: string;
  transferId?: string;
  transferCents?: number;
}

export type Role = 'admin' | 'manager' | 'room';

export interface UserProfile {
  uid: string;
  email: string;
  displayName?: string;
  role: Role;
  roomId?: string;
  inviteId?: string;
  payTo?: string;
  seenAt?: string;
}

export interface Invite {
  code: string;
  roomId: string;
  createdBy: string;
  expiresAt: string;
}

export interface Attachment {
  id: string;
  periodId: string;
  name: string;
  contentType: string;
  sizeBytes: number;
  chunks: number;
  uploadedBy: string;
  uploadedAt: string;
  paymentId?: string;
  receipt?: boolean;
  source?: string;
}

export interface HouseholdData {
  houses: House[];
  rooms: Room[];
  periods: BillPeriod[];
  payments: Payment[];
  users: UserProfile[];
  attachments: Attachment[];
  settings: Settings;
}

export interface Settings {
  currencySymbol: string;
  currency?: string;
  nearEnoughCents?: number;
  locale: string;
  payTo: string;
  householdName: string;
  landlord?: string;
  billKinds?: BillKind[];
  billNames?: BillNames[];
}

/** What the household calls one kind of bill the app reads, where not the bill's own words. */
export interface BillNames {
  reader: string;
  bill?: string;
  lines?: LineName[];
}

export interface LineName {
  from: string;
  to: string;
}

export type BillColor = 'yellow' | 'blue' | 'green' | 'violet' | 'pink' | 'forest' | 'grey';

export type BillIcon = 'power' | 'water' | 'internet' | 'gas' | 'home' | 'rubbish' | 'other';

export interface BillKind {
  id: string;
  name: string;
  color: BillColor;
  icon: BillIcon;
}
