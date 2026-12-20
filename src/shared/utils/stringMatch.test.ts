import { describe, expect, it } from 'vitest';
import stringMatch from './stringMatch';

describe('stringMatch', () => {
  it('matches answers case-insensitively by default', () => {
    expect(stringMatch.exact('United States', 'united states')).toBe(true);
    expect(stringMatch.contains('San Francisco', 'francisco')).toBe(true);
    expect(stringMatch.startsWith('Greenhouse', 'green')).toBe(true);
  });

  it('honors caseSensitive matching when requested', () => {
    expect(stringMatch.exact('Yes', 'yes', { caseSensitive: true })).toBe(
      false,
    );
  });

  it('counts shared prefixes after normalization', () => {
    expect(stringMatch.countMatchingStartCharacters('Workday', 'work')).toBe(4);
  });
});
