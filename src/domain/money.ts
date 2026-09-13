/** Money is integer cents everywhere inside the app. */

export function parseAmount(input: string | number | null | undefined): number {
  if (typeof input === 'number') return Math.round(input * 100);
  if (input == null) return 0;
  const cleaned = String(input).replace(/[^0-9.\-]/g, '');
  if (cleaned === '' || cleaned === '-' || cleaned === '.') return 0;
  const value = Number.parseFloat(cleaned);
  return Number.isFinite(value) ? Math.round(value * 100) : 0;
}

export function toDecimal(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(Math.round(cents));
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

export function formatMoney(cents: number, symbol = '£'): string {
  const sign = cents < 0 ? '-' : '';
  const [whole, fraction] = toDecimal(Math.abs(cents)).split('.');
  return `${sign}${symbol}${whole!.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${fraction}`;
}

export function allocate(totalCents: number, weights: number[]): number[] {
  const safe = weights.map((w) => (Number.isFinite(w) && w > 0 ? w : 0));
  const totalWeight = safe.reduce((a, b) => a + b, 0);
  if (totalWeight <= 0 || totalCents === 0) return safe.map(() => 0);

  const sign = totalCents < 0 ? -1 : 1;
  const target = Math.abs(Math.round(totalCents));

  const exact = safe.map((w) => (target * w) / totalWeight);
  const parts = exact.map((v) => Math.floor(v));
  let leftover = target - parts.reduce((a, b) => a + b, 0);

  const order = exact
    .map((v, i) => ({ i, frac: v - Math.floor(v) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i);

  const candidates = order.filter((o) => safe[o.i]! > 0);
  for (let k = 0; leftover > 0 && candidates.length > 0; k++) {
    const idx = candidates[k % candidates.length]!.i;
    parts[idx] = parts[idx]! + 1;
    leftover--;
  }

  return parts.map((p) => p * sign);
}
