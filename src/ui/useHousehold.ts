/** The one place the UI talks to the backend. */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { buildLedger, computePeriod, type PeriodResult } from '../domain/calc';
import { DEFAULT_SETTINGS } from '../domain/seed';
import type { HouseholdData } from '../domain/types';
import type { AuthState, Backend } from '../storage/backend';
import { initBackend } from '../storage';

const EMPTY: HouseholdData = {
  houses: [],
  rooms: [],
  periods: [],
  payments: [],
  users: [],
  settings: DEFAULT_SETTINGS,
};

export interface Household {
  backend: Backend | null;
  auth: AuthState;
  data: HouseholdData;
  periods: HouseholdData['periods'];
  resultsById: Map<string, PeriodResult>;
  ledgerFor: (roomId: string) => ReturnType<typeof buildLedger>;
  isAdmin: boolean;
  myRoomId: string | null;
}

export function useHousehold(): Household {
  const [backend, setBackend] = useState<Backend | null>(null);
  const [auth, setAuth] = useState<AuthState>({ status: 'loading', user: null });
  const [data, setData] = useState<HouseholdData>(EMPTY);

  useEffect(() => {
    let cancelled = false;
    const cleanups: Array<() => void> = [];

    void initBackend().then((instance) => {
      if (cancelled) return;
      setBackend(instance);
      cleanups.push(instance.onAuth(setAuth));
      cleanups.push(instance.onData((next) => setData({ ...EMPTY, ...next })));
    });

    return () => {
      cancelled = true;
      cleanups.forEach((fn) => fn());
    };
  }, []);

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

  const resultsById = useMemo(() => {
    const map = new Map<string, PeriodResult>();
    for (const period of data.periods) {
      map.set(period.id, computePeriod(period, rooms, data.payments));
    }
    return map;
  }, [data.periods, rooms, data.payments]);

  const ledgerFor = useCallback(
    (roomId: string) => buildLedger(roomId, data.periods, rooms, data.payments),
    [data.periods, rooms, data.payments],
  );

  return {
    backend,
    auth,
    data: { ...data, rooms },
    periods,
    resultsById,
    ledgerFor,
    isAdmin: auth.user?.role === 'admin',
    myRoomId: auth.user?.roomId ?? null,
  };
}
