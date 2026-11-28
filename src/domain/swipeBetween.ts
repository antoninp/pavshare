/** Swiping sideways from one bill to the next on a phone. */

import { DECIDE_AFTER } from './dragToClose';

export const EDGE = 24;

export function startsSwipe({
  dx,
  dy,
  fingers,
  zoomed,
  startX,
  width,
}: {
  dx: number;
  dy: number;
  fingers: number;
  zoomed: boolean;
  startX: number;
  width: number;
}): boolean | null {
  if (fingers !== 1 || zoomed) return false;
  if (startX < EDGE || startX > width - EDGE) return false;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < DECIDE_AFTER) return null;
  return Math.abs(dx) > Math.abs(dy);
}

export function swipeResult(
  offset: number,
  speed: number,
  width: number,
  canPrevious: boolean,
  canNext: boolean,
): 'previous' | 'next' | null {
  const far = Math.abs(offset) > width / 4;
  const flicked = Math.abs(offset) > 30 && Math.abs(speed) > 0.5 && Math.sign(speed) === Math.sign(offset);
  if (!far && !flicked) return null;
  if (offset < 0) return canNext ? 'next' : null;
  return canPrevious ? 'previous' : null;
}

export function followFinger(offset: number, canPrevious: boolean, canNext: boolean): number {
  const open = offset < 0 ? canNext : canPrevious;
  return open ? offset : offset / 3;
}

export function cueShown(offset: number, width: number): number {
  if (width <= 0) return 0;
  return Math.min(1, Math.abs(offset) / (width / 4));
}

export function neighbours(ids: readonly string[], current: string): { previous: string | null; next: string | null } {
  const at = ids.indexOf(current);
  if (at < 0) return { previous: null, next: null };
  return { previous: ids[at - 1] ?? null, next: ids[at + 1] ?? null };
}
