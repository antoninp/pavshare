/** The room a bill's collector lives in. */

import type { BillPeriod, Settings, UserProfile } from './types';

export function collectorRoomOf(
  period: Pick<BillPeriod, 'collectorUid' | 'collectorRoom'>,
  users: UserProfile[],
): string | undefined {
  if (!period.collectorUid) return undefined;
  if (period.collectorRoom?.uid === period.collectorUid) return period.collectorRoom.roomId;
  return users.find((u) => u.uid === period.collectorUid)?.roomId;
}

export function withCollectorRoom(period: BillPeriod, users: UserProfile[]): BillPeriod {
  const { collectorRoom, ...rest } = period;
  if (!period.collectorUid) return rest;
  if (collectorRoom?.uid === period.collectorUid) return period;
  const collector = users.find((u) => u.uid === period.collectorUid);
  if (!collector) return rest;
  return {
    ...rest,
    collectorRoom: collector.roomId ? { uid: collector.uid, roomId: collector.roomId } : { uid: collector.uid },
  };
}

export function needsCollectorRoom(period: BillPeriod, users: UserProfile[]): boolean {
  if (!period.collectorUid || period.collectorRoom?.uid === period.collectorUid) return false;
  return users.some((u) => u.uid === period.collectorUid);
}

export function awaitsReceipt(period: BillPeriod, collectibleCents: number): boolean {
  return period.status !== 'draft' && !!period.collectorUid && !period.settlement && collectibleCents > 0;
}

const DEFAULT_LANDLORD = 'Example Property';

export function landlordOf(settings: Settings, periods: BillPeriod[]): string {
  return (
    settings.landlord?.trim() ||
    (periods
      .flatMap((p) => (p.settlement ? [p.settlement] : []))
      .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt))[0]?.paidTo ??
      DEFAULT_LANDLORD)
  );
}
