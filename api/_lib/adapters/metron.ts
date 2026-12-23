import type {
  PublicationStatus,
  ReleaseSummary,
  SearchQueryParams,
  SeriesCard,
  SeriesDetail,
  SourceAdapter,
} from '../../../src/types/series.js';
import { fetchWithRetry } from '../rateLimiter.js';
import { parseTitleAndYear } from '../searchUtils.js';
import { parseReleaseNumber } from './mangadex.js';

export const METRON_API_BASE = 'https://metron.cloud/api';
export const METRON_USER_AGENT = 'Longbox/1.0 (+https://longbox.vercel.app)';

export interface MetronSeriesResource {
  id: number;
  name?: string | null;
  series?: string | null;
  status?: string | null;
  year_began?: number | null;
  year_end?: number | null;
  series_type?: { name?: string } | string | null;
  publisher?: { name?: string } | null;
  desc?: string | null;
  image?: string | null;
  issue_count?: number | null;
  cv_id?: number | null;
  gcd_id?: number | null;
  resource_url?: string | null;
}

export interface MetronIssueResource {
  id: number;
  number: string;
  name?: string[] | string | null;
  title?: string | null;
  cover_date?: string | null;
  store_date?: string | null;
  image?: string | null;
  series?: {
    id?: number;
    name?: string | null;
    year_began?: number | null;
  } | null;
}

/** Builds the server-side Metron Authorization header from environment variables. */
export function getMetronAuthHeader(env: NodeJS.ProcessEnv = process.env): string | null {
  const rawToken = env.METRON_API_TOKEN?.trim().replace(/^["']|["']$/g, '');
  if (rawToken) {
    if (/^(bearer|token)\s+/i.test(rawToken)) {
      return rawToken;
    }
    const scheme = env.METRON_AUTH_SCHEME?.trim() || 'Bearer';
    return `${scheme} ${rawToken}`;
  }

  const user = env.METRON_USERNAME?.trim();
  const pass = env.METRON_PASSWORD?.trim();
  if (user && pass) {
    return `Basic ${Buffer.from(`${user}:${pass}`).toString('base64')}`;
  }

  return null;
}

export function isMetronConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return getMetronAuthHeader(env) !== null;
}

export function mapMetronStatus(
  series: Pick<MetronSeriesResource, 'status' | 'year_end' | 'series_type'>,
): PublicationStatus {
  const rawStatus = series.status?.trim().toLowerCase();
  if (rawStatus) {
    if (rawStatus.includes('continu') || rawStatus.includes('ongoing')) return 'ongoing';
    if (rawStatus.includes('complet')) return 'completed';
    if (rawStatus.includes('hiatus')) return 'hiatus';
    if (rawStatus.includes('cancel')) return 'cancelled';
  }

  if (typeof series.year_end === 'number') {
    return 'completed';
  }

  const typeName =
    typeof series.series_type === 'string'
      ? series.series_type
      : series.series_type?.name ?? '';
  const normalized = typeName.toLowerCase();

  if (normalized.includes('one-shot') || normalized.includes('one shot')) {
    return 'completed';
  }
  if (normalized.includes('ongoing') || normalized.includes('limited')) {
    return 'ongoing';
  }

  return 'unknown';
}

export function normalizeMetronCard(series: MetronSeriesResource): SeriesCard {
  const id = String(series.id);
  return {
    canonicalId: `metron:${id}`,
    source: 'metron',
    sourceId: id,
    title: series.name?.trim() || series.series?.trim() || 'Untitled Series',
    mediaType: 'comic',
    origin: 'unknown',
    status: mapMetronStatus(series),
    unit: 'issue',
    startYear: typeof series.year_began === 'number' ? series.year_began : null,
    publisher: series.publisher?.name?.trim() || null,
    coverUrl: typeof series.image === 'string' && series.image.trim() ? series.image.trim() : null,
    sourceUrl: series.resource_url?.trim() || `https://metron.cloud/series/${id}/`,
  };
}

function normalizeIssueTitle(issue: MetronIssueResource): string | null {
  if (typeof issue.title === 'string' && issue.title.trim()) {
    return issue.title.trim();
  }
  if (Array.isArray(issue.name) && issue.name.length > 0) {
    const joined = issue.name.filter((n) => typeof n === 'string' && n.trim()).join('; ');
    return joined || null;
  }
  if (typeof issue.name === 'string' && issue.name.trim()) {
    return issue.name.trim();
  }
  return null;
}

/** Picks Issue #1 (or earliest positive issue) cover image from a Metron issue list. */
export function pickFirstIssueCover(issues: MetronIssueResource[]): string | null {
  let bestImage: string | null = null;
  let bestScore = Number.MAX_SAFE_INTEGER;

  for (const issue of issues) {
    const image = issue.image?.trim();
    if (!image) continue;

    const raw = issue.number?.trim() ?? '';
    let score = Number.MAX_SAFE_INTEGER - 1;
    if (raw === '1') {
      score = 0;
    } else {
      const num = parseReleaseNumber(raw);
      if (num !== null && num > 0) {
        score = num;
      }
    }

    if (score < bestScore) {
      bestScore = score;
      bestImage = image;
    }
  }

  return bestImage;
}

export function normalizeMetronDetail(
  series: MetronSeriesResource,
  issues: MetronIssueResource[],
  totalIssueCount?: number,
): SeriesDetail {
  const card = normalizeMetronCard(series);

  const mappedIssues: ReleaseSummary[] = issues.map((issue) => ({
    id: String(issue.id),
    number: parseReleaseNumber(issue.number),
    label: issue.number?.trim() || null,
    title: normalizeIssueTitle(issue),
    publishedAt: issue.store_date ?? issue.cover_date ?? null,
    language: 'en',
  }));

  // Order newest/highest issue first
  const sortedIssues = [...mappedIssues].sort((a, b) => {
    if (a.number !== null && b.number !== null && a.number !== b.number) {
      return b.number - a.number;
    }
    const dateA = a.publishedAt ? Date.parse(a.publishedAt) : 0;
    const dateB = b.publishedAt ? Date.parse(b.publishedAt) : 0;
    return dateB - dateA;
  });

  const recentReleases = sortedIssues.slice(0, 20);
  const latest = recentReleases[0] ?? null;

  // Hydrate cover from Issue #1 (or earliest issue), falling back to series image
  const hydratedCover = pickFirstIssueCover(issues) ?? card.coverUrl;

  const externalIds: Record<string, string> = {};
  if (typeof series.cv_id === 'number') externalIds.cv_id = String(series.cv_id);
  if (typeof series.gcd_id === 'number') externalIds.gcd_id = String(series.gcd_id);

  const fallbackCount =
    typeof totalIssueCount === 'number'
      ? totalIssueCount
      : typeof series.issue_count === 'number'
        ? series.issue_count
        : null;

  // If pagination truncated issues (e.g. page 1 capped at 100), prefer totalCount when higher
  const useFallbackCount =
    fallbackCount !== null && (latest?.number === null || fallbackCount > latest.number);

  return {
    ...card,
    coverUrl: hydratedCover,
    altTitles: [],
    description: series.desc?.trim() || null,
    endYear: typeof series.year_end === 'number' ? series.year_end : null,
    authors: [],
    tags: [],
    externalIds,
    latestReleaseNumber: useFallbackCount ? fallbackCount : (latest?.number ?? null),
    latestReleaseLabel: useFallbackCount
      ? String(fallbackCount)
      : (latest?.label ?? null),
    latestReleaseDate: latest?.publishedAt ?? null,
    recentReleases,
  };
}

function normalizeSeriesLookupName(raw: string): string {
  return raw
    .replace(/\s*\(\d{4}\)\s*$/, '')
    .trim()
    .toLowerCase();
}

/** Hydrates missing Metron search card covers from a single /api/issue/?number=1 lookup. */
export function attachIssueCovers(
  cards: SeriesCard[],
  issues: MetronIssueResource[],
): SeriesCard[] {
  const bySeriesId = new Map<string, string>();
  const byNameAndYear = new Map<string, string>();
  const byName = new Map<string, string>();

  for (const issue of issues) {
    const image = issue.image?.trim();
    if (!image) continue;

    if (typeof issue.series?.id === 'number') {
      const sid = String(issue.series.id);
      if (!bySeriesId.has(sid)) bySeriesId.set(sid, image);
    }

    const name = issue.series?.name ? normalizeSeriesLookupName(issue.series.name) : '';
    if (!name) continue;

    const year =
      typeof issue.series?.year_began === 'number'
        ? String(issue.series.year_began)
        : issue.cover_date?.slice(0, 4) ?? '';

    if (year) {
      const key = `${name}::${year}`;
      if (!byNameAndYear.has(key)) byNameAndYear.set(key, image);
    }
    if (!byName.has(name)) {
      byName.set(name, image);
    }
  }

  return cards.map((card) => {
    if (card.coverUrl) return card;

    const fromId = bySeriesId.get(card.sourceId);
    if (fromId) return { ...card, coverUrl: fromId };

    const normTitle = normalizeSeriesLookupName(card.title);
    const fromNameAndYear = card.startYear
      ? byNameAndYear.get(`${normTitle}::${card.startYear}`)
      : undefined;
    const matched = fromNameAndYear ?? byName.get(normTitle) ?? null;

    return matched ? { ...card, coverUrl: matched } : card;
  });
}

function buildMetronHeaders(): Record<string, string> {
  const authHeader = getMetronAuthHeader();
  if (!authHeader) {
    throw new Error('Metron API credentials are not configured.');
  }
  return {
    Authorization: authHeader,
    'User-Agent': METRON_USER_AGENT,
    Accept: 'application/json',
  };
}

export const metronAdapter: SourceAdapter = {
  name: 'metron',

  async search(params: SearchQueryParams) {
    const headers = buildMetronHeaders();
    const { title, year } = parseTitleAndYear(params.q);

    const seriesUrl = new URL(`${METRON_API_BASE}/series/`);
    seriesUrl.searchParams.set('name', title);
    if (year !== null) {
      seriesUrl.searchParams.set('year_began', String(year));
    }
    seriesUrl.searchParams.set('page', String(params.page));

    const issueUrl = new URL(`${METRON_API_BASE}/issue/`);
    issueUrl.searchParams.set('series_name', title);
    if (year !== null) {
      issueUrl.searchParams.set('series_year_began', String(year));
    }
    issueUrl.searchParams.set('number', '1');

    const [seriesRes, issueRes] = await Promise.all([
      fetchWithRetry('metron', seriesUrl.toString(), { headers }),
      fetchWithRetry('metron', issueUrl.toString(), { headers }, { maxRetries: 0 }).catch(() => null),
    ]);

    if (!seriesRes.ok) {
      throw new Error(`Metron search failed with status ${seriesRes.status}`);
    }

    const json = (await seriesRes.json()) as {
      results?: MetronSeriesResource[];
      next?: string | null;
    };

    let coverIssues: MetronIssueResource[] = [];
    if (issueRes?.ok) {
      const issueJson = (await issueRes.json().catch(() => null)) as {
        results?: MetronIssueResource[];
      } | null;
      if (Array.isArray(issueJson?.results)) {
        coverIssues = issueJson.results;
      }
    }

    const items = Array.isArray(json.results) ? json.results : [];
    const results = attachIssueCovers(items.slice(0, params.limit).map(normalizeMetronCard), coverIssues);

    return {
      results,
      hasMore: Boolean(json.next),
    };
  },

  async getSeriesDetail(sourceId: string) {
    const headers = buildMetronHeaders();
    const seriesRes = await fetchWithRetry(
      'metron',
      `${METRON_API_BASE}/series/${encodeURIComponent(sourceId)}/`,
      { headers },
    );

    if (seriesRes.status === 404) {
      return null;
    }
    if (!seriesRes.ok) {
      throw new Error(`Metron detail failed with status ${seriesRes.status}`);
    }

    const seriesJson = (await seriesRes.json()) as MetronSeriesResource;

    let issues: MetronIssueResource[] = [];
    let totalCount: number | undefined;
    const issueListBase = `${METRON_API_BASE}/series/${encodeURIComponent(sourceId)}/issue_list/`;
    const issueRes = await fetchWithRetry('metron', issueListBase, { headers });
    if (issueRes.ok) {
      const issueJson = (await issueRes.json()) as {
        count?: number;
        next?: string | null;
        results?: MetronIssueResource[];
      };
      issues = Array.isArray(issueJson.results) ? issueJson.results : [];
      if (typeof issueJson.count === 'number') {
        totalCount = issueJson.count;
      }

      // Metron paginates at 100 issues/page ascending; fetch the last page for >100-issue runs
      if (issueJson.next && typeof issueJson.count === 'number' && issueJson.count > issues.length) {
        const pageSize = issues.length || 100;
        const lastPage = Math.ceil(issueJson.count / pageSize);
        if (lastPage > 1) {
          const lastRes = await fetchWithRetry(
            'metron',
            `${issueListBase}?page=${lastPage}`,
            { headers },
            { maxRetries: 0 },
          ).catch(() => null);
          if (lastRes?.ok) {
            const lastJson = (await lastRes.json().catch(() => null)) as {
              results?: MetronIssueResource[];
            } | null;
            if (Array.isArray(lastJson?.results)) {
              const seen = new Set(issues.map((i) => i.id));
              for (const extra of lastJson.results) {
                if (!seen.has(extra.id)) {
                  issues.push(extra);
                }
              }
            }
          }
        }
      }
    }

    return normalizeMetronDetail(seriesJson, issues, totalCount);
  },
};
