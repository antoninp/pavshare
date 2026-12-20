/** Firebase backend — the real, shared one. */

import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  onSnapshot,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';

import { withCollectorRoom } from '../domain/collector';
import { inviteExpiry, newInviteCode } from '../domain/invites';
import { DEFAULT_SETTINGS, buildSeedData } from '../domain/seed';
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
import { newId, type AttachmentTag, type AuthState, type Backend } from './backend';
import { checkSize, decodeBase64, encodeBase64, splitChunks } from './fileChunks';
import { firebaseConfig } from './firebaseConfig';

const SETTINGS_DOC = 'meta/settings';
const HOUSES_DOC = 'meta/houses';

export class FirebaseBackend implements Backend {
  readonly kind = 'firebase' as const;
  readonly description = 'Shared with the household, saved in Firebase.';

  private app: FirebaseApp;
  private auth: Auth;
  private db: Firestore;

  private authState: AuthState = { status: 'loading', user: null };
  private data: HouseholdData = {
    ...buildSeedData(),
    periods: [],
    payments: [],
    users: [],
    attachments: [],
  };
  private hasData = false;

  private authListeners = new Set<(s: AuthState) => void>();
  private dataListeners = new Set<(d: HouseholdData) => void>();
  private unsubscribeData: Array<() => void> = [];
  private unsubscribeProfile: (() => void) | null = null;
  private invites: Invite[] = [];
  private inviteListeners = new Set<(invites: Invite[]) => void>();
  private unsubscribeInvites: (() => void) | null = null;

  constructor() {
    this.app = initializeApp(firebaseConfig);
    this.auth = getAuth(this.app);
    this.db = getFirestore(this.app);

    onAuthStateChanged(this.auth, (user) => {
      void this.handleAuthChange(user);
    });
  }

  onAuth(listener: (state: AuthState) => void): () => void {
    this.authListeners.add(listener);
    listener(this.authState);
    return () => this.authListeners.delete(listener);
  }

  onData(listener: (data: HouseholdData) => void): () => void {
    this.dataListeners.add(listener);
    if (this.hasData) listener(this.data);
    return () => this.dataListeners.delete(listener);
  }

  async signIn(email: string, password: string): Promise<void> {
    await signInWithEmailAndPassword(this.auth, email.trim(), password);
  }

  async register(email: string, password: string, displayName: string): Promise<void> {
    const credential = await createUserWithEmailAndPassword(this.auth, email.trim(), password);
    if (displayName) await updateProfile(credential.user, { displayName });
    const base = {
      uid: credential.user.uid,
      email: credential.user.email ?? email.trim(),
      displayName: displayName || undefined,
    };
    const profileRef = doc(this.db, 'users', base.uid);
    let isFirst = true;
    try {
      await setDoc(profileRef, stripUndefined<UserProfile>({ ...base, role: 'admin' }));
    } catch (error) {
      if ((error as { code?: string }).code !== 'permission-denied') throw error;
      isFirst = false;
      await setDoc(profileRef, stripUndefined<UserProfile>({ ...base, role: 'room' }));
    }
    if (isFirst) await this.seedEmptyHousehold();
  }

  async signOut(): Promise<void> {
    await signOut(this.auth);
  }

  async sendPasswordReset(email: string): Promise<void> {
    await sendPasswordResetEmail(this.auth, email.trim());
  }

  async saveRoom(room: Room): Promise<void> {
    await setDoc(doc(this.db, 'rooms', room.id), stripUndefined(room));
  }

  async deleteRoom(roomId: string): Promise<void> {
    await deleteDoc(doc(this.db, 'rooms', roomId));
  }

  async savePeriod(period: BillPeriod): Promise<void> {
    await setDoc(doc(this.db, 'periods', period.id), stripUndefined(withCollectorRoom(period, this.data.users)));
  }

  async deletePeriod(periodId: string): Promise<void> {
    for (const file of this.data.attachments.filter((a) => a.periodId === periodId)) {
      await this.deleteAttachment(file.id);
    }

    const batch = writeBatch(this.db);
    batch.delete(doc(this.db, 'periods', periodId));
    for (const payment of this.data.payments.filter((p) => p.periodId === periodId)) {
      batch.delete(doc(this.db, 'payments', payment.id));
    }
    await batch.commit();
  }

  async savePayment(payment: Payment): Promise<void> {
    await setDoc(doc(this.db, 'payments', payment.id), stripUndefined(payment));
  }

  async deletePayment(paymentId: string): Promise<void> {
    await deleteDoc(doc(this.db, 'payments', paymentId));
  }

  async saveSettings(settings: Settings): Promise<void> {
    await setDoc(doc(this.db, SETTINGS_DOC), stripUndefined(settings));
  }

  async saveHouses(houses: House[]): Promise<void> {
    await setDoc(doc(this.db, HOUSES_DOC), { houses });
  }

  async saveUser(user: UserProfile): Promise<void> {
    await setDoc(doc(this.db, 'users', user.uid), stripUndefined(user));
  }

  async deleteUser(uid: string): Promise<void> {
    await deleteDoc(doc(this.db, 'users', uid));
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
      createdBy: this.auth.currentUser?.uid ?? '',
      expiresAt: inviteExpiry(new Date()),
    };
    await setDoc(doc(this.db, 'invites', invite.code), {
      ...invite,
      expiresAt: Timestamp.fromDate(new Date(invite.expiresAt)),
    });
    return invite;
  }

  async deleteInvite(code: string): Promise<void> {
    await deleteDoc(doc(this.db, 'invites', code));
  }

  async joinWithInvite(code: string): Promise<void> {
    const uid = this.auth.currentUser?.uid;
    if (!uid) throw new Error('Sign in first.');
    const snap = await getDoc(doc(this.db, 'invites', code)).catch(() => null);
    const roomId = snap?.exists() ? (snap.data() as { roomId?: string }).roomId : undefined;
    const expiresAt = snap?.exists() ? (snap.data() as { expiresAt?: Timestamp }).expiresAt : undefined;
    if (!roomId || !expiresAt || expiresAt.toMillis() <= Date.now()) {
      throw new Error('This invite link has expired or was stopped. Ask for a new one.');
    }
    await updateDoc(doc(this.db, 'users', uid), { roomId, inviteId: code });
  }

  async addAttachment(periodId: string, file: File, tag: AttachmentTag = {}): Promise<Attachment> {
    checkSize(file.name, file.size);
    const parts = splitChunks(encodeBase64(new Uint8Array(await file.arrayBuffer())));
    const id = newId('file');

    for (const [index, data] of parts.entries()) {
      await setDoc(doc(this.db, 'attachments', id, 'chunks', String(index)), { data });
    }

    const attachment: Attachment = {
      id,
      periodId,
      name: file.name,
      contentType: file.type || 'application/octet-stream',
      sizeBytes: file.size,
      chunks: parts.length,
      uploadedBy: this.auth.currentUser?.uid ?? 'unknown',
      uploadedAt: new Date().toISOString(),
      paymentId: tag.paymentId,
      receipt: tag.receipt || undefined,
    };
    await setDoc(doc(this.db, 'attachments', id), stripUndefined(attachment));
    return attachment;
  }

  async readAttachment(id: string): Promise<Blob> {
    const snapshot = await getDocs(collection(this.db, 'attachments', id, 'chunks'));
    if (snapshot.empty) throw new Error('That file is no longer in the database.');

    const parts: string[] = [];
    snapshot.forEach((chunk) => {
      parts[Number(chunk.id)] = (chunk.data() as { data: string }).data;
    });

    const type =
      this.data.attachments.find((a) => a.id === id)?.contentType ?? 'application/octet-stream';
    return new Blob([decodeBase64(parts.join(''))], { type });
  }

  async deleteAttachment(id: string): Promise<void> {
    const snapshot = await getDocs(collection(this.db, 'attachments', id, 'chunks'));
    const batch = writeBatch(this.db);
    snapshot.forEach((chunk) => batch.delete(chunk.ref));
    batch.delete(doc(this.db, 'attachments', id));
    await batch.commit();
  }

  private async handleAuthChange(user: User | null): Promise<void> {
    this.unsubscribeProfile?.();
    this.unsubscribeProfile = null;
    this.detachData();
    this.watchInvites(false);
    if (!user) {
      this.hasData = false;
      this.setAuth({ status: 'signedOut', user: null });
      return;
    }

    this.unsubscribeProfile = onSnapshot(
      doc(this.db, 'users', user.uid),
      (snap) => this.applyProfile(user, snap.exists() ? (snap.data() as UserProfile) : null),
      () => this.applyProfile(user, null),
    );
  }

  private applyProfile(user: User, profile: UserProfile | null): void {
    const member = !!profile && (profile.role !== 'room' || !!profile.roomId);

    this.setAuth({
      status: 'signedIn',
      pendingApproval: !member,
      user: profile ?? {
        uid: user.uid,
        email: user.email ?? '',
        displayName: user.displayName ?? undefined,
        role: 'room',
      },
    });

    this.watchInvites(!!profile && (profile.role === 'admin' || profile.role === 'manager'));

    if (member && this.unsubscribeData.length === 0) {
      this.attachData();
    } else if (!member && this.unsubscribeData.length > 0) {
      this.detachData();
      this.data = { ...buildSeedData(), periods: [], payments: [], users: [], attachments: [] };
      this.emitData();
    }
  }

  private attachData(): void {
    const bind = <T>(path: string, apply: (items: T[]) => void) =>
      onSnapshot(
        collection(this.db, path),
        (snap) => {
          apply(snap.docs.map((d) => d.data() as T));
          this.emitData();
        },
        (error) => {
          console.error(`Could not read ${path}:`, error);
        },
      );

    this.unsubscribeData = [
      bind<Room>('rooms', (rooms) => (this.data.rooms = rooms)),
      bind<BillPeriod>('periods', (periods) => (this.data.periods = periods)),
      bind<Payment>('payments', (payments) => (this.data.payments = payments)),
      bind<UserProfile>('users', (users) => (this.data.users = users)),
      bind<Attachment>('attachments', (files) => (this.data.attachments = files)),
      onSnapshot(doc(this.db, SETTINGS_DOC), (snap) => {
        this.data.settings = snap.exists()
          ? { ...DEFAULT_SETTINGS, ...(snap.data() as Settings) }
          : DEFAULT_SETTINGS;
        this.emitData();
      }),
      onSnapshot(doc(this.db, HOUSES_DOC), (snap) => {
        const stored = snap.exists() ? (snap.data() as { houses?: House[] }).houses : undefined;
        if (stored?.length) this.data.houses = stored;
        this.emitData();
      }),
    ];
  }

  private watchInvites(on: boolean): void {
    if (on && !this.unsubscribeInvites) {
      this.unsubscribeInvites = onSnapshot(
        collection(this.db, 'invites'),
        (snap) => {
          this.invites = snap.docs.map((d) => {
            const stored = d.data() as Omit<Invite, 'expiresAt'> & { expiresAt: Timestamp };
            return { ...stored, expiresAt: stored.expiresAt.toDate().toISOString() };
          });
          this.inviteListeners.forEach((l) => l(this.invites));
        },
        (error) => console.error('Could not read invites:', error),
      );
    } else if (!on && this.unsubscribeInvites) {
      this.unsubscribeInvites();
      this.unsubscribeInvites = null;
      this.invites = [];
      this.inviteListeners.forEach((l) => l(this.invites));
    }
  }

  private detachData(): void {
    this.unsubscribeData.forEach((fn) => fn());
    this.unsubscribeData = [];
  }

  private async seedEmptyHousehold(): Promise<void> {
    const seed = buildSeedData();
    const batch = writeBatch(this.db);
    batch.set(doc(this.db, SETTINGS_DOC), stripUndefined(seed.settings));
    batch.set(doc(this.db, HOUSES_DOC), { houses: seed.houses });
    for (const room of seed.rooms) batch.set(doc(this.db, 'rooms', room.id), stripUndefined(room));
    for (const period of seed.periods) {
      batch.set(doc(this.db, 'periods', period.id), stripUndefined(period));
    }
    await batch.commit();
  }

  private setAuth(state: AuthState): void {
    this.authState = state;
    this.authListeners.forEach((l) => l(state));
  }

  private emitData(): void {
    this.hasData = true;
    const snapshot: HouseholdData = { ...this.data };
    this.dataListeners.forEach((l) => l(snapshot));
  }
}

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) return value.map(stripUndefined) as unknown as T;
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (val !== undefined) out[key] = stripUndefined(val);
    }
    return out as T;
  }
  return value;
}
