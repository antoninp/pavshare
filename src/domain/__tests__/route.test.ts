import { describe, expect, it } from 'vitest';
import { parseRoute, routeHash } from '../route';

describe('parseRoute', () => {
  it('reads a tab, and a tab with something opened in it', () => {
    expect(parseRoute('#/collect')).toEqual({ tab: 'collect', id: null });
    expect(parseRoute('#/bills/period-2026-08')).toEqual({ tab: 'bills', id: 'period-2026-08' });
  });

  it('names nothing for an empty or bare address', () => {
    expect(parseRoute('')).toEqual({ tab: null, id: null });
    expect(parseRoute('#')).toEqual({ tab: null, id: null });
    expect(parseRoute('#/')).toEqual({ tab: null, id: null });
  });

  it('takes an address typed without the slash', () => {
    expect(parseRoute('#stats')).toEqual({ tab: 'stats', id: null });
  });
});

describe('routeHash', () => {
  it('writes back what parseRoute reads', () => {
    for (const hash of ['#/collect', '#/bills/period-2026-08']) {
      expect(routeHash(parseRoute(hash))).toBe(hash);
    }
  });

  it('keeps an id with odd characters in one piece', () => {
    const route = { tab: 'bills', id: 'water august/2026 #2' };
    expect(parseRoute(routeHash(route))).toEqual(route);
  });

  it('is the bare address with no tab', () => {
    expect(routeHash({ tab: null, id: 'ignored' })).toBe('#/');
  });
});
