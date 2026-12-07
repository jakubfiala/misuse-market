import { describe, expect, it } from 'vitest';
import { initialsFor } from './TopNav';

describe('initialsFor', () => {
  it('takes up to two initials from the display name', () => {
    expect(initialsFor('Lucky Duck')).toBe('LD');
    expect(initialsFor('  anna   maria  von trapp ')).toBe('AM');
    expect(initialsFor('guest0001')).toBe('G');
  });

  it('keeps emoji and accented letters whole, and never returns empty', () => {
    expect(initialsFor('🦄 Rider')).toBe('🦄R');
    expect(initialsFor('éva')).toBe('É');
    expect(initialsFor('   ')).toBe('?');
  });
});
