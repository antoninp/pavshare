/** What has happened that a login would want to hear about. */

import type { PeriodResult } from './calc';
import { awaitsReceipt } from './collector';
import { formatMoney, type MoneyStyle } from './money';
import { firstName } from './names';
import type { BillPeriod, Payment, UserProfile } from './types';

export type NotificationKind = 'bill' | 'confirmed' | 'rejected' | 'landlord' | 'claim' | 'payLandlord';

export interface Notification {
  id: string;
  kind: NotificationKind;
  at: string;
  text: string;
  periodId: string;
}

export interface NotificationInput {
  periods: BillPeriod[];
  payments: Payment[];
  users: UserProfile[];
  resultsById: Map<string, PeriodResult>;
  uid: string | undefined;
  roomId: string | null;
  collects: (period: BillPeriod) => boolean;
  symbol: MoneyStyle;
  landlord: string;
}

export function buildNotifications(input: NotificationInput): Notification[] {
  const { periods, payments, users, resultsById, uid, roomId, collects, symbol, landlord } = input;
  const nameOf = (id: string | undefined) => {
    const user = users.find((u) => u.uid === id);
    return user ? firstName(user) : 'The manager';
  };
  const byId = new Map(periods.map((p) => [p.id, p]));
  const out: Notification[] = [];

  for (const period of periods) {
    if (period.status === 'draft') continue;
    const share = roomId
      ? resultsById.get(period.id)?.statements.find((s) => s.roomId === roomId)
      : undefined;

    if (share) {
      out.push({
        id: `bill:${period.id}`,
        kind: 'bill',
        at: period.publishedAt ?? period.createdAt,
        text: `New bill: ${period.label}. Your share is ${formatMoney(share.totalDueCents, symbol)}.`,
        periodId: period.id,
      });

      if (period.settlement && period.settlement.recordedBy !== uid) {
        out.push({
          id: `landlord:${period.id}`,
          kind: 'landlord',
          at: period.settlement.recordedAt,
          text: `${period.label} was paid to ${period.settlement.paidTo}.`,
          periodId: period.id,
        });
      }
    }
  }

  for (const payment of payments) {
    const period = byId.get(payment.periodId);
    if (!period) continue;

    if (roomId && payment.roomId === roomId && payment.reviewedAt && payment.reviewedBy !== uid) {
      const amount = formatMoney(payment.amountCents, symbol);
      if (payment.status === 'confirmed' && payment.recordedBy === payment.reviewedBy) {
        out.push({
          id: `confirmed:${payment.id}`,
          kind: 'confirmed',
          at: payment.reviewedAt,
          text: `${nameOf(payment.reviewedBy)} recorded your payment of ${amount} for ${period.label}.`,
          periodId: period.id,
        });
      } else if (payment.status === 'rejected') {
        out.push({
          id: `rejected:${payment.id}`,
          kind: 'rejected',
          at: payment.reviewedAt,
          text:
            `${nameOf(payment.reviewedBy)} has not received your payment of ${amount} for ${period.label} yet.` +
            (payment.reviewNote ? ` They said: “${payment.reviewNote}”` : ''),
          periodId: period.id,
        });
      }
    }

    if (payment.status === 'claimed' && payment.recordedBy !== uid && collects(period)) {
      const room = resultsById.get(period.id)?.statements.find((s) => s.roomId === payment.roomId);
      out.push({
        id: `claim:${payment.id}`,
        kind: 'claim',
        at: payment.recordedAt,
        text: `${room?.roomName ?? 'A room'} paid ${formatMoney(payment.amountCents, symbol)} for ${period.label}.`,
        periodId: period.id,
      });
    }
  }

  for (const period of periods) {
    const result = resultsById.get(period.id);
    if (!result || !awaitsReceipt(period, result.collectibleCents) || !collects(period)) continue;
    if (result.outstandingCents > 0) continue;
    const counted = payments.filter((p) => p.periodId === period.id && p.status !== 'rejected');
    if (counted.length === 0) continue;
    out.push({
      id: `payLandlord:${period.id}`,
      kind: 'payLandlord',
      at: counted.map((p) => p.recordedAt).sort().at(-1)!,
      text: `Everyone has paid ${period.label}. Add your screenshot of paying ${landlord}.`,
      periodId: period.id,
    });
  }

  return out.sort((a, b) => b.at.localeCompare(a.at));
}

export function whereTo(
  notification: Notification,
  runsBills: boolean,
): { tab: 'collect' | 'bills' | 'mine'; id: string | null } {
  if (notification.kind === 'claim') return { tab: 'collect', id: null };
  if (notification.kind === 'payLandlord') return { tab: 'mine', id: notification.periodId };
  return { tab: runsBills ? 'bills' : 'mine', id: null };
}

export function unseenCount(notifications: Notification[], seenAt: string | undefined): number {
  if (!seenAt) return 0;
  return notifications.filter((n) => n.at > seenAt).length;
}
