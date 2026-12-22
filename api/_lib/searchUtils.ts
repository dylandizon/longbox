import type { SeriesCard } from '../../src/types/series.js';

/** Interleaves results across sources so one source does not bury the other. */
export function interleaveResults(groups: SeriesCard[][]): SeriesCard[] {
  const maxLen = groups.reduce((max, group) => Math.max(max, group.length), 0);
  const merged: SeriesCard[] = [];

  for (let i = 0; i < maxLen; i++) {
    for (const group of groups) {
      const item = group[i];
      if (item) {
        merged.push(item);
      }
    }
  }

  return merged;
}
