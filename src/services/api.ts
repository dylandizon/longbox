import type {
  MediaType,
  OriginCountry,
  PublicationStatus,
  SearchResponse,
  SeriesDetailResponse,
} from '../types/series';

export interface SearchRequest {
  q: string;
  type?: MediaType;
  origin?: OriginCountry;
  status?: PublicationStatus;
  page?: number;
  limit?: number;
}

export async function searchSeries(params: SearchRequest): Promise<SearchResponse> {
  const url = new URL('/api/search', window.location.origin);
  url.searchParams.set('q', params.q);
  if (params.type) url.searchParams.set('type', params.type);
  if (params.origin) url.searchParams.set('origin', params.origin);
  if (params.status) url.searchParams.set('status', params.status);
  if (params.page) url.searchParams.set('page', String(params.page));
  if (params.limit) url.searchParams.set('limit', String(params.limit));

  const res = await fetch(url.toString());
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? `Search failed (${res.status}).`);
  }

  return (await res.json()) as SearchResponse;
}

export async function getSeriesDetail(canonicalId: string): Promise<SeriesDetailResponse> {
  const res = await fetch(`/api/series/${encodeURIComponent(canonicalId)}`);
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? `Failed to load series (${res.status}).`);
  }

  return (await res.json()) as SeriesDetailResponse;
}
