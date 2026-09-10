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
  writeBatch,
  type Firestore,
} from 'firebase/firestore';

import { DEFAULT_SETTINGS, buildSeedData } from '../domain/seed';
import type {
  BillPeriod,
  House,
  HouseholdData,
  Payment,
  Room,
  Settings,
  UserProfile,
} from '../domain/types';
import type { AuthState, Backend } from './backend';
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
  private data: HouseholdData = { ...buildSeedData(), periods: [], payments: [], users: [] };
  private hasData = false;

  private authListeners = new Set<(s: AuthState) => void>();
  private dataListeners = new Set<(d: HouseholdData) => void>();
  private unsubscribeData: Array<() => void> = [];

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
    const existing = await getDocs(collection(this.db, 'users'));
    const isFirst = existing.empty;
    const profile: UserProfile = {
      uid: credential.user.uid,
      email: credential.user.email ?? email.trim(),
      displayName: displayName || undefined,
      role: isFirst ? 'admin' : 'room',
    };
    await setDoc(doc(this.db, 'users', profile.uid), stripUndefined(profile));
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
    await setDoc(doc(this.db, 'periods', period.id), stripUndefined(period));
  }

  async deletePeriod(periodId: string): Promise<void> {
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

  async saveUser(user: UserProfile): Promise<void> {
    await setDoc(doc(this.db, 'users', user.uid), stripUndefined(user));
  }

  async deleteUser(uid: string): Promise<void> {
    await deleteDoc(doc(this.db, 'users', uid));
  }

  private async handleAuthChange(user: User | null): Promise<void> {
    this.detachData();
    if (!user) {
      this.hasData = false;
      this.setAuth({ status: 'signedOut', user: null });
      return;
    }

    let profile: UserProfile | null = null;
    try {
      const snap = await getDoc(doc(this.db, 'users', user.uid));
      if (snap.exists()) profile = snap.data() as UserProfile;
    } catch {
    }

    if (!profile) {
      this.setAuth({
        status: 'signedIn',
        pendingApproval: true,
        user: {
          uid: user.uid,
          email: user.email ?? '',
          displayName: user.displayName ?? undefined,
          role: 'room',
        },
      });
      return;
    }

    this.setAuth({
      status: 'signedIn',
      user: profile,
      pendingApproval: profile.role === 'room' && !profile.roomId,
    });
    this.attachData();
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
