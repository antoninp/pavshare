/** Turning a dump of every Firestore document into the things a backup keeps. */

import { DEFAULT_SETTINGS, buildSeedData } from '../domain/seed';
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
import type { Fields } from './firestoreValues';

export type Documents = Record<string, Fields>;

function collectionOf<T>(documents: Documents, name: string): T[] {
  return Object.entries(documents)
    .filter(([path]) => {
      const parts = path.split('/');
      return parts.length === 2 && parts[0] === name;
    })
    .map(([, fields]) => fields as T);
}

export function documentsToHousehold(documents: Documents): HouseholdData {
  const storedHouses = (documents['meta/houses'] as { houses?: House[] } | undefined)?.houses;
  return {
    houses: storedHouses?.length ? storedHouses : buildSeedData().houses,
    rooms: collectionOf<Room>(documents, 'rooms'),
    periods: collectionOf<BillPeriod>(documents, 'periods'),
    payments: collectionOf<Payment>(documents, 'payments'),
    users: collectionOf<UserProfile>(documents, 'users'),
    attachments: collectionOf<Attachment>(documents, 'attachments'),
    settings: { ...DEFAULT_SETTINGS, ...((documents['meta/settings'] as Partial<Settings>) ?? {}) },
  };
}

export function filesFromDocuments(
  documents: Documents,
  attachments: Attachment[],
): { files: Record<string, string>; missing: Attachment[] } {
  const files: Record<string, string> = {};
  const missing: Attachment[] = [];
  for (const attachment of attachments) {
    const parts: string[] = [];
    for (let index = 0; index < attachment.chunks; index++) {
      const chunk = documents[`attachments/${attachment.id}/chunks/${index}`] as { data?: string } | undefined;
      if (typeof chunk?.data !== 'string') break;
      parts.push(chunk.data);
    }
    if (parts.length === attachment.chunks) files[attachment.id] = parts.join('');
    else missing.push(attachment);
  }
  return { files, missing };
}

function safeName(name: string): string {
  const cleaned = name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-').replace(/[. ]+$/, '').trim();
  return cleaned || 'file';
}

export function backupFilePaths(data: HouseholdData): Record<string, string> {
  const periodLabel = new Map(data.periods.map((period) => [period.id, period.label]));
  const paymentRoom = new Map(data.payments.map((payment) => [payment.id, payment.roomId]));
  const roomName = new Map(data.rooms.map((room) => [room.id, room.name]));

  const taken = new Set<string>();
  const paths: Record<string, string> = {};
  const ordered = [...data.attachments].sort((a, b) => a.uploadedAt.localeCompare(b.uploadedAt));
  for (const attachment of ordered) {
    const folder = safeName(periodLabel.get(attachment.periodId) ?? 'Bill no longer in the app');
    let prefix = '';
    if (attachment.paymentId) {
      const room = roomName.get(paymentRoom.get(attachment.paymentId) ?? '');
      prefix = room ? `Payment from ${room} - ` : 'Payment - ';
    } else if (attachment.receipt) {
      prefix = 'Paid to landlord - ';
    }
    const name = safeName(prefix + attachment.name);
    const dot = name.lastIndexOf('.');
    const [stem, extension] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ''];

    let path = `${folder}/${name}`;
    for (let copy = 2; taken.has(path.toLowerCase()); copy++) {
      path = `${folder}/${stem} (${copy})${extension}`;
    }
    taken.add(path.toLowerCase());
    paths[attachment.id] = path;
  }
  return paths;
}

export function backupDate(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Pacific/Auckland',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function backupZipName(date: string): string {
  return `pavshare-${date}.zip`;
}

const BACKUP_ZIP = /^(?:pavshare|bill-split)-(\d{4}-\d{2}-\d{2})\.zip$/;

export const KEEP_DAILY_DAYS = 30;

export function backupsToRemove(fileNames: string[], today: string): string[] {
  const dated = fileNames
    .map((name) => ({ name, date: BACKUP_ZIP.exec(name)?.[1] }))
    .filter((backup): backup is { name: string; date: string } => !!backup.date)
    .sort((a, b) => a.date.localeCompare(b.date));
  const firstOfMonth = new Set<string>();
  const seenMonths = new Set<string>();
  for (const { name, date } of dated) {
    const month = date.slice(0, 7);
    if (!seenMonths.has(month)) {
      seenMonths.add(month);
      firstOfMonth.add(name);
    }
  }
  const dayMs = 24 * 60 * 60 * 1000;
  const todayMs = Date.parse(`${today}T00:00:00Z`);
  return dated
    .filter(({ name, date }) => {
      const ageDays = (todayMs - Date.parse(`${date}T00:00:00Z`)) / dayMs;
      return ageDays >= KEEP_DAILY_DAYS && !firstOfMonth.has(name);
    })
    .map(({ name }) => name);
}

export interface RestorePlan {
  write: string[];
  remove: string[];
  created: number;
}

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Fields).sort(([a], [b]) => a.localeCompare(b));
    return `{${entries.map(([key, val]) => `${JSON.stringify(key)}:${canonical(val)}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

export function planRestore(live: Documents, backup: Documents): RestorePlan {
  const depth = (path: string) => path.split('/').length;
  const write = Object.keys(backup)
    .filter((path) => !(path in live) || canonical(live[path]) !== canonical(backup[path]))
    .sort((a, b) => depth(b) - depth(a) || a.localeCompare(b));
  const remove = Object.keys(live)
    .filter((path) => !(path in backup))
    .sort((a, b) => depth(a) - depth(b) || a.localeCompare(b));
  return { write, remove, created: write.filter((path) => !(path in live)).length };
}
