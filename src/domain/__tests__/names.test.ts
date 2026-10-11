import { describe, expect, it } from 'vitest';
import { firstName } from '../names';

describe('firstName', () => {
  it('keeps only the first name of a full name', () => {
    expect(firstName({ displayName: 'Ruby Example', email: 'e@x' })).toBe('Ruby');
    expect(firstName({ displayName: 'Remy Example', email: 'a@x' })).toBe('Remy');
  });

  it('leaves a single name alone, and ignores stray spaces', () => {
    expect(firstName({ displayName: 'Wren', email: 'n@x' })).toBe('Wren');
    expect(firstName({ displayName: '  Wren  Example ', email: 'n@x' })).toBe('Wren');
  });

  it('falls back to the email when there is no name', () => {
    expect(firstName({ displayName: undefined, email: 'ivy@example.com' })).toBe('ivy@example.com');
    expect(firstName({ displayName: '   ', email: 'ivy@example.com' })).toBe('ivy@example.com');
  });
});
