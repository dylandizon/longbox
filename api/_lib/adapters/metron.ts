import type {
  PublicationStatus,
  ReleaseSummary,
  SearchQueryParams,
  SeriesCard,
  SeriesDetail,
  SourceAdapter,
} from '../../../src/types/series.js';
import { fetchWithRetry } from '../rateLimiter.js';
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

export function normalizeMetronDetail(
  series: MetronSeriesResource,
  issues: MetronIssueResource[],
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

  // Hydrate cover from series image, or latest/first issue image
  const hydratedCover =
    card.coverUrl ??
    issues.find((i) => typeof i.image === 'string' && i.image.trim())?.image?.trim() ??
    null;

  const externalIds: Record<string, string> = {};
  if (typeof series.cv_id === 'number') externalIds.cv_id = String(series.cv_id);
  if (typeof series.gcd_id === 'number') externalIds.gcd_id = String(series.gcd_id);

  const fallbackCount = typeof series.issue_count === 'number' ? series.issue_count : null;

  return {
    ...card,
    coverUrl: hydratedCover,
    altTitles: [],
    description: series.desc?.trim() || null,
    endYear: typeof series.year_end === 'number' ? series.year_end : null,
    authors: [],
    tags: [],
    externalIds,
    latestReleaseNumber: latest?.number ?? fallbackCount,
    latestReleaseLabel: latest?.label ?? (fallbackCount !== null ? String(fallbackCount) : null),
    latestReleaseDate: latest?.publishedAt ?? null,
    recentReleases,
  };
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
    const url = new URL(`${METRON_API_BASE}/series/`);
    url.searchParams.set('name', params.q);
    url.searchParams.set('page', String(params.page));

    const res = await fetchWithRetry('metron', url.toString(), { headers });
    if (!res.ok) {
      throw new Error(`Metron search failed with status ${res.status}`);
    }

    const json = (await res.json()) as {
      results?: MetronSeriesResource[];
      next?: string | null;
    };

    const items = Array.isArray(json.results) ? json.results : [];
    const results = items.slice(0, params.limit).map(normalizeMetronCard);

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
    const issueRes = await fetchWithRetry(
      'metron',
      `${METRON_API_BASE}/series/${encodeURIComponent(sourceId)}/issue_list/`,
      { headers },
    );
    if (issueRes.ok) {
      const issueJson = (await issueRes.json()) as { results?: MetronIssueResource[] };
      issues = Array.isArray(issueJson.results) ? issueJson.results : [];
    }

    return normalizeMetronDetail(seriesJson, issues);
  },
};
