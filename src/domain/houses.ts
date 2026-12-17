/** Houses as people read them. */
import type { House, HouseholdData } from './types';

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

export function usesOfHouse(data: Pick<HouseholdData, 'rooms' | 'periods'>, id: string): { rooms: number; bills: number } {
  return {
    rooms: data.rooms.filter((room) => room.houseId === id).length,
    bills: data.periods.filter((period) => period.charges.some((charge) => charge.houseIds.includes(id))).length,
  };
}

export function cannotRemoveHouse(
  data: Pick<HouseholdData, 'houses' | 'rooms' | 'periods'>,
  id: string,
): string | null {
  if (data.houses.length <= 1) return 'The household needs at least one house.';
  const { rooms, bills } = usesOfHouse(data, id);
  if (rooms > 0) return `To remove it, move its ${rooms === 1 ? 'room' : `${rooms} rooms`} to another house first.`;
  if (bills > 0) return `It can't be removed while it is on ${bills === 1 ? 'a bill' : `${bills} bills`}: old bills never change.`;
  return null;
}

export function houseNameProblem(houses: readonly House[], name: string, id: string): string | null {
  const wanted = name.trim().toLowerCase();
  if (!wanted) return 'Give it a name.';
  const clash = houses.find((house) => house.id !== id && house.name.trim().toLowerCase() === wanted);
  return clash ? `There is a house ${clash.name} already.` : null;
}

export function withHouse(houses: readonly House[], house: House): House[] {
  const named = { ...house, name: house.name.trim() };
  return houses.some((h) => h.id === house.id) ? houses.map((h) => (h.id === house.id ? named : h)) : [...houses, named];
}
