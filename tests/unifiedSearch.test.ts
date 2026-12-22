import { describe, expect, it } from 'vitest';
import { isAniListEnabled } from '../api/_lib/adapters/anilist';
import { interleaveResults, parseTitleAndYear } from '../api/_lib/searchUtils';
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

  it('extracts trailing release year from title queries', () => {
    expect(parseTitleAndYear('Iron Man (1998)')).toEqual({ title: 'Iron Man', year: 1998 });
    expect(parseTitleAndYear('  Batman (2016) ')).toEqual({ title: 'Batman', year: 2016 });
    expect(parseTitleAndYear('Berserk')).toEqual({ title: 'Berserk', year: null });
    expect(parseTitleAndYear('2001')).toEqual({ title: '2001', year: null });
  });
});
