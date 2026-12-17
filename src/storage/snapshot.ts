/** A copy of the live data. */

import { DEFAULT_SETTINGS } from '../domain/seed';
import type { HouseholdData } from '../domain/types';
import { isZip, listZip, readZipEntry } from './zip';

const NOT_A_COPY =
  'That file is not a copy from the app. Choose a nightly backup zip, or the file Settings → Download a copy saves on the live app.';

export interface SnapshotInfo {
  fileName: string;
  loadedAt: string;
}

export interface Snapshot {
  data: HouseholdData;
  files: Record<string, string>;
}

const LISTS = ['houses', 'rooms', 'periods', 'payments', 'users'] as const;

export function snapshotJson(data: HouseholdData, files: Record<string, string>): string {
  return JSON.stringify({ ...data, files }, null, 2);
}

export async function readSnapshotFile(file: Blob): Promise<Snapshot> {
  if (!(await isZip(file))) return parseSnapshot(await file.text());
  const entry = (await listZip(file))
    .filter((e) => e.name === 'data.json' || e.name.endsWith('/data.json'))
    .sort((a, b) => a.name.length - b.name.length)[0];
  if (!entry) {
    throw new Error('That zip has no data.json in it. Choose one of the nightly backups, named like bill-split-2026-10-12.zip.');
  }
  return parseSnapshot(new TextDecoder().decode(await readZipEntry(file, entry)));
}

export function parseSnapshot(text: string): Snapshot {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(NOT_A_COPY);
  }
  if (!data || typeof data !== 'object') {
    throw new Error(NOT_A_COPY);
  }
  const record = data as Record<string, unknown>;
  const missing = LISTS.filter((key) => !Array.isArray(record[key]));
  if (missing.length > 0 || !record.settings || typeof record.settings !== 'object') {
    throw new Error(
      `That file is missing ${missing.length > 0 ? missing.join(', ') : 'the settings'}. Download a fresh copy from Settings on the live app.`,
    );
  }
  const { files, ...household } = record;
  return {
    data: {
      ...(household as unknown as HouseholdData),
      attachments: Array.isArray(record.attachments) ? (record.attachments as HouseholdData['attachments']) : [],
      settings: { ...DEFAULT_SETTINGS, ...(record.settings as HouseholdData['settings']) },
    },
    files: files && typeof files === 'object' ? (files as Record<string, string>) : {},
  };
}
