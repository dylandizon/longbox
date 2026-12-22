import { describe, expect, it } from 'vitest';
import {
  applyOptimisticIncrement,
  formatProgress,
  hasNewRelease,
  nextIncrementProgress,
  type LibraryEntry,
} from '../src/types/library';

const BASE_ENTRY: LibraryEntry = {
  canonicalId: 'mangadex:1',
  source: 'mangadex',
  libraryStatus: 'reading',
  progress: 12,
  progressLabel: null,
  unit: 'chapter',
  title: 'Berserk',
  coverUrl: null,
  mediaType: 'manga',
  origin: 'jp',
  publicationStatus: 'ongoing',
  latestReleaseNumber: 15,
  latestReleaseLabel: '15',
  latestReleaseDate: null,
  lastReadAt: null,
  addedAt: null,
  updatedAt: null,
};

describe('library helpers', () => {
  it('computes next integer progress cleanly', () => {
    expect(nextIncrementProgress(0)).toBe(1);
    expect(nextIncrementProgress(12)).toBe(13);
    expect(nextIncrementProgress(12.5)).toBe(13);
  });

  it('applies optimistic increment only to the target entry', () => {
    const second: LibraryEntry = { ...BASE_ENTRY, canonicalId: 'mangadex:2', progress: 5 };
    const updated = applyOptimisticIncrement([BASE_ENTRY, second], 'mangadex:1');

    expect(updated[0]?.progress).toBe(13);
    expect(updated[0]?.progressLabel).toBeNull();
    expect(updated[1]?.progress).toBe(5);
  });

  it('detects new releases only for Reading series behind latestReleaseNumber', () => {
    expect(hasNewRelease(BASE_ENTRY)).toBe(true);
    expect(hasNewRelease({ ...BASE_ENTRY, progress: 15 })).toBe(false);
    expect(hasNewRelease({ ...BASE_ENTRY, libraryStatus: 'on_hold' })).toBe(false);
    expect(hasNewRelease({ ...BASE_ENTRY, latestReleaseNumber: null })).toBe(false);
  });

  it('formats chapter and issue progress', () => {
    expect(formatProgress('chapter', 12)).toBe('Ch. 12');
    expect(formatProgress('issue', 4, 'Annual 1')).toBe('#Annual 1');
  });
});
