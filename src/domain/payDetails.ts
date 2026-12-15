/** Finds the bank account number in "how to pay" text. */

export type PayDetailPart =
  | { kind: 'text'; text: string }
  | { kind: 'account'; text: string; copy: string };

const ACCOUNT =
  /(?<!\d)(?:(\d{2})[- ](\d{4})[- ](\d{5,8})[- ](\d{2,3})|(\d{2})(\d{4})(\d{7})(\d{2,3}))(?!\d)/g;

export function splitPayDetails(text: string): PayDetailPart[] {
  const parts: PayDetailPart[] = [];
  let from = 0;
  for (const match of text.matchAll(ACCOUNT)) {
    const start = match.index;
    if (start > from) parts.push({ kind: 'text', text: text.slice(from, start) });
    const pieces = match.slice(1).filter((piece): piece is string => piece !== undefined);
    parts.push({ kind: 'account', text: match[0], copy: pieces.join('-') });
    from = start + match[0].length;
  }
  if (from < text.length) parts.push({ kind: 'text', text: text.slice(from) });
  return parts;
}
