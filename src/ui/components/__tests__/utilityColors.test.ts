import { describe, expect, it } from 'vitest';
import { utilityColor } from '../utilityColors';

describe('utilityColor', () => {
  it('gives a router line the same colour by any name', () => {
    expect(utilityColor('eero device')).toBe('#4a3aa7');
    expect(utilityColor('Router')).toBe('#4a3aa7');
    expect(utilityColor('Modem rental')).toBe('#4a3aa7');
  });

  it('keeps electricity, water and broadband apart', () => {
    expect(utilityColor('Electricity')).toBe('#eda100');
    expect(utilityColor('Water')).toBe('#2a78d6');
    expect(utilityColor('Broadband')).toBe('#1baf7a');
  });
});
