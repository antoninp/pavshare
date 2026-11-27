/** One transfer that paid several bills is saved as one payment per bill, tied by `transferId`. */

import type { Payment } from './types';

export function transferOf(
  payment: Payment,
  payments: Payment[],
): { others: Payment[]; totalCents: number } | null {
  if (!payment.transferId) return null;
  const parts = payments.filter((p) => p.transferId === payment.transferId && p.status !== 'rejected');
  const others = parts
    .filter((p) => p.id !== payment.id)
    .sort((a, b) => a.paidOn.localeCompare(b.paidOn) || a.id.localeCompare(b.id));
  if (others.length === 0) return null;
  const totalCents =
    payment.transferCents ?? [payment, ...others].reduce((total, p) => total + p.amountCents, 0);
  return { others, totalCents };
}
