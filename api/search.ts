import type { VercelRequest, VercelResponse } from '@vercel/node';
import type {
  MediaType,
  OriginCountry,
  PublicationStatus,
  SearchQueryParams,
  SearchResponse,
  SeriesCard,
  SourceAdapter,
  SourceError,
} from '../src/types/series.js';
import { mangaDexAdapter } from './_lib/adapters/mangadex.js';
import { isMetronConfigured, metronAdapter } from './_lib/adapters/metron.js';
import { getCachedCardMeta, getCachedSearch, hashSearchQuery, setCachedSearch } from './_lib/cache.js';
import { RateLimitError } from './_lib/rateLimiter.js';
import { interleaveResults } from './_lib/searchUtils.js';

const VALID_TYPES = new Set<MediaType>(['manga', 'manhwa', 'manhua', 'comic', 'unknown']);
const VALID_ORIGINS = new Set<OriginCountry>([
  'jp',
  'kr',
  'cn',
  'tw',
  'us',
  'uk',
  'other',
  'unknown',
]);
const VALID_STATUSES = new Set<PublicationStatus>([
  'ongoing',
  'completed',
  'hiatus',
  'cancelled',
  'unknown',
]);

function queryString(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? '' : value ?? '';
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }

  const q = queryString(req.query.q).trim();
  if (q.length < 2 || q.length > 120) {
    res.status(400).json({ error: 'Query parameter "q" must be between 2 and 120 characters.' });
    return;
  }

  const rawType = queryString(req.query.type).trim();
  const rawOrigin = queryString(req.query.origin).trim();
  const rawStatus = queryString(req.query.status).trim();
  const rawPage = Number(queryString(req.query.page) || '1');
  const rawLimit = Number(queryString(req.query.limit) || '20');

  const type = rawType && VALID_TYPES.has(rawType as MediaType) ? (rawType as MediaType) : undefined;
  const origin =
    rawOrigin && VALID_ORIGINS.has(rawOrigin as OriginCountry)
      ? (rawOrigin as OriginCountry)
      : undefined;
  const status =
    rawStatus && VALID_STATUSES.has(rawStatus as PublicationStatus)
      ? (rawStatus as PublicationStatus)
      : undefined;

  const page = Number.isInteger(rawPage) && rawPage >= 1 ? rawPage : 1;
  const limit = Number.isInteger(rawLimit) && rawLimit >= 1 && rawLimit <= 25 ? rawLimit : 20;

  const params: SearchQueryParams = { q, type, origin, status, page, limit };
  const queryHash = hashSearchQuery(params);

  const cached = await getCachedSearch(queryHash);
  if (cached) {
    res.status(200).json(cached);
    return;
  }

  const adapters: SourceAdapter[] = [];
  if (type !== 'comic' && origin !== 'us' && origin !== 'uk') {
    adapters.push(mangaDexAdapter);
  }
  if (
    isMetronConfigured() &&
    (!type || type === 'comic') &&
    (!origin || origin === 'us' || origin === 'uk' || origin === 'unknown')
  ) {
    adapters.push(metronAdapter);
  }

  const settled = await Promise.allSettled(adapters.map((adapter) => adapter.search(params)));

  const resultGroups: SeriesCard[][] = [];
  const partialErrors: SourceError[] = [];
  let hasMore = false;

  settled.forEach((outcome, index) => {
    const adapter = adapters[index];
    if (outcome.status === 'fulfilled') {
      resultGroups.push(outcome.value.results);
      if (outcome.value.hasMore) hasMore = true;
    } else {
      const err = outcome.reason;
      console.error(`[search] ${adapter.name} failed:`, err);
      if (err instanceof RateLimitError) {
        partialErrors.push({
          source: adapter.name,
          code: 'RATE_LIMITED',
          message: `${adapter.name} rate limit reached. Try again in ${err.retryAfterSec}s.`,
          retryAfterSec: err.retryAfterSec,
        });
      } else {
        partialErrors.push({
          source: adapter.name,
          code: 'UPSTREAM_ERROR',
          message: `${adapter.name} search is temporarily unavailable.`,
        });
      }
    }
  });

  let results = interleaveResults(resultGroups);

  const needsHydrationIds = results
    .filter((item) => !item.coverUrl || item.status === 'unknown')
    .map((item) => item.canonicalId);
  if (needsHydrationIds.length > 0) {
    const cachedMeta = await getCachedCardMeta(needsHydrationIds);
    if (cachedMeta.size > 0) {
      results = results.map((item) => {
        const meta = cachedMeta.get(item.canonicalId);
        if (!meta) return item;
        return {
          ...item,
          coverUrl: item.coverUrl ?? meta.coverUrl,
          status:
            item.status === 'unknown' && meta.status && meta.status !== 'unknown'
              ? meta.status
              : item.status,
        };
      });
    }
  }

  if (type) results = results.filter((item) => item.mediaType === type);
  if (origin) results = results.filter((item) => item.origin === origin);
  if (status) results = results.filter((item) => item.status === status);

  const payload: Omit<SearchResponse, 'cached'> = {
    results,
    partialErrors,
    page,
    hasMore,
  };

  if (partialErrors.length === 0) {
    await setCachedSearch(queryHash, payload);
  }

  res.status(200).json({ ...payload, cached: false } satisfies SearchResponse);
}
