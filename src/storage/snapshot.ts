/** Reading a copy of the live data for the sandbox. */

import type { HouseholdData } from '../domain/types';

const LISTS = ['houses', 'rooms', 'periods', 'payments', 'users'] as const;

export function parseSnapshot(text: string): HouseholdData {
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
  return { ...(record as unknown as HouseholdData), attachments: Array.isArray(record.attachments) ? (record.attachments as HouseholdData['attachments']) : [] };
}
