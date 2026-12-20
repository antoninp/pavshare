/** The one place the UI talks to the backend. */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { accessFor, canEditPeriod, collectsBill, type Access } from '../domain/access';
import { billLooks, lookOf as plainLookOf, type BillLook } from '../domain/billKinds';
import { buildLedger, computePeriod, NEAR_ENOUGH_CENTS, type PeriodResult } from '../domain/calc';
import { collectorRoomOf as collectorRoomFor, needsCollectorRoom } from '../domain/collector';
import { firstName } from '../domain/names';
import { DEFAULT_SETTINGS } from '../domain/seed';
import type { BillPeriod, HouseholdData, Invite } from '../domain/types';
import type { AuthState, Backend } from '../storage/backend';
import { initBackend } from '../storage';

const EMPTY: HouseholdData = {
  houses: [],
  rooms: [],
  periods: [],
  payments: [],
  users: [],
  attachments: [],
  settings: DEFAULT_SETTINGS,
};

const ADMIN_MODE_PROMPT =
  'Turn on admin mode?\n\n' +
  'This lets you change bills that are already published, delete periods and payments, ' +
  'and edit the settings. Switch it off again when you are done.';

export interface Household {
  backend: Backend | null;
  auth: AuthState;
  data: HouseholdData;
  invites: Invite[];
  periods: HouseholdData['periods'];
  resultsById: Map<string, PeriodResult>;
  ledgerFor: (roomId: string) => ReturnType<typeof buildLedger>;
  access: Access;
  adminMode: boolean;
  enterAdminMode: () => void;
  exitAdminMode: () => void;
  myRoomId: string | null;
  collects: (period: Pick<BillPeriod, 'collectorUid'>) => boolean;
  canEdit: (period: Pick<BillPeriod, 'status'>) => boolean;
  collectorOf: (period: Pick<BillPeriod, 'collectorUid'>) => { name: string | null; payTo: string };
  lookOf: (period: BillPeriod) => BillLook;
}

export function useHousehold(): Household {
  const [backend, setBackend] = useState<Backend | null>(null);
  const [auth, setAuth] = useState<AuthState>({ status: 'loading', user: null });
  const [data, setData] = useState<HouseholdData>(EMPTY);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [adminMode, setAdminMode] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const cleanups: Array<() => void> = [];

    void initBackend().then((instance) => {
      if (cancelled) return;
      setBackend(instance);
      cleanups.push(instance.onAuth(setAuth));
      cleanups.push(instance.onData((next) => setData({ ...EMPTY, ...next })));
      cleanups.push(instance.onInvites(setInvites));
    });

    return () => {
      cancelled = true;
      cleanups.forEach((fn) => fn());
    };
  }, []);

  const uid = auth.user?.uid;
  useEffect(() => {
    setAdminMode(false);
  }, [uid]);

  const enterAdminMode = useCallback(() => {
    if (confirm(ADMIN_MODE_PROMPT)) setAdminMode(true);
  }, []);
  const exitAdminMode = useCallback(() => setAdminMode(false), []);

  const periods = useMemo(
    () =>
      [...data.periods].sort(
        (a, b) => b.startDate.localeCompare(a.startDate) || b.label.localeCompare(a.label),
      ),
    [data.periods],
  );

  const rooms = useMemo(
    () => [...data.rooms].sort((a, b) => a.houseId.localeCompare(b.houseId) || a.name.localeCompare(b.name)),
    [data.rooms],
  );

  const collectorRoomOf = useCallback(
    (period: Pick<BillPeriod, 'collectorUid' | 'collectorRoom'>) => collectorRoomFor(period, data.users),
    [data.users],
  );

  const nearEnough = data.settings.nearEnoughCents ?? NEAR_ENOUGH_CENTS;

  const resultsById = useMemo(() => {
    const map = new Map<string, PeriodResult>();
    for (const period of data.periods) {
      map.set(period.id, computePeriod(period, rooms, data.payments, collectorRoomOf(period), nearEnough));
    }
    return map;
  }, [data.periods, rooms, data.payments, collectorRoomOf, nearEnough]);

  const looks = useMemo(
    () => billLooks(data.periods, data.settings.billKinds),
    [data.periods, data.settings.billKinds],
  );
  const lookOf = useCallback((period: BillPeriod) => looks.get(period.id) ?? plainLookOf(period), [looks]);

  const ledgerFor = useCallback(
    (roomId: string) => buildLedger(roomId, data.periods, rooms, data.payments, collectorRoomOf, nearEnough),
    [data.periods, rooms, data.payments, collectorRoomOf, nearEnough],
  );

  const liveMe = auth.user ? data.users.find((u) => u.uid === auth.user!.uid) : undefined;
  const me = liveMe ? { ...auth, user: liveMe } : auth;
  const access = accessFor(me.user?.role, adminMode, me.user?.roomId);

  const keptRoomFor = useRef(new Set<string>());
  useEffect(() => {
    if (!backend || !access.runBills) return;
    for (const period of data.periods) {
      if (keptRoomFor.current.has(period.id) || !needsCollectorRoom(period, data.users)) continue;
      keptRoomFor.current.add(period.id);
      void backend.savePeriod(period).catch(() => undefined);
    }
  }, [backend, access.runBills, data.periods, data.users]);

  const collectorOf =(period: Pick<BillPeriod, 'collectorUid'>) => {
    const person = period.collectorUid ? data.users.find((u) => u.uid === period.collectorUid) : undefined;
    return {
      name: person ? firstName(person) : null,
      payTo: person?.payTo || data.settings.payTo,
    };
  };

  return {
    backend,
    auth: me,
    data: { ...data, rooms },
    invites,
    periods,
    resultsById,
    ledgerFor,
    access,
    adminMode,
    enterAdminMode,
    exitAdminMode,
    myRoomId: me.user?.roomId ?? null,
    collects: (period) => collectsBill(access, period, uid),
    canEdit: (period) => canEditPeriod(access, period),
    collectorOf,
    lookOf,
  };
}
