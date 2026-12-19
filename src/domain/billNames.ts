/** What a household calls the bills the app reads, and their lines, in its own words. */

import type { BillNames, LineName } from './types';

function same(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

export function namesFor(all: readonly BillNames[] | undefined, reader: string): BillNames | undefined {
  return all?.find((names) => names.reader === reader);
}

export function billWordOf(all: readonly BillNames[] | undefined, reader: string, word: string): string {
  return namesFor(all, reader)?.bill?.trim() || word;
}

export function lineNameOf(all: readonly BillNames[] | undefined, reader: string, label: string): string {
  return namesFor(all, reader)?.lines?.find((line) => same(line.from, label))?.to.trim() || label;
}

function tidy(names: BillNames): BillNames | null {
  const bill = names.bill?.trim() || undefined;
  const lines = (names.lines ?? [])
    .map((line) => ({ from: line.from.trim(), to: line.to.trim() }))
    .filter((line) => line.from && line.to && !same(line.from, line.to));
  if (!bill && lines.length === 0) return null;
  return { reader: names.reader, ...(bill ? { bill } : {}), ...(lines.length ? { lines } : {}) };
}

export function withNames(all: readonly BillNames[] | undefined, next: BillNames): BillNames[] {
  const kept = (all ?? []).filter((names) => names.reader !== next.reader);
  const tidied = tidy(next);
  return tidied ? [...kept, tidied] : kept;
}

export function withBillWord(
  all: readonly BillNames[] | undefined,
  reader: string,
  word: string,
  billsOwnWord: string,
): BillNames[] {
  const current = namesFor(all, reader) ?? { reader };
  return withNames(all, { ...current, bill: same(word, billsOwnWord) ? undefined : word });
}

export function withLineName(
  all: readonly BillNames[] | undefined,
  reader: string,
  from: string,
  to: string,
): BillNames[] {
  const current = namesFor(all, reader) ?? { reader };
  const others: LineName[] = (current.lines ?? []).filter((line) => !same(line.from, from));
  return withNames(all, { ...current, lines: [...others, { from, to }] });
}

export function renamedWord(suggested: string, edited: string, word: string): string | undefined {
  if (!suggested.toLowerCase().startsWith(word.toLowerCase())) return undefined;
  const rest = suggested.slice(word.length).trim();
  const typed = edited.trim();
  if (!rest || !typed.toLowerCase().endsWith(rest.toLowerCase())) return undefined;
  const prefix = typed.slice(0, typed.length - rest.length).trim();
  return prefix && !same(prefix, word) ? prefix : undefined;
}

export function lineRenames(all: readonly BillNames[] | undefined): LineName[] {
  return (all ?? []).flatMap((names) => names.lines ?? []);
}
