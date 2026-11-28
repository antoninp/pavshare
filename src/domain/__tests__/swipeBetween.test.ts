import { describe, expect, it } from 'vitest';
import { EDGE, cueShown, followFinger, neighbours, startsSwipe, swipeResult } from '../swipeBetween';

const width = 400;
const touch = { fingers: 1, zoomed: false, startX: 200, width };

describe('startsSwipe', () => {
  it('waits until the finger has moved far enough to tell', () => {
    expect(startsSwipe({ ...touch, dx: 3, dy: 1 })).toBeNull();
  });

  it('follows a finger moving mostly sideways', () => {
    expect(startsSwipe({ ...touch, dx: -20, dy: 5 })).toBe(true);
    expect(startsSwipe({ ...touch, dx: 20, dy: -5 })).toBe(true);
  });

  it('leaves a finger moving mostly up or down to the page', () => {
    expect(startsSwipe({ ...touch, dx: 8, dy: 20 })).toBe(false);
  });

  it("leaves the screen's edges to the phone's own Back", () => {
    expect(startsSwipe({ ...touch, startX: 10, dx: 30, dy: 0 })).toBe(false);
    expect(startsSwipe({ ...touch, startX: width - 10, dx: -30, dy: 0 })).toBe(false);
    expect(startsSwipe({ ...touch, startX: EDGE + 1, dx: 30, dy: 0 })).toBe(true);
  });

  it('is never a pinch or a pan around a zoomed page', () => {
    expect(startsSwipe({ ...touch, fingers: 2, dx: 30, dy: 0 })).toBe(false);
    expect(startsSwipe({ ...touch, zoomed: true, dx: 30, dy: 0 })).toBe(false);
  });
});

describe('swipeResult', () => {
  it('moves on past a quarter of the width: left for the next, right for the previous', () => {
    expect(swipeResult(-101, 0, width, true, true)).toBe('next');
    expect(swipeResult(101, 0, width, true, true)).toBe('previous');
  });

  it('springs back from a short, slow drag', () => {
    expect(swipeResult(-90, 0.1, width, true, true)).toBeNull();
  });

  it('moves on with a quick flick, but only the way it was flicked', () => {
    expect(swipeResult(-40, -0.8, width, true, true)).toBe('next');
    expect(swipeResult(-40, 0.8, width, true, true)).toBeNull();
    expect(swipeResult(-20, -0.8, width, true, true)).toBeNull();
  });

  it('never moves towards a bill that is not there', () => {
    expect(swipeResult(-300, -1, width, true, false)).toBeNull();
    expect(swipeResult(300, 1, width, false, true)).toBeNull();
  });
});

describe('followFinger', () => {
  it('follows the finger towards a neighbour, and gives a little at the end', () => {
    expect(followFinger(-90, true, true)).toBe(-90);
    expect(followFinger(-90, true, false)).toBe(-30);
    expect(followFinger(90, false, true)).toBe(30);
  });
});

describe('neighbours', () => {
  it('names the bills either side, and none past the ends', () => {
    expect(neighbours(['a', 'b', 'c'], 'b')).toEqual({ previous: 'a', next: 'c' });
    expect(neighbours(['a', 'b', 'c'], 'a')).toEqual({ previous: null, next: 'b' });
    expect(neighbours(['a', 'b', 'c'], 'c')).toEqual({ previous: 'b', next: null });
    expect(neighbours(['a', 'b'], 'z')).toEqual({ previous: null, next: null });
  });
});

describe('cueShown', () => {
  it("shows the next bill's name as the finger moves, all of it by the point letting go moves on", () => {
    expect(cueShown(0, width)).toBe(0);
    expect(cueShown(-50, width)).toBe(0.5);
    expect(cueShown(100, width)).toBe(1);
    expect(cueShown(-300, width)).toBe(1);
    expect(cueShown(50, 0)).toBe(0);
  });
});
