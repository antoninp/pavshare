/** Houses as people read them. */
import type { House } from './types';

export function houseName(houses: readonly House[], id: string): string {
  return houses.find((house) => house.id === id)?.name || id;
}

export function houseNames(houses: readonly House[], ids: readonly string[]): string {
  const known = houses.filter((house) => ids.includes(house.id)).map((house) => house.name || house.id);
  const unknown = ids.filter((id) => !houses.some((house) => house.id === id));
  const names = [...known, ...unknown];
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} & ${names.at(-1)}`;
}

export function whichHouses(houses: readonly House[], ids: readonly string[]): string | null {
  if (houses.length <= 1 || ids.length === 0) return null;
  return ids.length === 1 ? `${houseName(houses, ids[0]!)} only` : houseNames(houses, ids);
}
