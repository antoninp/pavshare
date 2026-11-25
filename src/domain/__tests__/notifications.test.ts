import { describe, expect, it } from 'vitest';
import { computePeriod, type PeriodResult } from '../calc';
import { buildNotifications, unseenCount, whereTo, type Notification, type NotificationInput } from '../notifications';
import type { BillPeriod, Payment, Room, UserProfile } from '../types';

const rooms: Room[] = [
  { id: 'otis', name: 'Otis', houseId: 'A', persons: 2, active: true },
  { id: 'ruby-room', name: 'Ruby', houseId: 'A', persons: 2, active: true },
];

const users: UserProfile[] = [
  { uid: 'ruby', email: 'ruby@x', displayName: 'Ruby', role: 'manager', roomId: 'ruby-room' },
  { uid: 'otis-login', email: 'otis@x', displayName: 'Otis', role: 'room', roomId: 'otis' },
];

function bill(over: Partial<BillPeriod> = {}): BillPeriod {
  return {
    id: 'water-aug',
    label: 'Water August 2026',
    startDate: '2026-07-17',
    endDate: '2026-08-17',
    daysInPeriod: 32,
    status: 'published',
    charges: [
      { id: 'w', label: 'Water', source: 't', amountCents: 40_000, houseIds: ['A'], basis: 'perPerson', collect: true },
    ],
    occupancy: {},
    collectorUid: 'ruby',
    publishedAt: '2026-08-25T09:00:00Z',
    createdAt: '2026-08-24T09:00:00Z',
    updatedAt: '2026-08-25T09:00:00Z',
    ...over,
  };
}

function payment(over: Partial<Payment> = {}): Payment {
  return {
    id: 'pay1',
    periodId: 'water-aug',
    roomId: 'otis',
    amountCents: 20_000,
    paidOn: '2026-08-26',
    status: 'claimed',
    recordedBy: 'otis-login',
    recordedAt: '2026-08-26T10:00:00Z',
    ...over,
  };
}

function input(periods: BillPeriod[], payments: Payment[], who: 'otis' | 'ruby'): NotificationInput {
  const resultsById = new Map<string, PeriodResult>(
    periods.map((p) => [p.id, computePeriod(p, rooms, payments)]),
  );
  return {
    periods,
    payments,
    users,
    resultsById,
    uid: who === 'otis' ? 'otis-login' : 'ruby',
    roomId: who === 'otis' ? 'otis' : 'ruby-room',
    collects: (p) => p.collectorUid === (who === 'otis' ? 'otis-login' : 'ruby'),
    symbol: '$',
    landlord: 'Example Property',
  };
}

describe('whereTo', () => {
  const note = (kind: Notification['kind']): Notification => ({ id: 'x', kind, at: '', text: '', periodId: 'water-aug' });

  it('opens the bill on My share for the landlord nudge, where the screenshot is added', () => {
    expect(whereTo(note('payLandlord'), true)).toEqual({ tab: 'mine', id: 'water-aug' });
  });

  it('takes a payment to Collect, and anything else to the bills', () => {
    expect(whereTo(note('claim'), true)).toEqual({ tab: 'collect', id: null });
    expect(whereTo(note('bill'), true)).toEqual({ tab: 'bills', id: null });
    expect(whereTo(note('bill'), false)).toEqual({ tab: 'mine', id: null });
  });
});

describe('the landlord nudge', () => {
  const everyone = [
    payment({ id: 'a' }),
    payment({ id: 'b', roomId: 'ruby-room', recordedBy: 'ruby', recordedAt: '2026-08-27T10:00:00Z' }),
  ];
  const nudges = (periods: BillPeriod[], payments: Payment[], who: 'otis' | 'ruby') =>
    buildNotifications(input(periods, payments, who)).filter((n) => n.kind === 'payLandlord');

  it('tells the collector once everyone has paid and the landlord has not been', () => {
    expect(nudges([bill()], everyone, 'ruby')).toEqual([
      {
        id: 'payLandlord:water-aug',
        kind: 'payLandlord',
        at: '2026-08-27T10:00:00Z',
        text: 'Everyone has paid Water August 2026. Add your screenshot of paying Example Property.',
        periodId: 'water-aug',
      },
    ]);
  });

  it('says nothing while someone still owes', () => {
    expect(nudges([bill()], [everyone[0]!], 'ruby')).toEqual([]);
  });

  it('takes it back when a payment turns out never to have arrived', () => {
    const bounced = [everyone[0]!, { ...everyone[1]!, status: 'rejected' as const }];
    expect(nudges([bill()], bounced, 'ruby')).toEqual([]);
  });

  it('says nothing once the landlord payment is recorded', () => {
    const paid = bill({
      settlement: { paidTo: 'Example Property', amountCents: 40_000, paidOn: '2026-09-01', recordedBy: 'wren', recordedAt: '2026-09-01T12:00:00Z' },
    });
    expect(nudges([paid], everyone, 'ruby')).toEqual([]);
  });

  it('is only for whoever collects the bill', () => {
    expect(nudges([bill()], everyone, 'otis')).toEqual([]);
  });

  it('says nothing about a bill from before bills named a collector', () => {
    const input_ = input([bill({ collectorUid: undefined })], everyone, 'ruby');
    expect(
      buildNotifications({ ...input_, collects: () => true }).filter((n) => n.kind === 'payLandlord'),
    ).toEqual([]);
  });
});

describe('buildNotifications', () => {
  it('tells a housemate about a new bill, with their share', () => {
    const [first] = buildNotifications(input([bill()], [], 'otis'));
    expect(first).toMatchObject({ kind: 'bill', at: '2026-08-25T09:00:00Z' });
    expect(first!.text).toBe('New bill: Water August 2026. Your share is $200.00.');
  });

  it('says nothing about a draft', () => {
    expect(buildNotifications(input([bill({ status: 'draft' })], [], 'otis'))).toEqual([]);
  });

  it('says nothing when a payment a room recorded itself is checked off', () => {
    const confirmed = payment({ status: 'confirmed', reviewedBy: 'ruby', reviewedAt: '2026-08-27T08:00:00Z' });
    const texts = buildNotifications(input([bill()], [confirmed], 'otis')).map((n) => n.text);
    expect(texts.some((t) => t.includes('payment'))).toBe(false);
  });

  it('tells a housemate when the manager recorded a payment for them', () => {
    const byManager = payment({
      status: 'confirmed',
      recordedBy: 'ruby',
      reviewedBy: 'ruby',
      reviewedAt: '2026-08-27T08:00:00Z',
    });
    expect(buildNotifications(input([bill()], [byManager], 'otis'))[0]!.text).toBe(
      'Ruby recorded your payment of $200.00 for Water August 2026.',
    );
  });

  it('tells a housemate their payment was not received', () => {
    const rejected = payment({ status: 'rejected', reviewedBy: 'ruby', reviewedAt: '2026-08-27T08:00:00Z' });
    expect(buildNotifications(input([bill()], [rejected], 'otis'))[0]!.text).toBe(
      'Ruby has not received your payment of $200.00 for Water August 2026 yet.',
    );
  });

  it('passes on what the collector said about a payment they have not received', () => {
    const rejected = payment({
      status: 'rejected',
      reviewedBy: 'ruby',
      reviewedAt: '2026-08-27T08:00:00Z',
      reviewNote: "Can't see it — what reference did you use?",
    });
    expect(buildNotifications(input([bill()], [rejected], 'otis'))[0]!.text).toBe(
      'Ruby has not received your payment of $200.00 for Water August 2026 yet. ' +
        'They said: “Can\'t see it — what reference did you use?”',
    );
  });

  it('drops the claim notification once a payment is put back to waiting', () => {
    const back = payment({ status: 'claimed', recordedBy: 'otis' });
    const texts = buildNotifications(input([bill()], [back], 'otis')).map((n) => n.text);
    expect(texts.some((t) => t.includes('has not received'))).toBe(false);
  });

  it('tells a housemate when the bill has gone on to the landlord', () => {
    const paid = bill({
      settlement: {
        paidTo: 'Example Property',
        amountCents: 40_000,
        paidOn: '2026-09-01',
        recordedBy: 'ruby',
        recordedAt: '2026-09-01T12:00:00Z',
      },
    });
    expect(buildNotifications(input([paid], [], 'otis'))[0]!.text).toBe(
      'Water August 2026 was paid to Example Property.',
    );
  });

  it('tells the collector about a claim waiting for them, and nobody else', () => {
    const claim = payment();
    const forRuby = buildNotifications(input([bill()], [claim], 'ruby'));
    expect(forRuby.map((n) => n.kind)).toContain('claim');
    expect(forRuby.find((n) => n.kind === 'claim')!.text).toBe(
      'Otis paid $200.00 for Water August 2026.',
    );

    const wrensBill = bill({ collectorUid: 'wren' });
    expect(buildNotifications(input([wrensBill], [claim], 'ruby')).map((n) => n.kind)).not.toContain('claim');
  });

  it('never tells someone about what they did themselves', () => {
    const ownConfirm = payment({ roomId: 'ruby-room', status: 'confirmed', recordedBy: 'ruby', reviewedBy: 'ruby', reviewedAt: '2026-08-27T08:00:00Z' });
    const kinds = buildNotifications(input([bill()], [ownConfirm], 'ruby')).map((n) => n.kind);
    expect(kinds).not.toContain('confirmed');
  });

  it('puts the newest first', () => {
    const older = bill({ id: 'old', label: 'Old', publishedAt: '2026-07-01T00:00:00Z' });
    const ats = buildNotifications(input([older, bill()], [], 'otis')).map((n) => n.at);
    expect(ats).toEqual([...ats].sort().reverse());
  });
});

describe('unseenCount', () => {
  const list = buildNotifications(input([bill()], [], 'otis'));

  it('counts what came after the person last looked', () => {
    expect(unseenCount(list, '2026-08-01T00:00:00Z')).toBe(1);
    expect(unseenCount(list, '2026-09-01T00:00:00Z')).toBe(0);
  });

  it('counts nothing for someone who has never looked, rather than everything ever', () => {
    expect(unseenCount(list, undefined)).toBe(0);
  });
});
