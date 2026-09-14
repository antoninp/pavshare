/** Demo backend: everything in this browser's localStorage. */

import { buildSeedData } from '../domain/seed';
import type {
  Attachment,
  BillPeriod,
  HouseholdData,
  Payment,
  Room,
  Settings,
  UserProfile,
} from '../domain/types';
import { newId, type AttachmentTag, type AuthState, type Backend } from './backend';
import { checkSize, decodeBase64, encodeBase64 } from './fileChunks';

const DATA_KEY = 'billsplit.demo.data.v1';
const USER_KEY = 'billsplit.demo.user.v1';
const FILE_PREFIX = 'billsplit.demo.file.';

function read(): HouseholdData {
  try {
    const raw = localStorage.getItem(DATA_KEY);
    if (raw) {
      const saved = JSON.parse(raw) as HouseholdData;
      return { ...saved, attachments: saved.attachments ?? [] };
    }
  } catch {
  }
  const seeded = buildSeedData();
  write(seeded);
  return seeded;
}

function write(data: HouseholdData): void {
  try {
    localStorage.setItem(DATA_KEY, JSON.stringify(data));
  } catch {
  }
}

export class DemoBackend implements Backend {
  readonly kind = 'demo' as const;
  readonly description = 'Saved in this browser only — nothing is shared yet.';

  private data: HouseholdData;
  private auth: AuthState = { status: 'loading', user: null };
  private dataListeners = new Set<(d: HouseholdData) => void>();
  private authListeners = new Set<(s: AuthState) => void>();

  constructor() {
    this.data = read();
    this.auth = { status: 'signedOut', user: null };
    try {
      const raw = localStorage.getItem(USER_KEY);
      if (raw) this.auth = { status: 'signedIn', user: JSON.parse(raw) as UserProfile };
    } catch {
    }
  }

  onAuth(listener: (state: AuthState) => void): () => void {
    this.authListeners.add(listener);
    listener(this.auth);
    return () => this.authListeners.delete(listener);
  }

  onData(listener: (data: HouseholdData) => void): () => void {
    this.dataListeners.add(listener);
    listener(this.data);
    return () => this.dataListeners.delete(listener);
  }

  async signIn(email: string): Promise<void> {
    const choice = email.trim();
    const seeded = this.data.users.find((u) => u.uid === `demo-${choice}`);
    const user: UserProfile = seeded
      ? seeded
      : choice === 'collector'
        ? { uid: 'demo-collector', email: 'collector@demo', displayName: 'Collector', role: 'collector' }
      : choice === 'admin' || choice === 'manager'
        ? {
            uid: `demo-${choice}`,
            email: `${choice}@demo`,
            displayName: choice === 'admin' ? 'House admin' : 'House manager',
            role: choice,
          }
        : {
            uid: `demo-${choice}`,
            email: `${choice}@demo`,
            displayName: this.data.rooms.find((r) => r.id === choice)?.name ?? choice,
            role: 'room',
            roomId: choice,
          };
    this.setUser(user);
  }

  async register(): Promise<void> {
    throw new Error('Demo mode has no accounts. Connect Firebase to invite housemates.');
  }

  async signOut(): Promise<void> {
    localStorage.removeItem(USER_KEY);
    this.auth = { status: 'signedOut', user: null };
    this.authListeners.forEach((l) => l(this.auth));
  }

  async sendPasswordReset(): Promise<void> {
    throw new Error('Demo mode has no passwords.');
  }

  async saveRoom(room: Room): Promise<void> {
    this.mutate((d) => ({ ...d, rooms: upsert(d.rooms, room, (r) => r.id) }));
  }

  async deleteRoom(roomId: string): Promise<void> {
    this.mutate((d) => ({ ...d, rooms: d.rooms.filter((r) => r.id !== roomId) }));
  }

  async savePeriod(period: BillPeriod): Promise<void> {
    this.mutate((d) => ({ ...d, periods: upsert(d.periods, period, (p) => p.id) }));
  }

  async deletePeriod(periodId: string): Promise<void> {
    for (const file of this.data.attachments.filter((a) => a.periodId === periodId)) {
      localStorage.removeItem(FILE_PREFIX + file.id);
    }
    this.mutate((d) => ({
      ...d,
      periods: d.periods.filter((p) => p.id !== periodId),
      payments: d.payments.filter((p) => p.periodId !== periodId),
      attachments: d.attachments.filter((a) => a.periodId !== periodId),
    }));
  }

  async savePayment(payment: Payment): Promise<void> {
    this.mutate((d) => ({ ...d, payments: upsert(d.payments, payment, (p) => p.id) }));
  }

  async deletePayment(paymentId: string): Promise<void> {
    this.mutate((d) => ({ ...d, payments: d.payments.filter((p) => p.id !== paymentId) }));
  }

  async saveSettings(settings: Settings): Promise<void> {
    this.mutate((d) => ({ ...d, settings }));
  }

  async saveUser(user: UserProfile): Promise<void> {
    this.mutate((d) => ({ ...d, users: upsert(d.users, user, (u) => u.uid) }));
  }

  async deleteUser(uid: string): Promise<void> {
    this.mutate((d) => ({ ...d, users: d.users.filter((u) => u.uid !== uid) }));
  }

  async addAttachment(periodId: string, file: File, tag: AttachmentTag = {}): Promise<Attachment> {
    checkSize(file.name, file.size);
    const base64 = encodeBase64(new Uint8Array(await file.arrayBuffer()));
    const attachment: Attachment = {
      id: newId('file'),
      periodId,
      name: file.name,
      contentType: file.type || 'application/octet-stream',
      sizeBytes: file.size,
      chunks: 1,
      uploadedBy: this.auth.user?.uid ?? 'demo',
      uploadedAt: new Date().toISOString(),
      paymentId: tag.paymentId,
      receipt: tag.receipt || undefined,
    };
    try {
      localStorage.setItem(FILE_PREFIX + attachment.id, base64);
    } catch {
      throw new Error(
        'This browser has no room left for that file. Demo mode keeps files on the device — connect Firebase to share them with the house.',
      );
    }
    this.mutate((d) => ({ ...d, attachments: [...d.attachments, attachment] }));
    return attachment;
  }

  async readAttachment(id: string): Promise<Blob> {
    const base64 = localStorage.getItem(FILE_PREFIX + id);
    if (base64 == null) throw new Error('That file is not saved in this browser.');
    const type =
      this.data.attachments.find((a) => a.id === id)?.contentType ?? 'application/octet-stream';
    return new Blob([decodeBase64(base64)], { type });
  }

  async deleteAttachment(id: string): Promise<void> {
    localStorage.removeItem(FILE_PREFIX + id);
    this.mutate((d) => ({ ...d, attachments: d.attachments.filter((a) => a.id !== id) }));
  }

  reset(): void {
    localStorage.removeItem(DATA_KEY);
    this.data = read();
    this.dataListeners.forEach((l) => l(this.data));
  }

  private setUser(user: UserProfile): void {
    try {
      localStorage.setItem(USER_KEY, JSON.stringify(user));
    } catch {
    }
    this.auth = { status: 'signedIn', user };
    this.authListeners.forEach((l) => l(this.auth));
  }

  private mutate(fn: (d: HouseholdData) => HouseholdData): void {
    this.data = fn(this.data);
    write(this.data);
    this.dataListeners.forEach((l) => l(this.data));
  }
}

function upsert<T>(list: T[], item: T, key: (t: T) => string): T[] {
  const index = list.findIndex((existing) => key(existing) === key(item));
  if (index === -1) return [...list, item];
  const copy = [...list];
  copy[index] = item;
  return copy;
}
