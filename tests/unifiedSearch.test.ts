import { describe, expect, it } from 'vitest';
import { isAniListEnabled } from '../api/_lib/adapters/anilist';
import { interleaveResults } from '../api/_lib/searchUtils';
import type { SeriesCard } from '../src/types/series';

function makeCard(canonicalId: string, source: 'mangadex' | 'metron'): SeriesCard {
  return {
    canonicalId,
    source,
    sourceId: canonicalId,
    title: canonicalId,
    mediaType: source === 'metron' ? 'comic' : 'manga',
    origin: 'unknown',
    status: 'ongoing',
    unit: source === 'metron' ? 'issue' : 'chapter',
    startYear: null,
    publisher: null,
    coverUrl: null,
    sourceUrl: 'https://example.com',
  };
}

describe('unified search utilities', () => {
  it('interleaves results evenly across sources', () => {
    const md = [makeCard('md:1', 'mangadex'), makeCard('md:2', 'mangadex')];
    const metron = [makeCard('mt:1', 'metron')];

    expect(interleaveResults([md, metron]).map((c) => c.canonicalId)).toEqual([
      'md:1',
      'mt:1',
      'md:2',
    ]);
  });

  it('keeps AniList disabled by default', () => {
    expect(isAniListEnabled({})).toBe(false);
    expect(isAniListEnabled({ ENABLE_ANILIST: 'false' })).toBe(false);
    expect(isAniListEnabled({ ENABLE_ANILIST: 'true' })).toBe(true);
  });
});
