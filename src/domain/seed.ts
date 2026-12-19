/** What a new household starts with: one house and nothing in it. */

import type { HouseholdData, Settings } from './types';

export const DEFAULT_SETTINGS: Settings = {
  currencySymbol: '$',
  locale: 'en-NZ',
  payTo: '',
  householdName: '',
  landlord: '',
};

export function buildSeedData(): HouseholdData {
  return {
    houses: [{ id: 'home', name: 'Home' }],
    rooms: [],
    periods: [],
    payments: [],
    users: [],
    attachments: [],
    settings: DEFAULT_SETTINGS,
  };
}
