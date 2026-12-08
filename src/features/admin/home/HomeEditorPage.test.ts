import { describe, expect, it } from 'vitest';
import { sectionStatus, slugify } from './HomeEditorPage.helpers';

const NOW = Date.parse('2026-12-01T05:00:00Z');
const day = 86_400_000;

describe('sectionStatus', () => {
  it('reads off, live, scheduled and ended', () => {
    expect(sectionStatus({ active: false, startsAt: null, endsAt: null }, NOW).label).toBe('Off');
    expect(sectionStatus({ active: true, startsAt: null, endsAt: null }, NOW)).toEqual({ label: 'Live', tone: 'good' });
    expect(sectionStatus({ active: true, startsAt: new Date(NOW + day).toISOString(), endsAt: null }, NOW).label).toMatch(/^Starts /);
    expect(sectionStatus({ active: true, startsAt: null, endsAt: new Date(NOW - day).toISOString() }, NOW).label).toBe('Ended');
    expect(sectionStatus({ active: true, startsAt: null, endsAt: new Date(NOW + day).toISOString() }, NOW).label).toMatch(/^Live until /);
  });
});

describe('slugify', () => {
  it('makes a web address from a name', () => {
    expect(slugify('Match Day: Boots & Kits!')).toBe('match-day-boots-kits');
    expect(slugify('Café')).toBe('cafe');
  });
});
