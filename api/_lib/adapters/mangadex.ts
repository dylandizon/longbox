import type {
  MediaType,
  OriginCountry,
  PublicationStatus,
  ReleaseSummary,
  ScanlationGroup,
  SearchQueryParams,
  SeriesCard,
  SeriesDetail,
  SourceAdapter,
} from '../../../src/types/series.js';
import { fetchWithRetry } from '../rateLimiter.js';
import { parseTitleAndYear } from '../searchUtils.js';

export const MANGADEX_API_BASE = 'https://api.mangadex.org';
export const MANGADEX_USER_AGENT = 'Longbox/1.0 (+https://longbox.vercel.app)';

export interface MangaDexRelationship {
  id: string;
  type: string;
  attributes?: Record<string, unknown>;
}

export interface MangaDexMangaResource {
  id: string;
  type: 'manga';
  attributes: {
    title?: Record<string, string>;
    altTitles?: Array<Record<string, string>>;
    description?: Record<string, string>;
    originalLanguage?: string | null;
    lastChapter?: string | null;
    status?: string | null;
    year?: number | null;
    links?: unknown;
    tags?: Array<{ attributes?: { name?: Record<string, string> } }>;
  };
  relationships?: MangaDexRelationship[];
}

export interface MangaDexChapterResource {
  id: string;
  type: 'chapter';
  attributes: {
    volume?: string | null;
    chapter?: string | null;
    title?: string | null;
    translatedLanguage?: string | null;
    externalUrl?: string | null;
    publishAt?: string | null;
    readableAt?: string | null;
  };
  relationships?: MangaDexRelationship[];
}

export interface MangaDexCoverResource {
  id: string;
  type: 'cover_art';
  attributes: {
    volume?: string | null;
    fileName?: string | null;
  };
  relationships?: MangaDexRelationship[];
}

function pickLocalizedText(map: Record<string, string> | undefined): string | null {
  if (!map || typeof map !== 'object') return null;
  if (typeof map.en === 'string' && map.en.trim()) return map.en.trim();
  const first = Object.values(map).find((v) => typeof v === 'string' && v.trim().length > 0);
  return first ? first.trim() : null;
}

export function mapMangaDexMediaType(lang: string | null | undefined): MediaType {
  switch (lang?.toLowerCase()) {
    case 'ja':
      return 'manga';
    case 'ko':
      return 'manhwa';
    case 'zh':
    case 'zh-hk':
    case 'zh-ro':
      return 'manhua';
    default:
      return 'unknown';
  }
}

export function mapMangaDexOrigin(lang: string | null | undefined): OriginCountry {
  switch (lang?.toLowerCase()) {
    case 'ja':
      return 'jp';
    case 'ko':
      return 'kr';
    case 'zh':
    case 'zh-hk':
    case 'zh-ro':
      return 'cn';
    default:
      return lang ? 'other' : 'unknown';
  }
}

export function mapMangaDexStatus(status: string | null | undefined): PublicationStatus {
  switch (status?.toLowerCase()) {
    case 'ongoing':
      return 'ongoing';
    case 'completed':
      return 'completed';
    case 'hiatus':
      return 'hiatus';
    case 'cancelled':
      return 'cancelled';
    default:
      return 'unknown';
  }
}

/** Defensively normalizes MangaDex links (which can serialize as [] when empty). */
export function normalizeMangaDexLinks(links: unknown): Record<string, string> {
  if (!links || Array.isArray(links) || typeof links !== 'object') {
    return {};
  }
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(links)) {
    if (typeof value === 'string' && value.trim()) {
      result[key] = value.trim();
    } else if (typeof value === 'number') {
      result[key] = String(value);
    }
  }
  return result;
}

/** Parses alphanumeric chapter/issue strings into a numeric value when possible. */
export function parseReleaseNumber(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const direct = Number(trimmed);
  if (Number.isFinite(direct)) return direct;
  const match = trimmed.match(/(\d+(?:\.\d+)?)/);
  if (!match) return null;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) ? parsed : null;
}

function buildProxiedCoverUrl(
  mangaId: string,
  relationships: MangaDexRelationship[] | undefined,
  size: '256' | '512',
): string | null {
  const coverRel = relationships?.find((rel) => rel.type === 'cover_art');
  const fileName = coverRel?.attributes?.fileName;
  if (typeof fileName !== 'string' || !fileName.trim()) {
    return null;
  }
  return `/api/cover/mangadex/${encodeURIComponent(mangaId)}/${encodeURIComponent(fileName)}?size=${size}`;
}

export function normalizeMangaDexCard(manga: MangaDexMangaResource): SeriesCard {
  const title = pickLocalizedText(manga.attributes.title) ?? 'Untitled Series';
  const lang = manga.attributes.originalLanguage;

  return {
    canonicalId: `mangadex:${manga.id}`,
    source: 'mangadex',
    sourceId: manga.id,
    title,
    mediaType: mapMangaDexMediaType(lang),
    origin: mapMangaDexOrigin(lang),
    status: mapMangaDexStatus(manga.attributes.status),
    unit: 'chapter',
    startYear: typeof manga.attributes.year === 'number' ? manga.attributes.year : null,
    publisher: null,
    coverUrl: buildProxiedCoverUrl(manga.id, manga.relationships, '256'),
    sourceUrl: `https://mangadex.org/title/${manga.id}`,
  };
}

function normalizeChapter(chapter: MangaDexChapterResource): ReleaseSummary {
  const rawLabel = chapter.attributes.chapter ?? null;
  const groups: ScanlationGroup[] = (chapter.relationships ?? [])
    .filter((rel) => rel.type === 'scanlation_group')
    .map((rel) => ({
      id: rel.id,
      name: typeof rel.attributes?.name === 'string' ? rel.attributes.name : 'Unknown Group',
    }));

  return {
    id: chapter.id,
    number: parseReleaseNumber(rawLabel),
    label: rawLabel,
    title: chapter.attributes.title?.trim() || null,
    publishedAt: chapter.attributes.readableAt ?? chapter.attributes.publishAt ?? null,
    language: chapter.attributes.translatedLanguage ?? null,
    scanlationGroups: groups,
    externalUrl: chapter.attributes.externalUrl ?? null,
  };
}

export function normalizeMangaDexDetail(
  manga: MangaDexMangaResource,
  chapters: MangaDexChapterResource[],
): SeriesDetail {
  const card = normalizeMangaDexCard(manga);
  const altTitlesSet = new Set<string>();
  for (const entry of manga.attributes.altTitles ?? []) {
    for (const val of Object.values(entry)) {
      if (typeof val === 'string' && val.trim() && val.trim() !== card.title) {
        altTitlesSet.add(val.trim());
      }
    }
  }

  const authorsSet = new Set<string>();
  for (const rel of manga.relationships ?? []) {
    if ((rel.type === 'author' || rel.type === 'artist') && typeof rel.attributes?.name === 'string') {
      authorsSet.add(rel.attributes.name.trim());
    }
  }

  const tags: string[] = [];
  for (const tag of manga.attributes.tags ?? []) {
    const name = pickLocalizedText(tag.attributes?.name);
    if (name) tags.push(name);
  }

  const recentReleases = chapters.map(normalizeChapter);
  let bestFeedRelease: ReleaseSummary | null = null;
  for (const rel of recentReleases) {
    if (rel.number !== null && (bestFeedRelease === null || rel.number > (bestFeedRelease.number ?? -1))) {
      bestFeedRelease = rel;
    }
  }

  const lastChapterNum = parseReleaseNumber(manga.attributes.lastChapter);
  const preferLastChapter =
    lastChapterNum !== null &&
    (bestFeedRelease === null || lastChapterNum > (bestFeedRelease.number ?? -1));

  const latestReleaseNumber = preferLastChapter
    ? lastChapterNum
    : (bestFeedRelease?.number ?? null);
  const latestReleaseLabel = preferLastChapter
    ? (manga.attributes.lastChapter?.trim() ?? String(lastChapterNum))
    : (bestFeedRelease?.label ?? recentReleases[0]?.label ?? null);
  const latestReleaseDate = bestFeedRelease?.publishedAt ?? recentReleases[0]?.publishedAt ?? null;

  return {
    ...card,
    coverUrl: buildProxiedCoverUrl(manga.id, manga.relationships, '512'),
    altTitles: Array.from(altTitlesSet).slice(0, 6),
    description: pickLocalizedText(manga.attributes.description),
    endYear: null,
    authors: Array.from(authorsSet),
    tags: tags.slice(0, 10),
    externalIds: normalizeMangaDexLinks(manga.attributes.links),
    latestReleaseNumber,
    latestReleaseLabel,
    latestReleaseDate,
    recentReleases,
  };
}

function getLanguageFilter(params: SearchQueryParams): string[] {
  const langs = new Set<string>();
  if (params.type === 'manga' || params.origin === 'jp') langs.add('ja');
  if (params.type === 'manhwa' || params.origin === 'kr') langs.add('ko');
  if (params.type === 'manhua' || params.origin === 'cn') {
    langs.add('zh');
    langs.add('zh-hk');
  }
  return Array.from(langs);
}

const mangadexHeaders = {
  'User-Agent': MANGADEX_USER_AGENT,
  Accept: 'application/json',
};

function coverVolumeScore(raw: string | null | undefined): number {
  if (!raw) return Number.MAX_SAFE_INTEGER;
  const trimmed = raw.trim();
  if (trimmed === '1') return 0;
  const num = Number(trimmed);
  if (Number.isFinite(num) && num > 0) return num;
  return Number.MAX_SAFE_INTEGER - 1;
}

/** Picks the Volume 1 (or earliest positive volume) cover fileName per mangaId. */
export function pickFirstVolumeCovers(covers: MangaDexCoverResource[]): Map<string, string> {
  const best = new Map<string, { fileName: string; score: number }>();

  for (const cover of covers) {
    const fileName = cover.attributes.fileName?.trim();
    const mangaId = cover.relationships?.find((rel) => rel.type === 'manga')?.id;
    if (!fileName || !mangaId) continue;

    const score = coverVolumeScore(cover.attributes.volume);
    const existing = best.get(mangaId);
    if (!existing || score < existing.score) {
      best.set(mangaId, { fileName, score });
    }
  }

  const result = new Map<string, string>();
  for (const [mangaId, entry] of best) {
    result.set(mangaId, entry.fileName);
  }
  return result;
}

async function fetchFirstVolumeCovers(mangaIds: string[]): Promise<Map<string, string>> {
  if (mangaIds.length === 0) return new Map();

  try {
    const coverUrl = new URL(`${MANGADEX_API_BASE}/cover`);
    for (const id of mangaIds.slice(0, 25)) {
      coverUrl.searchParams.append('manga[]', id);
    }
    coverUrl.searchParams.set('order[volume]', 'asc');
    coverUrl.searchParams.set('limit', '100');

    const res = await fetchWithRetry(
      'mangadex',
      coverUrl.toString(),
      { headers: mangadexHeaders },
      { maxRetries: 0 },
    );
    if (!res.ok) return new Map();

    const json = (await res.json().catch(() => null)) as {
      data?: MangaDexCoverResource[];
    } | null;
    if (!Array.isArray(json?.data)) return new Map();

    return pickFirstVolumeCovers(json.data);
  } catch {
    return new Map();
  }
}

export const mangaDexAdapter: SourceAdapter = {
  name: 'mangadex',

  async search(params: SearchQueryParams) {
    const { title, year } = parseTitleAndYear(params.q);
    const url = new URL(`${MANGADEX_API_BASE}/manga`);
    url.searchParams.set('title', title);
    if (year !== null) {
      url.searchParams.set('year', String(year));
    }
    url.searchParams.set('limit', String(params.limit));
    url.searchParams.set('offset', String((params.page - 1) * params.limit));
    url.searchParams.append('includes[]', 'cover_art');
    url.searchParams.append('contentRating[]', 'safe');
    url.searchParams.append('contentRating[]', 'suggestive');
    url.searchParams.set('order[relevance]', 'desc');

    for (const lang of getLanguageFilter(params)) {
      url.searchParams.append('originalLanguage[]', lang);
    }

    if (params.status) {
      url.searchParams.append('status[]', params.status);
    }

    const res = await fetchWithRetry('mangadex', url.toString(), { headers: mangadexHeaders });
    if (!res.ok) {
      throw new Error(`MangaDex search failed with status ${res.status}`);
    }

    const json = (await res.json()) as {
      data?: MangaDexMangaResource[];
      total?: number;
      offset?: number;
      limit?: number;
    };

    const items = Array.isArray(json.data) ? json.data : [];
    const firstCovers = await fetchFirstVolumeCovers(items.map((m) => m.id));
    const results = items.map((item) => {
      const card = normalizeMangaDexCard(item);
      const firstFile = firstCovers.get(item.id);
      return firstFile
        ? {
            ...card,
            coverUrl: `/api/cover/mangadex/${encodeURIComponent(item.id)}/${encodeURIComponent(firstFile)}?size=256`,
          }
        : card;
    });
    const total = typeof json.total === 'number' ? json.total : results.length;
    const hasMore = (params.page * params.limit) < total;

    return { results, hasMore };
  },

  async getSeriesDetail(sourceId: string) {
    const mangaUrl = new URL(`${MANGADEX_API_BASE}/manga/${encodeURIComponent(sourceId)}`);
    mangaUrl.searchParams.append('includes[]', 'cover_art');
    mangaUrl.searchParams.append('includes[]', 'author');
    mangaUrl.searchParams.append('includes[]', 'artist');

    const mangaRes = await fetchWithRetry('mangadex', mangaUrl.toString(), {
      headers: mangadexHeaders,
    });

    if (mangaRes.status === 404) {
      return null;
    }
    if (!mangaRes.ok) {
      throw new Error(`MangaDex detail failed with status ${mangaRes.status}`);
    }

    const mangaJson = (await mangaRes.json()) as { data?: MangaDexMangaResource };
    if (!mangaJson.data) return null;

    const feedUrl = new URL(`${MANGADEX_API_BASE}/manga/${encodeURIComponent(sourceId)}/feed`);
    feedUrl.searchParams.append('translatedLanguage[]', 'en');
    feedUrl.searchParams.set('order[chapter]', 'desc');
    feedUrl.searchParams.set('limit', '20');
    feedUrl.searchParams.append('includes[]', 'scanlation_group');
    feedUrl.searchParams.set('includeFuturePublishAt', '0');

    const [feedRes, firstCovers] = await Promise.all([
      fetchWithRetry('mangadex', feedUrl.toString(), { headers: mangadexHeaders }),
      fetchFirstVolumeCovers([sourceId]),
    ]);

    let chapters: MangaDexChapterResource[] = [];
    if (feedRes.ok) {
      const feedJson = (await feedRes.json()) as { data?: MangaDexChapterResource[] };
      chapters = Array.isArray(feedJson.data) ? feedJson.data : [];
    }

    // Fallback to any language if no English chapters exist
    if (chapters.length === 0) {
      const fallbackUrl = new URL(`${MANGADEX_API_BASE}/manga/${encodeURIComponent(sourceId)}/feed`);
      fallbackUrl.searchParams.set('order[chapter]', 'desc');
      fallbackUrl.searchParams.set('limit', '20');
      fallbackUrl.searchParams.append('includes[]', 'scanlation_group');
      fallbackUrl.searchParams.set('includeFuturePublishAt', '0');
      const fallbackRes = await fetchWithRetry('mangadex', fallbackUrl.toString(), {
        headers: mangadexHeaders,
      });
      if (fallbackRes.ok) {
        const fallbackJson = (await fallbackRes.json()) as { data?: MangaDexChapterResource[] };
        chapters = Array.isArray(fallbackJson.data) ? fallbackJson.data : [];
      }
    }

    const detail = normalizeMangaDexDetail(mangaJson.data, chapters);
    const firstFile = firstCovers.get(sourceId);
    return firstFile
      ? {
          ...detail,
          coverUrl: `/api/cover/mangadex/${encodeURIComponent(sourceId)}/${encodeURIComponent(firstFile)}?size=512`,
        }
      : detail;
  },
};
