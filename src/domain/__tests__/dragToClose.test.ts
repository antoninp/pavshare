import { describe, expect, it } from 'vitest';
import { closesOnRelease, DECIDE_AFTER, scrimOpacity, startsDragToClose } from '../dragToClose';

const straightDown = { dx: 0, dy: 20, fingers: 1, scrollTop: 0, zoomed: false };

describe('startsDragToClose', () => {
  it('takes one finger moving down from the top as a drag', () => {
    expect(startsDragToClose(straightDown)).toBe(true);
    expect(startsDragToClose({ ...straightDown, dx: -12 })).toBe(true);
  });

  it('waits until the finger has moved far enough to tell', () => {
    expect(startsDragToClose({ ...straightDown, dy: DECIDE_AFTER - 1 })).toBeNull();
    expect(startsDragToClose({ ...straightDown, dx: 2, dy: 3 })).toBeNull();
    expect(startsDragToClose({ ...straightDown, dy: DECIDE_AFTER })).toBe(true);
  });

  it('leaves a document part-way down to scroll back up', () => {
    expect(startsDragToClose({ ...straightDown, scrollTop: 1 })).toBe(false);
    expect(startsDragToClose({ ...straightDown, scrollTop: 640 })).toBe(false);
  });

  it('leaves a push upwards or sideways alone', () => {
    expect(startsDragToClose({ ...straightDown, dy: -20 })).toBe(false);
    expect(startsDragToClose({ ...straightDown, dx: 30, dy: 10 })).toBe(false);
    expect(startsDragToClose({ ...straightDown, dx: -20, dy: 20 })).toBe(false);
  });

  it('leaves a pinch, and a zoomed-in picture, to the browser', () => {
    expect(startsDragToClose({ ...straightDown, fingers: 2 })).toBe(false);
    expect(startsDragToClose({ ...straightDown, zoomed: true })).toBe(false);
  });

  it('pulls a sheet with something typed in it by its top only', () => {
    expect(startsDragToClose({ ...straightDown, holdsTyping: true })).toBe(false);
    expect(startsDragToClose({ ...straightDown, holdsTyping: true, onHandle: true })).toBe(true);
  });

  it('pulls by the top however far the content is scrolled', () => {
    expect(startsDragToClose({ ...straightDown, scrollTop: 640, onHandle: true })).toBe(true);
    expect(startsDragToClose({ ...straightDown, dy: -20, onHandle: true })).toBe(false);
    expect(startsDragToClose({ ...straightDown, fingers: 2, onHandle: true })).toBe(false);
  });
});

describe('closesOnRelease', () => {
  it('closes once dragged far enough, however slowly', () => {
    expect(closesOnRelease(121, 0)).toBe(true);
    expect(closesOnRelease(120, 0)).toBe(false);
  });

  it('closes on a quick flick, but not a twitch', () => {
    expect(closesOnRelease(40, 0.8)).toBe(true);
    expect(closesOnRelease(40, 0.3)).toBe(false);
    expect(closesOnRelease(20, 2)).toBe(false);
  });
});

describe('scrimOpacity', () => {
  it('fades the dimming as the sheet goes down, and never past nothing', () => {
    expect(scrimOpacity(0, 800)).toBe(1);
    expect(scrimOpacity(400, 800)).toBe(0.5);
    expect(scrimOpacity(1000, 800)).toBe(0);
  });

  it('keeps the dimming while the height is not known yet', () => {
    expect(scrimOpacity(100, 0)).toBe(1);
  });
});
