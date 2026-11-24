/** Pulling a sheet down to close it, as a phone's own sheets and photo viewers do. */

export const DECIDE_AFTER = 6;

export function startsDragToClose({
  dx,
  dy,
  fingers,
  scrollTop,
  zoomed,
  onHandle = false,
  holdsTyping = false,
}: {
  dx: number;
  dy: number;
  fingers: number;
  scrollTop: number;
  zoomed: boolean;
  onHandle?: boolean;
  holdsTyping?: boolean;
}): boolean | null {
  if (fingers !== 1 || zoomed) return false;
  if (holdsTyping && !onHandle) return false;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < DECIDE_AFTER) return null;
  if (scrollTop > 0 && !onHandle) return false;
  return dy > Math.abs(dx);
}

export function closesOnRelease(offset: number, speed: number): boolean {
  return offset > 120 || (offset > 30 && speed > 0.6);
}

export function scrimOpacity(offset: number, height: number): number {
  if (height <= 0) return 1;
  return Math.min(1, Math.max(0, 1 - offset / height));
}
