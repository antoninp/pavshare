/** The household demo mode starts with. */

import { computePeriod } from '../domain/calc';
import type {
  Attachment,
  BillPeriod,
  Charge,
  HouseholdData,
  Payment,
  Room,
  Settings,
  UserProfile,
} from '../domain/types';

const HOUSE_A = 'house-a';
const HOUSE_B = 'house-b';

export interface DemoHousehold {
  data: HouseholdData;
  files: Record<string, string>;
}

const LANDLORD = 'Harbourside Property';
const STREET = 'Example Street';

const SETTINGS: Settings = {
  currencySymbol: '$',
  locale: 'en-NZ',
  payTo: 'Bank transfer to whoever collects the bill. Their account is on it.',
  householdName: `A & B ${STREET}`,
  landlord: LANDLORD,
};

export const DEMO_MANAGER = 'demo-manager';
export const DEMO_B_MANAGER = 'demo-kai';

const ROOMS: Room[] = [
  { id: 'room-priya', name: 'Priya', houseId: HOUSE_A, persons: 2, active: true },
  { id: 'room-leo', name: 'Leo', houseId: HOUSE_A, persons: 1, active: true },
  { id: 'room-maya', name: 'Maya', houseId: HOUSE_A, persons: 2, active: true },
  { id: 'room-tom', name: 'Tom', houseId: HOUSE_A, persons: 1, active: true },
  { id: 'room-jules', name: 'Jules', houseId: HOUSE_A, persons: 2, active: true, from: '2026-07-15' },
  { id: 'room-kai', name: 'Kai', houseId: HOUSE_B, persons: 2, active: true },
  { id: 'room-zoe', name: 'Zoe', houseId: HOUSE_B, persons: 1, active: true },
];

const USERS: UserProfile[] = [
  { uid: 'demo-admin', email: 'admin@demo', displayName: 'House admin', role: 'admin' },
  {
    uid: DEMO_MANAGER,
    email: 'priya@demo',
    displayName: 'Priya Example',
    role: 'manager',
    roomId: 'room-priya',
    payTo: 'P Shah, 12-3456-0012345-00. Put your name and the bill as the reference.',
  },
  {
    uid: DEMO_B_MANAGER,
    email: 'kai@demo',
    displayName: 'Kai Morgan',
    role: 'manager',
    roomId: 'room-kai',
    payTo: 'K Morgan, 38-9000-0098765-00',
  },
];

interface Month {
  month: number;
  electricitya: number;
  water: number;
  electricityB: number;
}

const MONTHS: Month[] = [
  { month: 6, electricitya: 105_240, water: 39_820, electricityB: 31_455 },
  { month: 7, electricitya: 112_015, water: 41_275, electricityB: 33_890 },
  { month: 8, electricitya: 98_730, water: 43_067, electricityB: 30_120 },
  { month: 9, electricitya: 84_260, water: 38_510, electricityB: 26_745 },
  { month: 10, electricitya: 70_125, water: 40_230, electricityB: 22_310 },
  { month: 11, electricitya: 59_890, water: 37_685, electricityB: 19_880 },
];

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function day(month: number, dayOfMonth: number): string {
  const year = month < 1 ? 2025 : month > 12 ? 2027 : 2026;
  const m = ((month - 1 + 12) % 12) + 1;
  return `${year}-${String(m).padStart(2, '0')}-${String(dayOfMonth).padStart(2, '0')}`;
}

function daysFrom(startISO: string, endISO: string): number {
  return Math.round((Date.parse(endISO) - Date.parse(startISO)) / 86_400_000) + 1;
}

function lastDay(month: number): number {
  return new Date(Date.UTC(2026, month, 0)).getUTCDate();
}

function stamp(iso: string, time = '09:30'): string {
  return `${iso}T${time}:00.000Z`;
}

function charge(fields: Omit<Charge, 'basis' | 'collect'>): Charge {
  return { basis: 'perPerson', collect: true, ...fields };
}

function billsFor({ month, electricitya, water, electricityB }: Month): BillPeriod[] {
  const name = `${MONTH_NAMES[month - 1]} 2026`;
  const powerRef = `70${month}4418${month}2`;

  const powerFrom = day(month - 1, 8);
  const powerTo = day(month, 7);
  const power: BillPeriod = {
    id: `demo-power-${month}`,
    label: `Power ${name}`,
    startDate: powerFrom,
    endDate: powerTo,
    daysInPeriod: daysFrom(powerFrom, powerTo),
    issueDate: day(month, 7),
    dueDate: day(month, 25),
    status: 'published',
    publishedAt: stamp(day(month, 8)),
    collectorUid: DEMO_MANAGER,
    collectorRoom: { uid: DEMO_MANAGER, roomId: 'room-priya' },
    occupancy: {},
    createdAt: stamp(day(month, 8)),
    updatedAt: stamp(day(month, 8)),
    charges: [
      charge({
        id: `demo-power-${month}-electricity`,
        label: 'Electricity',
        source: 'Power Ltd',
        reference: powerRef,
        amountCents: electricitya,
        coversFrom: powerFrom,
        coversTo: day(month, 5),
        daysCovered: daysFrom(powerFrom, day(month, 5)),
        dueDate: day(month, 25),
        houseIds: [HOUSE_A],
      }),
      charge({
        id: `demo-power-${month}-broadband`,
        label: 'Broadband',
        source: 'Power Ltd',
        reference: powerRef,
        amountCents: 11_100,
        coversFrom: day(month, 1),
        coversTo: day(month, lastDay(month)),
        daysCovered: lastDay(month),
        dueDate: day(month, 25),
        houseIds: [HOUSE_A, HOUSE_B],
      }),
      charge({
        id: `demo-power-${month}-router`,
        label: 'Router',
        source: 'Power Ltd',
        reference: powerRef,
        amountCents: 1_000,
        dueDate: day(month, 25),
        houseIds: [HOUSE_A, HOUSE_B],
      }),
    ],
  };

  const waterFrom = day(month - 1, 17);
  const waterTo = day(month, 16);
  const waterBill: BillPeriod = {
    id: `demo-water-${month}`,
    label: `Water ${name}`,
    startDate: waterFrom,
    endDate: waterTo,
    daysInPeriod: daysFrom(waterFrom, waterTo),
    issueDate: day(month, 19),
    dueDate: day(month + 1, 2),
    status: 'published',
    publishedAt: stamp(day(month, 20)),
    collectorUid: DEMO_MANAGER,
    collectorRoom: { uid: DEMO_MANAGER, roomId: 'room-priya' },
    occupancy: {},
    createdAt: stamp(day(month, 20)),
    updatedAt: stamp(day(month, 20)),
    charges: [
      charge({
        id: `demo-water-${month}-water`,
        label: 'Water',
        source: 'Example Water',
        reference: `WC-55${month}0${month}`,
        amountCents: water,
        coversFrom: waterFrom,
        coversTo: waterTo,
        daysCovered: daysFrom(waterFrom, waterTo),
        dueDate: day(month + 1, 2),
        houseIds: [HOUSE_A, HOUSE_B],
      }),
    ],
  };

  const electricFrom = day(month - 1, 12);
  const electricTo = day(month, 11);
  const electric: BillPeriod = {
    id: `demo-electric-${month}`,
    label: `Electric ${name}`,
    startDate: electricFrom,
    endDate: electricTo,
    daysInPeriod: daysFrom(electricFrom, electricTo),
    issueDate: day(month, 13),
    dueDate: day(month, 28),
    status: 'published',
    publishedAt: stamp(day(month, 14)),
    collectorUid: DEMO_B_MANAGER,
    collectorRoom: { uid: DEMO_B_MANAGER, roomId: 'room-kai' },
    occupancy: {},
    createdAt: stamp(day(month, 14)),
    updatedAt: stamp(day(month, 14)),
    charges: [
      charge({
        id: `demo-electric-${month}-electricity`,
        label: 'Electricity',
        source: 'Example Energy',
        reference: `CE-8812${month}`,
        amountCents: electricityB,
        coversFrom: electricFrom,
        coversTo: electricTo,
        daysCovered: daysFrom(electricFrom, electricTo),
        dueDate: day(month, 28),
        houseIds: [HOUSE_B],
      }),
    ],
  };

  return [power, waterBill, electric];
}

const STILL_OWING: Record<string, string[]> = {
  'demo-water-10': ['room-leo', 'room-jules'],
  'demo-power-11': ['room-leo', 'room-jules', 'room-zoe'],
  'demo-water-11': ['room-leo', 'room-tom', 'room-jules', 'room-kai', 'room-zoe'],
  'demo-electric-11': ['room-zoe'],
};

const NOT_PAID_ON = new Set(['demo-power-10', 'demo-water-10', 'demo-power-11', 'demo-water-11', 'demo-electric-11']);

const BANK_LOOK: Record<string, { background: string; ink: string; accent: string; from: string }> = {
  'room-priya': { background: '#ffffff', ink: '#1d2433', accent: '#0b5cad', from: '12-3456-0012345-00' },
  'room-leo': { background: '#0f1720', ink: '#f2f5f8', accent: '#3fb37f', from: '02-1234-0067890-000' },
  'room-maya': { background: '#ffffff', ink: '#1d2433', accent: '#6a3fb3', from: '06-0501-0234567-00' },
  'room-tom': { background: '#fff8ec', ink: '#2b2116', accent: '#c46a00', from: '38-9011-0345678-01' },
  'room-jules': { background: '#ffffff', ink: '#1d2433', accent: '#d03050', from: '01-0102-0456789-00' },
  'room-kai': { background: '#ffffff', ink: '#1d2433', accent: '#0b5cad', from: '38-9000-0098765-00' },
  'room-zoe': { background: '#0f1720', ink: '#f2f5f8', accent: '#3fb37f', from: '02-0300-0011223-000' },
};

export function buildDemoHousehold(): DemoHousehold {
  const periods = MONTHS.flatMap(billsFor);
  const payments: Payment[] = [];
  const attachments: Attachment[] = [];
  const files: Record<string, string> = {};

  const attach = (file: Omit<Attachment, 'chunks' | 'sizeBytes' | 'contentType'>, svg: string) => {
    attachments.push({ ...file, contentType: 'image/svg+xml', sizeBytes: svg.length, chunks: 1 });
    files[file.id] = svg;
  };

  const collectorName = (uid: string | undefined) =>
    USERS.find((user) => user.uid === uid)?.displayName ?? 'the collector';

  for (const period of periods) {
    const result = computePeriod(period, ROOMS, [], period.collectorRoom?.roomId);
    const published = period.publishedAt!.slice(0, 10);

    attach(
      {
        id: `${period.id}-bill`,
        periodId: period.id,
        name: `${period.label}.svg`,
        uploadedBy: period.collectorUid!,
        uploadedAt: period.publishedAt!,
        source: period.charges[0]!.source,
      },
      billPicture(period),
    );

    const owing = STILL_OWING[period.id] ?? [];
    result.statements.forEach((statement, index) => {
      if (statement.roomId === period.collectorRoom?.roomId) return;
      if (owing.includes(statement.roomId)) return;
      if (statement.totalDueCents === 0) return;
      const paidOn = addDays(published, 1 + ((index * 3 + period.id.length) % 6));
      const id = `${period.id}-pay-${statement.roomId}`;
      payments.push({
        id,
        periodId: period.id,
        roomId: statement.roomId,
        amountCents: statement.totalDueCents,
        paidOn,
        method: 'Bank transfer',
        status: 'claimed',
        recordedBy: `demo-${statement.roomId}`,
        recordedAt: stamp(paidOn, '19:12'),
      });
      attach(
        { id: `${id}-proof`, periodId: period.id, name: 'Screenshot.svg', uploadedBy: `demo-${statement.roomId}`, uploadedAt: stamp(paidOn, '19:12'), paymentId: id },
        receiptPicture({
          roomId: statement.roomId,
          roomName: statement.roomName,
          cents: statement.totalDueCents,
          paidOn,
          to: collectorName(period.collectorUid),
          reference: period.label,
        }),
      );
    });

    if (!NOT_PAID_ON.has(period.id)) {
      const paidOn = addDays(period.dueDate!, -3);
      const paidTo = period.id.startsWith('demo-electric') ? 'Example Energy' : LANDLORD;
      period.settlement = {
        paidTo,
        amountCents: result.billedCents,
        paidOn,
        method: 'Bank transfer',
        recordedBy: period.collectorUid!,
        recordedAt: stamp(paidOn, '20:05'),
      };
      attach(
        { id: `${period.id}-receipt`, periodId: period.id, name: 'Receipt.svg', uploadedBy: period.collectorUid!, uploadedAt: stamp(paidOn, '20:05'), receipt: true },
        receiptPicture({
          roomId: period.collectorRoom!.roomId!,
          roomName: collectorName(period.collectorUid),
          cents: result.billedCents,
          paidOn,
          to: paidTo,
          reference: period.label,
        }),
      );
    }
  }

  adjustForTheStory(payments, attachments, files);
  addNeverArrived(periods, payments, attachments, files);

  return {
    data: {
      houses: [
        { id: HOUSE_A, name: 'A' },
        { id: HOUSE_B, name: 'B' },
      ],
      rooms: ROOMS,
      periods,
      payments,
      users: USERS,
      attachments,
      settings: SETTINGS,
    },
    files,
  };
}

function adjustForTheStory(payments: Payment[], attachments: Attachment[], files: Record<string, string>): void {
  const find = (periodId: string, roomId: string) =>
    payments.find((p) => p.periodId === periodId && p.roomId === roomId)!;
  const redraw = (payment: Payment, cents: number, reference: string, to = 'Priya Example') => {
    const proof = attachments.find((a) => a.paymentId === payment.id)!;
    const room = ROOMS.find((r) => r.id === payment.roomId)!;
    files[proof.id] = receiptPicture({ roomId: room.id, roomName: room.name, cents, paidOn: payment.paidOn, to, reference });
    proof.sizeBytes = files[proof.id]!.length;
  };

  const tom = find('demo-water-9', 'room-tom');
  tom.amountCents = Math.floor(tom.amountCents / 100) * 100;
  redraw(tom, tom.amountCents, 'Water September 2026');

  const power = find('demo-power-11', 'room-maya');
  const water = find('demo-water-11', 'room-maya');
  const together = power.amountCents + water.amountCents;
  const paidOn = power.paidOn > water.paidOn ? power.paidOn : water.paidOn;
  for (const payment of [power, water]) {
    payment.transferId = 'demo-transfer-maya-11';
    payment.transferCents = together;
    payment.paidOn = paidOn;
    payment.recordedAt = stamp(paidOn, '19:12');
    redraw(payment, together, 'Bills November');
  }
}

function addNeverArrived(periods: BillPeriod[], payments: Payment[], attachments: Attachment[], files: Record<string, string>): void {
  const period = periods.find((p) => p.id === 'demo-water-10')!;
  const statement = computePeriod(period, ROOMS, [], 'room-priya').statements.find((s) => s.roomId === 'room-jules')!;
  const id = `${period.id}-pay-room-jules`;
  payments.push({
    id,
    periodId: period.id,
    roomId: 'room-jules',
    amountCents: statement.totalDueCents,
    paidOn: '2026-10-24',
    method: 'Bank transfer',
    status: 'rejected',
    recordedBy: 'demo-room-jules',
    recordedAt: stamp('2026-10-24', '21:40'),
    reviewedBy: DEMO_MANAGER,
    reviewedAt: stamp('2026-10-27', '08:15'),
    reviewNote: "Can't see this one in my account. Did it go to the old number?",
  });
  const svg = receiptPicture({
    roomId: 'room-jules',
    roomName: 'Jules',
    cents: statement.totalDueCents,
    paidOn: '2026-10-24',
    to: 'P Shah',
    reference: 'Water October 2026',
  });
  attachments.push({
    id: `${id}-proof`,
    periodId: period.id,
    name: 'Screenshot.svg',
    contentType: 'image/svg+xml',
    sizeBytes: svg.length,
    chunks: 1,
    uploadedBy: 'demo-room-jules',
    uploadedAt: stamp('2026-10-24', '21:40'),
    paymentId: id,
  });
  files[`${id}-proof`] = svg;
}

function addDays(iso: string, days: number): string {
  return new Date(Date.parse(iso) + days * 86_400_000).toISOString().slice(0, 10);
}

function money(cents: number): string {
  const dollars = Math.floor(cents / 100).toLocaleString('en-NZ');
  return `$${dollars}.${String(cents % 100).padStart(2, '0')}`;
}

function longDate(iso: string): string {
  const [year, month, dayOfMonth] = iso.split('-').map(Number) as [number, number, number];
  return `${dayOfMonth} ${MONTH_NAMES[month - 1]} ${year}`;
}

function escape(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

const FONT = `font-family="Segoe UI, Helvetica, Arial, sans-serif"`;

function receiptPicture(input: { roomId: string; roomName: string; cents: number; paidOn: string; to: string; reference: string }): string {
  const look = BANK_LOOK[input.roomId] ?? BANK_LOOK['room-priya']!;
  const muted = look.background === '#ffffff' || look.background === '#fff8ec' ? '#6b7280' : '#9aa5b1';
  const row = (y: number, label: string, value: string) =>
    `<text x="28" y="${y}" font-size="13" fill="${muted}">${escape(label)}</text>` +
    `<text x="28" y="${y + 22}" font-size="16" fill="${look.ink}">${escape(value)}</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="640" viewBox="0 0 360 640" ${FONT}>
<rect width="360" height="640" fill="${look.background}"/>
<rect width="360" height="56" fill="${look.accent}"/>
<text x="180" y="35" font-size="16" fill="#ffffff" text-anchor="middle" font-weight="600">Payment receipt</text>
<circle cx="180" cy="118" r="30" fill="${look.accent}" opacity="0.15"/>
<path d="M166 118 l10 10 l20 -20" stroke="${look.accent}" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
<text x="180" y="180" font-size="15" fill="${muted}" text-anchor="middle">Payment successful</text>
<text x="180" y="226" font-size="38" fill="${look.ink}" text-anchor="middle" font-weight="700">${money(input.cents)}</text>
${row(270, 'From', `${input.roomName}'s everyday account`)}
<text x="28" y="314" font-size="13" fill="${muted}">${look.from}</text>
${row(346, 'To', input.to)}
${row(408, 'Payment date', longDate(input.paidOn))}
${row(470, 'Reference', input.reference)}
<text x="180" y="600" font-size="11" fill="${muted}" text-anchor="middle">Demo screenshot, not a real bank</text>
</svg>`;
}

function billPicture(period: BillPeriod): string {
  const supplier = period.charges[0]!.source;
  const total = period.charges.reduce((sum, c) => sum + c.amountCents, 0);
  const address = period.charges.every((c) => c.houseIds.includes(HOUSE_B) && !c.houseIds.includes(HOUSE_A))
    ? `B ${STREET}`
    : `A ${STREET}`;
  const accent = supplier.startsWith('Power') ? '#4b5563' : supplier.startsWith('Example Water') ? '#1f6fb5' : '#d4521c';
  const lines = period.charges
    .map(
      (c, index) =>
        `<text x="40" y="${330 + index * 34}" font-size="16" fill="#1d2433">${escape(c.label)}${
          c.coversFrom && c.coversTo ? ` <tspan fill="#6b7280" font-size="13">${longDate(c.coversFrom)} to ${longDate(c.coversTo)}</tspan>` : ''
        }</text>` +
        `<text x="520" y="${330 + index * 34}" font-size="16" fill="#1d2433" text-anchor="end">${money(c.amountCents)}</text>`,
    )
    .join('\n');
  const totalY = 330 + period.charges.length * 34 + 20;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="560" height="760" viewBox="0 0 560 760" ${FONT}>
<rect width="560" height="760" fill="#ffffff"/>
<rect width="560" height="90" fill="${accent}"/>
<text x="40" y="56" font-size="28" fill="#ffffff" font-weight="700">${escape(supplier)}</text>
<text x="520" y="56" font-size="14" fill="#ffffff" text-anchor="end">Tax invoice ${escape(period.charges[0]!.reference ?? '')}</text>
<text x="40" y="140" font-size="14" fill="#6b7280">Bill to</text>
<text x="40" y="162" font-size="16" fill="#1d2433">The household</text>
<text x="40" y="184" font-size="16" fill="#1d2433">${address}</text>
<text x="520" y="140" font-size="14" fill="#6b7280" text-anchor="end">Issued</text>
<text x="520" y="162" font-size="16" fill="#1d2433" text-anchor="end">${longDate(period.issueDate ?? period.startDate)}</text>
<rect x="40" y="215" width="480" height="60" rx="8" fill="${accent}" opacity="0.08"/>
<text x="60" y="252" font-size="18" fill="#1d2433">Amount due ${money(total)}</text>
<text x="500" y="252" font-size="14" fill="#6b7280" text-anchor="end">by ${longDate(period.dueDate ?? period.endDate)}</text>
<text x="40" y="304" font-size="13" fill="#6b7280">THIS BILL</text>
${lines}
<line x1="40" y1="${totalY - 22}" x2="520" y2="${totalY - 22}" stroke="#d1d5db"/>
<text x="40" y="${totalY}" font-size="17" fill="#1d2433" font-weight="700">Total</text>
<text x="520" y="${totalY}" font-size="17" fill="#1d2433" font-weight="700" text-anchor="end">${money(total)}</text>
<text x="280" y="730" font-size="12" fill="#9ca3af" text-anchor="middle">Sample bill for the demo. Not a real invoice.</text>
</svg>`;
}
