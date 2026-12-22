import type { SourceAdapter } from '../../../src/types/series.js';

/** AniList remains strictly disabled until written permission is confirmed. */
export function isAniListEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.ENABLE_ANILIST === 'true';
}

export const aniListAdapter: SourceAdapter = {
  name: 'anilist',

  async search() {
    throw new Error('AniList adapter is disabled pending written ToS permission.');
  },

  async getSeriesDetail() {
    throw new Error('AniList adapter is disabled pending written ToS permission.');
  },
};
