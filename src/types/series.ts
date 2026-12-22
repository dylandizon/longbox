export type SourceName = 'mangadex' | 'metron' | 'anilist';

export type MediaType = 'manga' | 'manhwa' | 'manhua' | 'comic' | 'unknown';

export type OriginCountry = 'jp' | 'kr' | 'cn' | 'tw' | 'us' | 'uk' | 'other' | 'unknown';

export type PublicationStatus = 'ongoing' | 'completed' | 'hiatus' | 'cancelled' | 'unknown';

export type ProgressUnit = 'chapter' | 'issue';

export interface ScanlationGroup {
  id: string;
  name: string;
}

export interface ReleaseSummary {
  id: string;
  number: number | null;
  label: string | null;
  title: string | null;
  publishedAt: string | null;
  language: string | null;
  scanlationGroups?: ScanlationGroup[];
  externalUrl?: string | null;
}

export interface SeriesCard {
  canonicalId: string;
  source: SourceName;
  sourceId: string;
  title: string;
  mediaType: MediaType;
  origin: OriginCountry;
  status: PublicationStatus;
  unit: ProgressUnit;
  startYear: number | null;
  publisher: string | null;
  coverUrl: string | null;
  sourceUrl: string;
}

export interface SeriesDetail extends SeriesCard {
  altTitles: string[];
  description: string | null;
  endYear: number | null;
  authors: string[];
  tags: string[];
  externalIds: Record<string, string>;
  latestReleaseNumber: number | null;
  latestReleaseLabel: string | null;
  latestReleaseDate: string | null;
  recentReleases: ReleaseSummary[];
}

export interface SourceError {
  source: SourceName;
  code: string;
  message: string;
  retryAfterSec?: number;
}

export interface SearchResponse {
  results: SeriesCard[];
  partialErrors: SourceError[];
  page: number;
  hasMore: boolean;
  cached: boolean;
}

export interface SeriesDetailResponse {
  series: SeriesDetail;
  cached: boolean;
  stale: boolean;
  warning?: string;
}

export interface SearchQueryParams {
  q: string;
  type?: MediaType;
  origin?: OriginCountry;
  status?: PublicationStatus;
  page: number;
  limit: number;
}

export interface SourceAdapter {
  readonly name: SourceName;
  search(params: SearchQueryParams): Promise<{ results: SeriesCard[]; hasMore: boolean }>;
  getSeriesDetail(sourceId: string): Promise<SeriesDetail | null>;
}
