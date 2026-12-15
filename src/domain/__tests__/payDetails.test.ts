import { describe, expect, it } from 'vitest';
import { splitPayDetails } from '../payDetails';

const accounts = (text: string) =>
  splitPayDetails(text)
    .filter((part) => part.kind === 'account')
    .map((part) => (part.kind === 'account' ? part.copy : ''));

describe('splitPayDetails', () => {
  it('picks the account out of a name and a reference', () => {
    expect(splitPayDetails('P Shah, 12-3456-0012345-00. Put your name as the reference.')).toEqual([
      { kind: 'text', text: 'P Shah, ' },
      { kind: 'account', text: '12-3456-0012345-00', copy: '12-3456-0012345-00' },
      { kind: 'text', text: '. Put your name as the reference.' },
    ]);
  });

  it('leaves text with no account as it is, so there is nothing to copy', () => {
    expect(splitPayDetails('Ask Ruby for the details.')).toEqual([
      { kind: 'text', text: 'Ask Ruby for the details.' },
    ]);
  });

  it('copies an account written with spaces or run together with dashes, as banks show it', () => {
    expect(accounts('Account 12 3456 0012345 00')).toEqual(['12-3456-0012345-00']);
    expect(accounts('123456001234500')).toEqual(['12-3456-0012345-00']);
    expect(accounts('38-9000-0098765-001')).toEqual(['38-9000-0098765-001']);
  });

  it('keeps the account as typed on screen, line breaks and all around it', () => {
    const parts = splitPayDetails('K Morgan\n38 9000 0098765 00\nRef: your room');
    expect(parts.map((part) => part.text).join('')).toBe('K Morgan\n38 9000 0098765 00\nRef: your room');
  });

  it('finds each account when there are two', () => {
    expect(accounts('ANZ 01-0123-0456789-00 or Kiwibank 38-9000-0098765-00')).toEqual([
      '01-0123-0456789-00',
      '38-9000-0098765-00',
    ]);
  });

  it('does not take a phone number, a date or an amount for an account', () => {
    expect(accounts('Text 021 123 4567 if stuck. Due 20-12-2026, $50.19')).toEqual([]);
    expect(accounts('12345600123450099')).toEqual([]);
  });
});
