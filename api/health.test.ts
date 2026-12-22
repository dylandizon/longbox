import { describe, expect, it } from 'vitest';
import { buildHealthPayload } from './health';

describe('buildHealthPayload', () => {
  it('returns ok status and default source flags when optional env vars are unset', () => {
    const payload = buildHealthPayload({});

    expect(payload.status).toBe('ok');
    expect(() => new Date(payload.timestamp).toISOString()).not.toThrow();
    expect(payload.sources).toEqual({
      mangadex: true,
      metron: false,
      anilist: false,
    });
  });

  it('reflects configured Metron token and AniList feature flag', () => {
    const payload = buildHealthPayload({
      METRON_API_TOKEN: 'test-token',
      ENABLE_ANILIST: 'true',
    });

    expect(payload.sources).toEqual({
      mangadex: true,
      metron: true,
      anilist: true,
    });
  });
});
