import type { SeriesCard } from '../../src/types/series.js';

/** Extracts an optional trailing "(YYYY)" release year from a search query. */
export function parseTitleAndYear(rawQuery: string): { title: string; year: number | null } {
  const trimmed = rawQuery.trim();
  const match = trimmed.match(/^(.*?)\s*\((\d{4})\)\s*$/);
  if (match) {
    const title = match[1].trim();
    const year = Number(match[2]);
    if (title.length >= 2 && year >= 1900 && year <= 2100) {
      return { title, year };
    }
  }
  return { title: trimmed, year: null };
}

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
