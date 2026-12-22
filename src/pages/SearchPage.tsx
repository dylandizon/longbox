import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertTriangle, BookOpen, Search } from 'lucide-react';
import { searchSeries } from '../services/api';
import type {
  MediaType,
  OriginCountry,
  PublicationStatus,
  SeriesCard,
  SourceError,
} from '../types/series';

const TYPE_OPTIONS: Array<{ value: '' | MediaType; label: string }> = [
  { value: '', label: 'All Types' },
  { value: 'manga', label: 'Manga' },
  { value: 'manhwa', label: 'Manhwa' },
  { value: 'manhua', label: 'Manhua' },
  { value: 'comic', label: 'Comic' },
];

const ORIGIN_OPTIONS: Array<{ value: '' | OriginCountry; label: string }> = [
  { value: '', label: 'All Origins' },
  { value: 'jp', label: 'Japan' },
  { value: 'kr', label: 'Korea' },
  { value: 'cn', label: 'China' },
];

const STATUS_OPTIONS: Array<{ value: '' | PublicationStatus; label: string }> = [
  { value: '', label: 'All Statuses' },
  { value: 'ongoing', label: 'Ongoing' },
  { value: 'completed', label: 'Completed' },
  { value: 'hiatus', label: 'Hiatus' },
  { value: 'cancelled', label: 'Cancelled' },
];

export function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlQ = searchParams.get('q') ?? '';
  const urlType = (searchParams.get('type') ?? '') as '' | MediaType;
  const urlOrigin = (searchParams.get('origin') ?? '') as '' | OriginCountry;
  const urlStatus = (searchParams.get('status') ?? '') as '' | PublicationStatus;

  const [inputValue, setInputValue] = useState(urlQ);
  const [results, setResults] = useState<SeriesCard[]>([]);
  const [partialErrors, setPartialErrors] = useState<SourceError[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setInputValue(urlQ);
  }, [urlQ]);

  useEffect(() => {
    const trimmed = inputValue.trim();
    if (trimmed === urlQ) return;

    const timer = setTimeout(() => {
      const next = new URLSearchParams(searchParams);
      if (trimmed) {
        next.set('q', trimmed);
      } else {
        next.delete('q');
      }
      setSearchParams(next, { replace: true });
    }, 400);

    return () => clearTimeout(timer);
  }, [inputValue, urlQ, searchParams, setSearchParams]);

  useEffect(() => {
    const trimmed = urlQ.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setPartialErrors([]);
      setError(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    searchSeries({
      q: trimmed,
      type: urlType || undefined,
      origin: urlOrigin || undefined,
      status: urlStatus || undefined,
      page: 1,
      limit: 20,
    })
      .then((res) => {
        if (cancelled) return;
        setResults(res.results);
        setPartialErrors(res.partialErrors);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Failed to search.');
        setResults([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [urlQ, urlType, urlOrigin, urlStatus]);

  function updateFilter(key: string, value: string) {
    const next = new URLSearchParams(searchParams);
    if (value) {
      next.set(key, value);
    } else {
      next.delete(key);
    }
    setSearchParams(next, { replace: true });
  }

  return (
    <section className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Search</h1>
        <p className="text-sm text-slate-400">
          Search across manga, manhwa, manhua, and Western comics.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          updateFilter('q', inputValue.trim());
        }}
        className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900 px-3 focus-within:border-indigo-500"
      >
        <Search className="h-5 w-5 shrink-0 text-slate-400" aria-hidden="true" />
        <input
          type="search"
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          placeholder="Search titles (e.g., Berserk, Batman, Iron Man (1998))..."
          aria-label="Search series"
          className="min-h-12 w-full bg-transparent text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none"
        />
      </form>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <select
          aria-label="Filter by type"
          value={urlType}
          onChange={(e) => updateFilter('type', e.target.value)}
          className="min-h-11 rounded-lg border border-slate-800 bg-slate-900 px-3 text-sm text-slate-200 focus:border-indigo-500 focus:outline-none"
        >
          {TYPE_OPTIONS.map((opt) => (
            <option key={opt.value || 'all'} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by origin"
          value={urlOrigin}
          onChange={(e) => updateFilter('origin', e.target.value)}
          className="min-h-11 rounded-lg border border-slate-800 bg-slate-900 px-3 text-sm text-slate-200 focus:border-indigo-500 focus:outline-none"
        >
          {ORIGIN_OPTIONS.map((opt) => (
            <option key={opt.value || 'all'} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by status"
          value={urlStatus}
          onChange={(e) => updateFilter('status', e.target.value)}
          className="min-h-11 rounded-lg border border-slate-800 bg-slate-900 px-3 text-sm text-slate-200 focus:border-indigo-500 focus:outline-none"
        >
          {STATUS_OPTIONS.map((opt) => (
            <option key={opt.value || 'all'} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {partialErrors.length > 0 && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-lg border border-amber-800/60 bg-amber-950/30 px-3 py-2 text-sm text-amber-200"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div className="space-y-0.5">
            {partialErrors.map((err) => (
              <p key={err.source}>{err.message}</p>
            ))}
          </div>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-rose-800 bg-rose-950/50 px-3 py-2 text-sm text-rose-200"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-5">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div
              key={idx}
              className="aspect-[2/3] animate-pulse rounded-xl border border-slate-800 bg-slate-900"
            />
          ))}
        </div>
      ) : urlQ.trim().length < 2 ? (
        <div className="rounded-xl border border-dashed border-slate-800 bg-slate-900/40 p-8 text-center">
          <p className="text-sm text-slate-400">
            Enter at least 2 characters to search comics and manga.
          </p>
        </div>
      ) : results.length === 0 && !error ? (
        <div className="rounded-xl border border-dashed border-slate-800 bg-slate-900/40 p-8 text-center">
          <p className="text-sm text-slate-400">No matching series found for &ldquo;{urlQ}&rdquo;.</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-5">
          {results.map((item) => (
            <Link
              key={item.canonicalId}
              to={`/series/${encodeURIComponent(item.canonicalId)}`}
              className="group flex flex-col overflow-hidden rounded-xl border border-slate-800 bg-slate-900/60 hover:border-indigo-500/60 transition-colors"
            >
              <div className="aspect-[2/3] w-full overflow-hidden bg-slate-900 flex items-center justify-center">
                {item.coverUrl ? (
                  <img
                    src={item.coverUrl}
                    alt={item.title}
                    loading="lazy"
                    className="h-full w-full object-cover group-hover:scale-[1.02] transition-transform"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col justify-between bg-gradient-to-br from-slate-800/80 via-slate-900 to-slate-950 p-3 text-left">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-indigo-300/80 line-clamp-1">
                      {item.publisher ?? item.mediaType}
                    </span>
                    <div className="space-y-1">
                      <BookOpen className="h-5 w-5 text-slate-600" aria-hidden="true" />
                      <p className="line-clamp-3 text-xs font-medium text-slate-300 leading-snug">
                        {item.title}
                      </p>
                    </div>
                    <span className="text-[10px] text-slate-500">
                      {item.startYear ?? 'Comic'}
                    </span>
                  </div>
                )}
              </div>
              <div className="flex flex-1 flex-col justify-between gap-2 p-2.5">
                <div className="space-y-1">
                  <h2 className="line-clamp-2 text-sm font-medium text-slate-100 leading-snug">
                    {item.title}
                  </h2>
                  {item.publisher && (
                    <p className="line-clamp-1 text-[11px] text-slate-400">{item.publisher}</p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] uppercase tracking-wide text-slate-400">
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-300">
                    {item.mediaType}
                  </span>
                  {item.status !== 'unknown' && (
                    <span className="rounded bg-slate-800/80 px-1.5 py-0.5">{item.status}</span>
                  )}
                  {item.startYear && <span>{item.startYear}</span>}
                  <span className="ml-auto text-[10px] text-slate-500">
                    {item.source === 'metron' ? 'Metron' : 'MangaDex'}
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}

      <p className="pt-2 text-center text-xs text-slate-500">
        Metadata powered by MangaDex · Comics data powered by Metron
      </p>
    </section>
  );
}
