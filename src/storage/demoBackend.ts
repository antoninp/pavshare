/** Demo backend: everything in this browser's localStorage. */

import { withCollectorRoom } from '../domain/collector';
import { inviteExpiry, newInviteCode } from '../domain/invites';
import { buildSeedData } from '../domain/seed';
import { DEMO_B_MANAGER, buildDemoHousehold } from './demoHousehold';
import type {
  Attachment,
  BillPeriod,
  House,
  HouseholdData,
  Invite,
  Payment,
  Room,
  Settings,
  UserProfile,
} from '../domain/types';
import { newId, type AttachmentTag, type AuthState, type LocalBackend } from './backend';
import { checkSize, decodeBase64, encodeBase64 } from './fileChunks';
import { clearFiles as clearStoredFiles, getFile, putFiles } from './fileStore';
import type { Snapshot, SnapshotInfo } from './snapshot';

export type LocalKind = 'demo' | 'sandbox';

const KEYS: Record<LocalKind, { data: string; user: string; file: string }> = {
  demo: { data: 'billsplit.demo.data.v2', user: 'billsplit.demo.user.v2', file: 'billsplit.demo.file.' },
  sandbox: { data: 'billsplit.sandbox.data.v1', user: 'billsplit.sandbox.user.v1', file: 'billsplit.sandbox.file.' },
};

const SNAPSHOT_KEY = 'billsplit.sandbox.snapshot.v1';
const SNAPSHOT_META_KEY = 'billsplit.sandbox.meta.v1';

function emptyHousehold(): HouseholdData {
  return { ...buildSeedData(), rooms: [], periods: [], payments: [], users: [], attachments: [] };
}

function read(kind: LocalKind): HouseholdData {
  try {
    const raw = localStorage.getItem(KEYS[kind].data);
    if (raw) {
      const saved = JSON.parse(raw) as HouseholdData;
      return { ...saved, attachments: saved.attachments ?? [] };
    }
  } catch {
  }
  if (kind === 'sandbox') return emptyHousehold();
  const { data, files } = buildDemoHousehold();
  for (const [id, svg] of Object.entries(files)) {
    try {
      localStorage.setItem(KEYS.demo.file + id, encodeBase64(new TextEncoder().encode(svg)));
    } catch {
    }
  }
  write(kind, data);
  return data;
}

function write(kind: LocalKind, data: HouseholdData): void {
  try {
    localStorage.setItem(KEYS[kind].data, JSON.stringify(data));
  } catch {
  }
}

export class DemoBackend implements LocalBackend {
  readonly description = 'Saved in this browser only — nothing is shared yet.';
  readonly kind: LocalKind;
  private readonly keys: { data: string; user: string; file: string };

  private data: HouseholdData;
  private auth: AuthState = { status: 'loading', user: null };
  private dataListeners = new Set<(d: HouseholdData) => void>();
  private authListeners = new Set<(s: AuthState) => void>();
  private invites: Invite[] = [];
  private inviteListeners = new Set<(invites: Invite[]) => void>();

  constructor(local: LocalKind = 'demo') {
    this.kind = local;
    this.keys = KEYS[local];
    this.data = read(local);
    this.auth = { status: 'signedOut', user: null };
    try {
      const raw = localStorage.getItem(this.keys.user);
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
    const copied = this.kind === 'sandbox' ? this.data.users.find((u) => u.uid === choice) : undefined;
    const seeded = copied ?? this.data.users.find((u) => u.uid === `demo-${choice}`);
    const user: UserProfile = seeded
      ? seeded
      : choice === 'kai'
        ? { uid: DEMO_B_MANAGER, email: 'kai@demo', displayName: 'Kai', role: 'manager' }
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
    localStorage.removeItem(this.keys.user);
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
    const saved = withCollectorRoom(period, this.data.users);
    this.mutate((d) => ({ ...d, periods: upsert(d.periods, saved, (p) => p.id) }));
  }

  async deletePeriod(periodId: string): Promise<void> {
    for (const file of this.data.attachments.filter((a) => a.periodId === periodId)) {
      localStorage.removeItem(this.keys.file + file.id);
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

  async saveHouses(houses: House[]): Promise<void> {
    this.mutate((d) => ({ ...d, houses }));
  }

  async saveUser(user: UserProfile): Promise<void> {
    this.mutate((d) => ({ ...d, users: upsert(d.users, user, (u) => u.uid) }));
  }

  async deleteUser(uid: string): Promise<void> {
    this.mutate((d) => ({ ...d, users: d.users.filter((u) => u.uid !== uid) }));
  }

  onInvites(listener: (invites: Invite[]) => void): () => void {
    this.inviteListeners.add(listener);
    listener(this.invites);
    return () => this.inviteListeners.delete(listener);
  }

  async createInvite(roomId: string): Promise<Invite> {
    const invite: Invite = {
      code: newInviteCode(),
      roomId,
      createdBy: this.auth.user?.uid ?? '',
      expiresAt: inviteExpiry(new Date()),
    };
    this.setInvites([...this.invites, invite]);
    return invite;
  }

  async deleteInvite(code: string): Promise<void> {
    this.setInvites(this.invites.filter((invite) => invite.code !== code));
  }

  async joinWithInvite(): Promise<void> {
    throw new Error('Invite links only work in a shared copy of the app, not here.');
  }

  private setInvites(invites: Invite[]): void {
    this.invites = invites;
    this.inviteListeners.forEach((l) => l(invites));
  }

  async addAttachment(periodId: string, file: File, tag: AttachmentTag = {}): Promise<Attachment> {
    checkSize(file.name, file.size);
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
      if (this.kind === 'sandbox') await putFiles([[attachment.id, file]]);
      else localStorage.setItem(this.keys.file + attachment.id, encodeBase64(new Uint8Array(await file.arrayBuffer())));
    } catch {
      throw new Error(
        'This browser has no room left for that file. Demo mode keeps files on the device — connect Firebase to share them with the house.',
      );
    }
    this.mutate((d) => ({ ...d, attachments: [...d.attachments, attachment] }));
    return attachment;
  }

  async readAttachment(id: string): Promise<Blob> {
    const type =
      this.data.attachments.find((a) => a.id === id)?.contentType ?? 'application/octet-stream';
    if (this.kind === 'sandbox') {
      const kept = await getFile(id).catch(() => undefined);
      if (kept) return new Blob([kept], { type });
    }
    const base64 = localStorage.getItem(this.keys.file + id);
    if (base64 == null) {
      throw new Error(
        this.kind === 'sandbox'
          ? 'This file is not in the copy, only its name: an older copy, made before copies carried their files. Open it on the live app.'
          : 'That file is not saved in this browser.',
      );
    }
    return new Blob([decodeBase64(base64)], { type });
  }

  async deleteAttachment(id: string): Promise<void> {
    if (this.kind !== 'sandbox') localStorage.removeItem(this.keys.file + id);
    this.mutate((d) => ({ ...d, attachments: d.attachments.filter((a) => a.id !== id) }));
  }

  reset(): void {
    if (this.kind === 'sandbox') {
      const snapshot = localStorage.getItem(SNAPSHOT_KEY);
      this.data = snapshot ? (JSON.parse(snapshot) as HouseholdData) : emptyHousehold();
      write(this.kind, this.data);
    } else {
      this.clearFiles();
      localStorage.removeItem(this.keys.data);
      this.data = read(this.kind);
    }
    this.dataListeners.forEach((l) => l(this.data));
  }

  async loadSnapshot({ data, files }: Snapshot, fileName: string): Promise<void> {
    const copy: HouseholdData = { ...data, attachments: data.attachments ?? [] };
    this.clearFiles();
    try {
      await clearStoredFiles();
      await putFiles(Object.entries(files).map(([id, base64]) => [id, new Blob([decodeBase64(base64)])]));
    } catch {
      throw new Error('This browser would not keep the bills and screenshots in that copy.');
    }
    try {
      localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(copy));
      localStorage.setItem(
        SNAPSHOT_META_KEY,
        JSON.stringify({ fileName, loadedAt: new Date().toISOString() } satisfies SnapshotInfo),
      );
    } catch {
      throw new Error('This browser has no room to keep that copy.');
    }
    localStorage.removeItem(this.keys.user);
    this.auth = { status: 'signedOut', user: null };
    this.authListeners.forEach((l) => l(this.auth));
    this.reset();
  }

  private clearFiles(): void {
    for (let index = localStorage.length - 1; index >= 0; index--) {
      const key = localStorage.key(index);
      if (key?.startsWith(this.keys.file)) localStorage.removeItem(key);
    }
  }

  snapshotInfo(): SnapshotInfo | null {
    try {
      const raw = localStorage.getItem(SNAPSHOT_META_KEY);
      return raw ? (JSON.parse(raw) as SnapshotInfo) : null;
    } catch {
      return null;
    }
  }

  private setUser(user: UserProfile): void {
    try {
      localStorage.setItem(this.keys.user, JSON.stringify(user));
    } catch {
    }
    this.auth = { status: 'signedIn', user };
    this.authListeners.forEach((l) => l(this.auth));
  }

  private mutate(fn: (d: HouseholdData) => HouseholdData): void {
    this.data = fn(this.data);
    write(this.kind, this.data);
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
