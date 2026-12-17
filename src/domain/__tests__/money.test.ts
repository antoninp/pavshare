import { describe, expect, it } from 'vitest';
import { allocate, currencySign, formatMoney, formatWholeMoney, isCentsCurrency, moneyStyle, parseAmount, toDecimal } from '../money';

describe('parseAmount', () => {
  it('reads plain and decorated decimals', () => {
    expect(parseAmount('12.34')).toBe(1234);
    expect(parseAmount('$1,009.02')).toBe(100902);
    expect(parseAmount('430.67')).toBe(43067);
    expect(parseAmount(888.02)).toBe(88802);
  });

  it('treats junk as zero rather than NaN', () => {
    expect(parseAmount('')).toBe(0);
    expect(parseAmount('abc')).toBe(0);
    expect(parseAmount(null)).toBe(0);
    expect(parseAmount('.')).toBe(0);
  });

  it('rounds to the nearest cent instead of truncating', () => {
    expect(parseAmount('0.005')).toBe(1);
    expect(parseAmount('19.554')).toBe(1955);
  });
});

describe('toDecimal / formatMoney', () => {
  it('always shows two decimal places', () => {
    expect(toDecimal(5)).toBe('0.05');
    expect(toDecimal(100)).toBe('1.00');
    expect(toDecimal(100902)).toBe('1009.02');
  });

  it('keeps the minus sign outside the currency symbol', () => {
    expect(formatMoney(-1234, '$')).toBe('-$12.34');
    expect(formatMoney(43067, '$')).toBe('$430.67');
    expect(formatMoney(1_347_342, '$')).toBe('$13,473.42');
    expect(formatMoney(-100_000_000, '$')).toBe('-$1,000,000.00');
  });
});

describe('allocate', () => {
  it('always adds back up to the total', () => {
    const cases: Array<[number, number[]]> = [
      [100902, [2, 2, 3, 3, 2]],
      [43067, [2, 2, 3, 3, 2, 4]],
      [1, [1, 1, 1, 1, 1, 1]],
      [7, [1, 1, 1]],
      [88802, [62, 62, 93, 93, 62]],
      [1000, [1, 1, 1, 1, 1, 1, 1]],
    ];
    for (const [total, weights] of cases) {
      const parts = allocate(total, weights);
      expect(parts.reduce((a, b) => a + b, 0)).toBe(total);
      for (const rotation of [1, 3, 7, 12]) {
        const rotated = allocate(total, weights, rotation);
        expect(rotated.reduce((a, b) => a + b, 0)).toBe(total);
        expect(rotated.every((p, i) => Math.abs(p - parts[i]!) <= 1)).toBe(true);
      }
    }
  });

  it('moves the spare cent when the rotation moves', () => {
    const weights = [2, 3, 2, 2, 2, 2, 1, 1];
    const roundedUp = (rotation: number) =>
      allocate(1000, weights, rotation)
        .map((cents, i) => ({ cents, i }))
        .filter(({ cents, i }) => weights[i] === 2 && cents === 134)
        .map(({ i }) => i);

    for (let rotation = 0; rotation < 8; rotation++) {
      expect(roundedUp(rotation)).toHaveLength(1);
    }
    const landed = new Set([0, 1, 2, 3, 4, 5, 6, 7].map((r) => roundedUp(r)[0]));
    expect(landed.size).toBeGreaterThan(1);
  });

  it('gives the same answer for the same rotation, every time', () => {
    const weights = [2, 3, 2, 2, 2, 2, 1, 1];
    expect(allocate(1000, weights, 5)).toEqual(allocate(1000, weights, 5));
  });

  it('splits evenly when weights are equal, spreading the odd cents', () => {
    expect(allocate(1000, [1, 1, 1, 1])).toEqual([250, 250, 250, 250]);
    const parts = allocate(1001, [1, 1, 1]);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(1001);
    expect(parts.sort((a, b) => a - b)).toEqual([333, 334, 334]);
  });

  it('is proportional to the weights', () => {
    expect(allocate(10000, [1, 3])).toEqual([2500, 7500]);
    expect(allocate(1200, [2, 2, 3, 3, 2])).toEqual([200, 200, 300, 300, 200]);
  });

  it('never hands a share to a zero weight', () => {
    const parts = allocate(1000, [0, 1, 0, 1]);
    expect(parts[0]).toBe(0);
    expect(parts[2]).toBe(0);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(1000);
  });

  it('returns zeroes when nobody carries weight, rather than dropping money silently', () => {
    expect(allocate(5000, [0, 0])).toEqual([0, 0]);
    expect(allocate(5000, [])).toEqual([]);
  });

  it('handles credits (negative totals) without losing a cent', () => {
    const parts = allocate(-1001, [1, 1, 1]);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(-1001);
    expect(parts.every((p) => p <= 0)).toBe(true);
  });

  it('ignores negative and non-finite weights', () => {
    const parts = allocate(900, [-5, 1, Number.NaN, 2]);
    expect(parts).toEqual([0, 300, 0, 600]);
  });
});

describe('money in the household currency', () => {
  const nz = { locale: 'en-NZ', currency: 'NZD' };

  it('writes money as the household writes it today', () => {
    expect(formatMoney(1_347_342, nz)).toBe('$13,473.42');
    expect(formatMoney(19, nz)).toBe('$0.19');
    expect(formatMoney(-5_000, nz)).toBe('-$50.00');
    expect(formatMoney(123_450, { locale: 'en-GB', currency: 'GBP' })).toBe('£1,234.50');
  });

  it('writes whole units for a chart axis', () => {
    expect(formatWholeMoney(120_000, nz)).toBe('$1,200');
    expect(formatWholeMoney(120_049, '$')).toBe('$1,200');
  });

  it("follows the locale's own grouping", () => {
    expect(formatMoney(12_345_000, { locale: 'en-IN', currency: 'INR' })).toBe('₹1,23,450.00');
  });

  it('gives the sign alone, for beside an amount box', () => {
    expect(currencySign(nz)).toBe('$');
    expect(currencySign({ locale: 'en-IE', currency: 'EUR' })).toBe('€');
    expect(currencySign('£')).toBe('£');
  });

  it('holds only currencies counted in hundredths', () => {
    expect(isCentsCurrency('NZD')).toBe(true);
    expect(isCentsCurrency('JPY')).toBe(false);
    expect(isCentsCurrency('KWD')).toBe(false);
    expect(isCentsCurrency('nonsense')).toBe(false);
  });

  it('falls back to the symbol for a household from before currencies', () => {
    expect(moneyStyle({ locale: 'en-NZ', currencySymbol: '$' })).toBe('$');
    expect(moneyStyle({ locale: 'en-NZ', currencySymbol: '$', currency: 'JPY' })).toBe('$');
    expect(moneyStyle({ locale: 'en-NZ', currencySymbol: '$', currency: 'NZD' })).toEqual(nz);
  });
});
