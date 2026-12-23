import { createHash } from 'node:crypto';
import { Timestamp } from 'firebase-admin/firestore';
import type {
  PublicationStatus,
  SearchQueryParams,
  SearchResponse,
  SeriesDetail,
} from '../../src/types/series.js';
import { getAdminDb } from './firebaseAdmin.js';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const SEARCH_CACHE_TTL_MS = 15 * 60 * 1000;
export const SERIES_CACHE_VERSION = 2;

/** Returns application-level cache TTL in milliseconds based on publication status. */
export function getSeriesTtlMs(status: PublicationStatus): number {
  if (status === 'completed' || status === 'cancelled') {
    return 7 * DAY_MS;
  }
  if (status === 'hiatus') {
    return DAY_MS;
  }
  return 6 * HOUR_MS;
}

/** Computes a deterministic SHA-256 hash for normalized search parameters. */
export function hashSearchQuery(params: SearchQueryParams): string {
  const normalized = JSON.stringify({
    q: params.q.trim().toLowerCase(),
    type: params.type ?? null,
    origin: params.origin ?? null,
    status: params.status ?? null,
    page: params.page,
    limit: params.limit,
  });
  return createHash('sha256').update(normalized).digest('hex');
}

export async function getCachedSeries(
  canonicalId: string,
): Promise<{ series: SeriesDetail; isFresh: boolean } | null> {
  const db = getAdminDb();
  if (!db) return null;

  try {
    const snap = await db.collection('seriesCache').doc(canonicalId).get();
    if (!snap.exists) return null;

    const data = snap.data() as Record<string, unknown>;
    const expiresAt = data.expiresAt instanceof Timestamp ? data.expiresAt.toMillis() : 0;
    const latestReleaseDate =
      data.latestReleaseDate instanceof Timestamp
        ? data.latestReleaseDate.toDate().toISOString()
        : typeof data.latestReleaseDate === 'string'
          ? data.latestReleaseDate
          : null;

    const series: SeriesDetail = {
      canonicalId: String(data.canonicalId ?? canonicalId),
      source: data.source as SeriesDetail['source'],
      sourceId: String(data.sourceId ?? ''),
      title: String(data.title ?? ''),
      mediaType: data.mediaType as SeriesDetail['mediaType'],
      origin: data.origin as SeriesDetail['origin'],
      status: data.status as SeriesDetail['status'],
      unit: data.unit as SeriesDetail['unit'],
      startYear: typeof data.startYear === 'number' ? data.startYear : null,
      publisher: typeof data.publisher === 'string' ? data.publisher : null,
      coverUrl: typeof data.coverUrl === 'string' ? data.coverUrl : null,
      sourceUrl: String(data.sourceUrl ?? ''),
      altTitles: Array.isArray(data.altTitles) ? (data.altTitles as string[]) : [],
      description: typeof data.description === 'string' ? data.description : null,
      endYear: typeof data.endYear === 'number' ? data.endYear : null,
      authors: Array.isArray(data.authors) ? (data.authors as string[]) : [],
      tags: Array.isArray(data.tags) ? (data.tags as string[]) : [],
      externalIds:
        data.externalIds && typeof data.externalIds === 'object'
          ? (data.externalIds as Record<string, string>)
          : {},
      latestReleaseNumber:
        typeof data.latestReleaseNumber === 'number' ? data.latestReleaseNumber : null,
      latestReleaseLabel:
        typeof data.latestReleaseLabel === 'string' ? data.latestReleaseLabel : null,
      latestReleaseDate,
      recentReleases: Array.isArray(data.recentReleases)
        ? (data.recentReleases as SeriesDetail['recentReleases'])
        : [],
    };

    return {
      series,
      isFresh: data.cacheVersion === SERIES_CACHE_VERSION && Date.now() < expiresAt,
    };
  } catch {
    return null;
  }
}

export interface CachedCardMeta {
  coverUrl: string | null;
  status: PublicationStatus | null;
}

export async function getCachedCardMeta(
  canonicalIds: string[],
): Promise<Map<string, CachedCardMeta>> {
  const meta = new Map<string, CachedCardMeta>();
  const db = getAdminDb();
  if (!db || canonicalIds.length === 0) return meta;

  try {
    const refs = canonicalIds.map((id) => db.collection('seriesCache').doc(id));
    const snaps = await db.getAll(...refs);
    for (const snap of snaps) {
      if (!snap.exists) continue;
      const rawCover = snap.get('coverUrl');
      const rawStatus = snap.get('status');
      meta.set(snap.id, {
        coverUrl: typeof rawCover === 'string' && rawCover.trim() ? rawCover : null,
        status: typeof rawStatus === 'string' ? (rawStatus as PublicationStatus) : null,
      });
    }
  } catch {
    // Non-blocking metadata hydration
  }

  return meta;
}

export async function setCachedSeries(series: SeriesDetail): Promise<void> {
  const db = getAdminDb();
  if (!db) return;

  try {
    const nowMs = Date.now();
    const ttlMs = getSeriesTtlMs(series.status);
    await db
      .collection('seriesCache')
      .doc(series.canonicalId)
      .set({
        ...series,
        cacheVersion: SERIES_CACHE_VERSION,
        latestReleaseDate: series.latestReleaseDate
          ? Timestamp.fromDate(new Date(series.latestReleaseDate))
          : null,
        fetchedAt: Timestamp.fromMillis(nowMs),
        expiresAt: Timestamp.fromMillis(nowMs + ttlMs),
      });
  } catch {
    // Non-blocking cache write
  }
}

export async function getCachedSearch(queryHash: string): Promise<SearchResponse | null> {
  const db = getAdminDb();
  if (!db) return null;

  try {
    const snap = await db.collection('searchCache').doc(queryHash).get();
    if (!snap.exists) return null;

    const data = snap.data() as Record<string, unknown>;
    const expiresAt = data.expiresAt instanceof Timestamp ? data.expiresAt.toMillis() : 0;
    if (Date.now() >= expiresAt) return null;

    return {
      results: Array.isArray(data.results) ? (data.results as SearchResponse['results']) : [],
      partialErrors: Array.isArray(data.partialErrors)
        ? (data.partialErrors as SearchResponse['partialErrors'])
        : [],
      page: typeof data.page === 'number' ? data.page : 1,
      hasMore: Boolean(data.hasMore),
      cached: true,
    };
  } catch {
    return null;
  }
}

export async function setCachedSearch(
  queryHash: string,
  payload: Omit<SearchResponse, 'cached'>,
): Promise<void> {
  const db = getAdminDb();
  if (!db) return;

  try {
    const nowMs = Date.now();
    await db
      .collection('searchCache')
      .doc(queryHash)
      .set({
        queryHash,
        ...payload,
        fetchedAt: Timestamp.fromMillis(nowMs),
        expiresAt: Timestamp.fromMillis(nowMs + SEARCH_CACHE_TTL_MS),
      });
  } catch {
    // Non-blocking cache write
  }
}
