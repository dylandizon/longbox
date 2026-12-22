import { describe, expect, it } from 'vitest';
import { getSeriesTtlMs, hashSearchQuery } from '../api/_lib/cache';

describe('cache helpers', () => {
  it('assigns shorter TTL to ongoing/unknown series than completed', () => {
    const ongoing = getSeriesTtlMs('ongoing');
    const unknown = getSeriesTtlMs('unknown');
    const hiatus = getSeriesTtlMs('hiatus');
    const completed = getSeriesTtlMs('completed');
    const cancelled = getSeriesTtlMs('cancelled');

    expect(ongoing).toBe(6 * 60 * 60 * 1000);
    expect(unknown).toBe(ongoing);
    expect(hiatus).toBe(24 * 60 * 60 * 1000);
    expect(completed).toBe(7 * 24 * 60 * 60 * 1000);
    expect(cancelled).toBe(completed);
  });

  it('produces deterministic search query hashes regardless of casing or padding', () => {
    const a = hashSearchQuery({ q: '  Berserk ', page: 1, limit: 20 });
    const b = hashSearchQuery({ q: 'berserk', page: 1, limit: 20 });
    const c = hashSearchQuery({ q: 'berserk', type: 'manga', page: 1, limit: 20 });

    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });
});
