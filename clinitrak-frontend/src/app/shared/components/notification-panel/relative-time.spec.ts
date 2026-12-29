import { relativeTime } from './relative-time';

describe('relativeTime', () => {
  const now = new Date('2026-12-29T12:00:00');
  const ago = (ms: number) => new Date(now.getTime() - ms).toISOString();

  it('formate les durées en français', () => {
    expect(relativeTime(ago(10_000), now)).toBe('à l\'instant');
    expect(relativeTime(ago(5 * 60_000), now)).toBe('il y a 5 min');
    expect(relativeTime(ago(3 * 3_600_000), now)).toBe('il y a 3 h');
    expect(relativeTime(ago(30 * 3_600_000), now)).toBe('hier');
    expect(relativeTime(ago(4 * 86_400_000), now)).toBe('il y a 4 j');
  });

  it('lit une date serveur sans fuseau comme UTC', () => {
    expect(relativeTime('2026-12-29T11:55:00', new Date('2026-12-29T12:00:00Z'))).toBe('il y a 5 min');
    expect(relativeTime('2026-12-29T11:55:00+00:00', new Date('2026-12-29T12:00:00Z'))).toBe('il y a 5 min');
  });

  it('retombe sur la date courte au-delà d\'une semaine et sur vide si invalide', () => {
    expect(relativeTime(ago(20 * 86_400_000), now)).toMatch(/\d{2}\/\d{2}\/\d{2}/);
    expect(relativeTime('pas une date', now)).toBe('');
    expect(relativeTime(undefined, now)).toBe('');
  });
});
