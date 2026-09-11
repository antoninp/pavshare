import { describe, expect, it } from 'vitest';
import {
  CHUNK_CHARS,
  checkSize,
  decodeBase64,
  encodeBase64,
  humanSize,
  splitChunks,
} from '../fileChunks';

function bytes(length: number, seed = 7): Uint8Array {
  const out = new Uint8Array(length);
  for (let i = 0; i < length; i++) out[i] = (i * seed + 13) % 256;
  return out;
}

describe('base64 round trip', () => {
  it('returns exactly what went in, including every byte value', () => {
    const original = bytes(256, 1);
    expect(decodeBase64(encodeBase64(original))).toEqual(original);
  });

  it('survives a file big enough to break a naive fromCharCode', () => {
    const original = bytes(300_000);
    const restored = decodeBase64(encodeBase64(original));
    expect(restored.length).toBe(original.length);
    expect(restored).toEqual(original);
  });

  it('handles an empty file', () => {
    expect(encodeBase64(new Uint8Array(0))).toBe('');
    expect(decodeBase64('')).toEqual(new Uint8Array(0));
  });
});

describe('splitChunks', () => {
  it('keeps every chunk inside the document limit and rejoins exactly', () => {
    const base64 = encodeBase64(bytes(CHUNK_CHARS * 2));
    const parts = splitChunks(base64);
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.every((p) => p.length <= CHUNK_CHARS)).toBe(true);
    expect(parts.join('')).toBe(base64);
  });

  it('always produces at least one chunk', () => {
    expect(splitChunks('')).toEqual(['']);
  });
});

describe('size limits', () => {
  it('reads sizes the way a person would', () => {
    expect(humanSize(512)).toBe('512 B');
    expect(humanSize(2048)).toBe('2 KB');
    expect(humanSize(3 * 1024 * 1024)).toBe('3.0 MB');
  });

  it('refuses an oversized file by name, and allows a normal bill', () => {
    expect(() => checkSize('scan.png', 40 * 1024 * 1024)).toThrow(/scan\.png is 40\.0 MB/);
    expect(() => checkSize('bill.pdf', 250 * 1024)).not.toThrow();
  });
});
