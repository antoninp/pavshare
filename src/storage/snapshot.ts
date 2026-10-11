/** A copy of the live data. */

import { DEFAULT_SETTINGS } from '../domain/seed';
import type { HouseholdData } from '../domain/types';

export interface Snapshot {
  data: HouseholdData;
  files: Record<string, string>;
}

const LISTS = ['houses', 'rooms', 'periods', 'payments', 'users'] as const;

export function snapshotJson(data: HouseholdData, files: Record<string, string>): string {
  return JSON.stringify({ ...data, files }, null, 2);
}

export function parseSnapshot(text: string): Snapshot {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('That file is not a copy from the app. Use Settings → Download a copy on the live app.');
  }
  if (!data || typeof data !== 'object') {
    throw new Error('That file is not a copy from the app. Use Settings → Download a copy on the live app.');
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
