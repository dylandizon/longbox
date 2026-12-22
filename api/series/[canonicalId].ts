import type { VercelRequest, VercelResponse } from '@vercel/node';
import type { SeriesDetailResponse } from '../../src/types/series.js';
import { mangaDexAdapter } from '../_lib/adapters/mangadex.js';
import { isMetronConfigured, metronAdapter } from '../_lib/adapters/metron.js';
import { getCachedSeries, setCachedSeries } from '../_lib/cache.js';
import { RateLimitError } from '../_lib/rateLimiter.js';

const CANONICAL_ID_REGEX = /^(mangadex|metron):([a-zA-Z0-9-]+)$/;

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }

  const rawId = Array.isArray(req.query.canonicalId)
    ? req.query.canonicalId[0]
    : req.query.canonicalId;

  if (!rawId) {
    res.status(400).json({ error: 'Missing series ID.' });
    return;
  }

  const canonicalId = decodeURIComponent(rawId).trim();
  const match = canonicalId.match(CANONICAL_ID_REGEX);
  if (!match) {
    res.status(400).json({ error: 'Invalid canonical series ID.' });
    return;
  }

  const [, source, sourceId] = match;
  const cached = await getCachedSeries(canonicalId);
  if (cached?.isFresh) {
    res.status(200).json({
      series: cached.series,
      cached: true,
      stale: false,
    } satisfies SeriesDetailResponse);
    return;
  }

  if (source === 'metron' && !isMetronConfigured()) {
    res.status(503).json({ error: 'Metron API credentials are not configured.' });
    return;
  }

  const adapter = source === 'metron' ? metronAdapter : mangaDexAdapter;

  try {
    const detail = await adapter.getSeriesDetail(sourceId);
    if (!detail) {
      res.status(404).json({ error: 'Series not found.' });
      return;
    }

    await setCachedSeries(detail);
    res.status(200).json({
      series: detail,
      cached: false,
      stale: false,
    } satisfies SeriesDetailResponse);
  } catch (error) {
    if (cached) {
      res.status(200).json({
        series: cached.series,
        cached: true,
        stale: true,
        warning: 'Showing cached data because upstream is temporarily unavailable.',
      } satisfies SeriesDetailResponse);
      return;
    }

    if (error instanceof RateLimitError) {
      res.setHeader('Retry-After', String(error.retryAfterSec));
      res.status(503).json({ error: error.message });
      return;
    }

    res.status(502).json({ error: 'Failed to load series from upstream.' });
  }
}
