import { describe, expect, it } from 'vitest';
import { ocrScale, stretchLevels, TARGET_WIDTH } from '../prepareImage';

describe('scaling a screenshot for OCR', () => {
  it('grows a small phone screenshot to the width Tesseract reads well', () => {
    const scale = ocrScale(591, 1280);
    expect(Math.round(591 * scale)).toBe(TARGET_WIDTH);
  });

  it('leaves a picture that is already wide enough alone', () => {
    expect(ocrScale(2480, 3508)).toBe(1);
  });

  it('never grows a tiny picture more than four times', () => {
    expect(ocrScale(100, 100)).toBe(4);
  });

  it('keeps a long scrolling capture inside what a phone canvas can hold', () => {
    const scale = ocrScale(1080, 12_000);
    expect(1080 * scale * 12_000 * scale).toBeLessThanOrEqual(16_000_000 + 1);
  });
});

describe('stretching the levels', () => {
  const pixel = (r: number, g: number, b: number) => {
    const data = new Uint8ClampedArray([r, g, b, 255]);
    stretchLevels(data);
    return [...data];
  };

  it('pales the grey bars Mercury prints its totals on, and whitens the page', () => {
    expect(pixel(192, 192, 192)[0]).toBeGreaterThanOrEqual(220);
    expect(pixel(235, 235, 235)).toEqual([255, 255, 255, 255]);
  });

  it('turns dark text black', () => {
    expect(pixel(25, 25, 25)).toEqual([0, 0, 0, 255]);
  });

  it('greys out colour and leaves alpha alone', () => {
    const [r, g, b, a] = pixel(200, 60, 60);
    expect(r).toBe(g);
    expect(g).toBe(b);
    expect(a).toBe(255);
  });
});
