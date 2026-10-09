/** What a room's money is for. */

import type { ChargeShare } from './calc';
import { categoryOf } from './stats';
import type { Charge } from './types';

export interface MoneyFor {
  label: string;
  cents: number;
}

export function moneyFor(bills: Array<{ charges: Charge[]; lines: ChargeShare[] }>): MoneyFor[] {
  const byLabel = new Map<string, number>();
  for (const { charges, lines } of bills) {
    for (const line of lines) {
      const charge = charges.find((c) => c.id === line.chargeId);
      if (!charge || !charge.collect || line.shareCents <= 0) continue;
      const label = categoryOf(charge.label);
      byLabel.set(label, (byLabel.get(label) ?? 0) + line.shareCents);
    }
  }
  return [...byLabel]
    .map(([label, cents]) => ({ label, cents }))
    .sort((a, b) => b.cents - a.cents || a.label.localeCompare(b.label));
}
