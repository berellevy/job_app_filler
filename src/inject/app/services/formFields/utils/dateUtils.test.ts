import { describe, expect, it } from 'vitest';
import { dateCompare } from './dateUtils';

describe('dateCompare', () => {
  it('compares date parts and rejects incomplete values', () => {
    expect(dateCompare(['12', '20', '2026'], ['12', '20', '2026'])).toBe(true);
    expect(dateCompare(['12', '20'], ['12', '20', '2026'])).toBe(false);
    expect(dateCompare(null, ['12'])).toBe(false);
  });
});
