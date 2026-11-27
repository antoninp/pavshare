/** Starting data for a fresh household. */

import type { HouseholdData, Settings } from './types';

export const HOUSE_A = 'A';
export const HOUSE_B = 'B';

export const DEFAULT_SETTINGS: Settings = {
  currencySymbol: '$',
  locale: 'en-NZ',
  payTo: 'Bank transfer to the house account. Ask the admin for the details.',
  householdName: 'A & B Example Way',
  landlord: 'Example Property',
};

export function buildSeedData(): HouseholdData {
  const now = new Date().toISOString();

  return {
    houses: [
      { id: HOUSE_A, name: 'A' },
      { id: HOUSE_B, name: 'B' },
    ],
    rooms: [
      { id: 'room-marlo', name: 'Marlo', houseId: HOUSE_A, persons: 2, active: true },
      { id: 'room-tessa', name: 'Tessa', houseId: HOUSE_A, persons: 2, active: true },
      { id: 'room-ruby', name: 'Ruby', houseId: HOUSE_A, persons: 3, active: true },
      { id: 'room-hugo', name: 'Hugo', houseId: HOUSE_A, persons: 3, active: true },
      { id: 'room-otis', name: 'Otis', houseId: HOUSE_A, persons: 2, active: true },
      {
        id: 'room-b',
        name: 'House B',
        houseId: HOUSE_B,
        persons: 4,
        active: true,
        note: 'Treated as one payer. Split it into separate rooms any time — the maths is the same.',
      },
    ],
    periods: [
      {
        id: 'period-2026-07',
        label: 'July 2026',
        startDate: '2026-06-06',
        endDate: '2026-07-07',
        daysInPeriod: 32,
        status: 'published',
        collectorUid: 'demo-manager',
        collectorRoom: { uid: 'demo-manager', roomId: 'room-ruby' },
        settlement: {
          paidTo: 'Example Property',
          amountCents: 104_814,
          paidOn: '2026-07-20',
          method: 'Bank transfer',
          recordedBy: 'demo-manager',
          recordedAt: now,
        },
        createdAt: now,
        updatedAt: now,
        occupancy: {},
        notes: 'Example of a month that has been collected.',
        charges: [
          {
            id: 'charge-2026-07-elec',
            label: 'Electricity',
            source: 'Power Ltd',
            amountCents: 93_714,
            houseIds: [HOUSE_A],
            basis: 'perPerson',
            collect: true,
          },
          {
            id: 'charge-2026-07-broadband',
            label: 'Broadband',
            source: 'Power Ltd',
            amountCents: 11_100,
            houseIds: [HOUSE_A, HOUSE_B],
            basis: 'perPerson',
            collect: true,
          },
        ],
      },
      {
        id: 'period-2026-08',
        label: 'August 2026',
        startDate: '2026-07-08',
        endDate: '2026-08-08',
        daysInPeriod: 32,
        dueDate: '2026-08-25',
        status: 'published',
        collectorUid: 'demo-manager',
        collectorRoom: { uid: 'demo-manager', roomId: 'room-ruby' },
        createdAt: now,
        updatedAt: now,
        occupancy: {},
        notes:
          'Two invoices land in this cycle: the power bills (which also carries broadband and the router fees) and the water statement.',
        charges: [
          {
            id: 'charge-2026-08-elec',
            label: 'Electricity',
            source: 'Power Ltd',
            reference: '5000000001',
            amountCents: 88_802,
            coversFrom: '2026-07-08',
            coversTo: '2026-08-05',
            daysCovered: 29,
            dueDate: '2026-08-25',
            houseIds: [HOUSE_A],
            basis: 'perPerson',
            collect: true,
          },
          {
            id: 'charge-2026-08-broadband',
            label: 'Broadband',
            source: 'Power Ltd',
            reference: '5000000001',
            amountCents: 11_100,
            coversFrom: '2026-08-01',
            coversTo: '2026-08-31',
            daysCovered: 31,
            dueDate: '2026-08-25',
            houseIds: [HOUSE_A, HOUSE_B],
            basis: 'perPerson',
            collect: true,
          },
          {
            id: 'charge-2026-08-router',
            label: 'Router',
            source: 'Power Ltd',
            reference: '5000000001',
            amountCents: 1_000,
            dueDate: '2026-08-25',
            houseIds: [HOUSE_A, HOUSE_B],
            basis: 'perPerson',
            collect: true,
          },
          {
            id: 'charge-2026-08-water',
            label: 'Water',
            source: 'Example Property Services',
            reference: '400001',
            amountCents: 43_067,
            coversFrom: '2026-07-17',
            coversTo: '2026-08-17',
            daysCovered: 32,
            dueDate: '2026-09-02',
            houseIds: [HOUSE_A, HOUSE_B],
            basis: 'perPerson',
            collect: true,
          },
        ],
      },
    ],
    payments: [],
    users: [
      { uid: 'demo-admin', email: 'admin@demo', displayName: 'House admin', role: 'admin' },
      { uid: 'demo-manager', email: 'manager@demo', displayName: 'Ruby', role: 'manager', roomId: 'room-ruby' },
      { uid: 'demo-wren', email: 'wren@demo', displayName: 'Wren', role: 'manager', roomId: 'room-b' },
    ],
    attachments: [],
    settings: DEFAULT_SETTINGS,
  };
}

export const DEMO_ADMIN_NAME = 'House admin';
