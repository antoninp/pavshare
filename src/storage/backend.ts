/** The seam between the app and wherever the data lives. */

import type {
  Attachment,
  BillPeriod,
  House,
  HouseholdData,
  Payment,
  Room,
  Settings,
  UserProfile,
} from '../domain/types';

export type BackendKind = 'demo' | 'firebase';

export interface AttachmentTag {
  paymentId?: string;
  receipt?: boolean;
}

export interface AuthState {
  status: 'loading' | 'signedOut' | 'signedIn';
  user: UserProfile | null;
  pendingApproval?: boolean;
}

export interface Backend {
  readonly kind: BackendKind;
  readonly description: string;

  onAuth(listener: (state: AuthState) => void): () => void;
  onData(listener: (data: HouseholdData) => void): () => void;

  signIn(email: string, password: string): Promise<void>;
  register(email: string, password: string, displayName: string): Promise<void>;
  signOut(): Promise<void>;
  sendPasswordReset(email: string): Promise<void>;

  saveRoom(room: Room): Promise<void>;
  deleteRoom(roomId: string): Promise<void>;
  savePeriod(period: BillPeriod): Promise<void>;
  deletePeriod(periodId: string): Promise<void>;
  savePayment(payment: Payment): Promise<void>;
  deletePayment(paymentId: string): Promise<void>;
  saveSettings(settings: Settings): Promise<void>;
  saveHouses(houses: House[]): Promise<void>;
  saveUser(user: UserProfile): Promise<void>;
  deleteUser(uid: string): Promise<void>;

  addAttachment(periodId: string, file: File, tag?: AttachmentTag): Promise<Attachment>;
  readAttachment(id: string): Promise<Blob>;
  deleteAttachment(id: string): Promise<void>;
}

export function newId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}
