import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertTriangle, BookOpen } from 'lucide-react';
import { searchSeries } from '../services/api';
import type {
  MediaType,
  OriginCountry,
  PublicationStatus,
  SeriesCard,
  SourceError,
} from '../types/series';

const TYPE_OPTIONS: Array<{ value: '' | MediaType; label: string }> = [
  { value: '', label: '--type: all' },
  { value: 'manga', label: '--type: manga' },
  { value: 'manhwa', label: '--type: manhwa' },
  { value: 'manhua', label: '--type: manhua' },
  { value: 'comic', label: '--type: comic' },
];

const ORIGIN_OPTIONS: Array<{ value: '' | OriginCountry; label: string }> = [
  { value: '', label: '--origin: all' },
  { value: 'jp', label: '--origin: jp' },
  { value: 'kr', label: '--origin: kr' },
  { value: 'cn', label: '--origin: cn' },
];

const STATUS_OPTIONS: Array<{ value: '' | PublicationStatus; label: string }> = [
  { value: '', label: '--status: all' },
  { value: 'ongoing', label: '--status: ongoing' },
  { value: 'completed', label: '--status: completed' },
  { value: 'hiatus', label: '--status: hiatus' },
  { value: 'cancelled', label: '--status: cancelled' },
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
        <h1 className="text-xl font-bold tracking-tight text-zinc-100">
          <span className="text-emerald-400">$</span> search
        </h1>
        <p className="text-xs text-zinc-500">
          Query manga, manhwa, manhua, and Western comics.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          updateFilter('q', inputValue.trim());
        }}
        className="flex items-center gap-2 border border-zinc-800 bg-[#111413] px-3 focus-within:border-emerald-500"
      >
        <span className="shrink-0 text-sm font-bold text-emerald-400" aria-hidden="true">
          &gt;
        </span>
        <input
          type="search"
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          placeholder="berserk, batman, solo leveling..."
          aria-label="Search series"
          className="min-h-12 w-full bg-transparent text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none"
        />
      </form>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <select
          aria-label="Filter by type"
          value={urlType}
          onChange={(e) => updateFilter('type', e.target.value)}
          className="min-h-11 border border-zinc-800 bg-[#111413] px-3 text-xs text-zinc-200 focus:border-emerald-500 focus:outline-none"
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
          className="min-h-11 border border-zinc-800 bg-[#111413] px-3 text-xs text-zinc-200 focus:border-emerald-500 focus:outline-none"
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
          className="min-h-11 border border-zinc-800 bg-[#111413] px-3 text-xs text-zinc-200 focus:border-emerald-500 focus:outline-none"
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
          className="flex items-start gap-2 border border-amber-500/50 bg-amber-950/30 px-3 py-2 text-xs text-amber-300"
        >
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <div className="space-y-0.5">
            {partialErrors.map((err) => (
              <p key={err.source}>[WARN] {err.message}</p>
            ))}
          </div>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="border border-rose-500/60 bg-rose-950/30 px-3 py-2 text-xs text-rose-300"
        >
          [ERR] {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-5">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div
              key={idx}
              className="aspect-[2/3] animate-pulse border border-zinc-800 bg-[#111413]"
            />
          ))}
        </div>
      ) : urlQ.trim().length < 2 ? (
        <div className="border border-dashed border-zinc-800 bg-[#111413]/50 p-8 text-center">
          <p className="text-xs text-zinc-500">
            &gt; enter at least 2 characters to search comics and manga.
          </p>
        </div>
      ) : results.length === 0 && !error ? (
        <div className="border border-dashed border-zinc-800 bg-[#111413]/50 p-8 text-center">
          <p className="text-xs text-zinc-500">
            &gt; 0 results for &ldquo;{urlQ}&rdquo;.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-5">
          {results.map((item) => (
            <Link
              key={item.canonicalId}
              to={`/series/${encodeURIComponent(item.canonicalId)}`}
              className="group flex flex-col overflow-hidden border border-zinc-800 bg-[#111413] hover:border-emerald-500/70 transition-colors"
            >
              <div className="aspect-[2/3] w-full overflow-hidden bg-[#0a0c0b] flex items-center justify-center">
                {item.coverUrl ? (
                  <img
                    src={item.coverUrl}
                    alt={item.title}
                    loading="lazy"
                    className="h-full w-full object-cover group-hover:scale-[1.02] transition-transform"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col justify-between bg-[#0e1210] p-3 text-left">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-400/80 line-clamp-1">
                      {'// '}
                      {item.publisher ?? item.mediaType}
                    </span>
                    <div className="space-y-1.5">
                      <BookOpen className="h-4 w-4 text-zinc-600" aria-hidden="true" />
                      <p className="line-clamp-3 text-xs font-medium text-zinc-300 leading-snug">
                        {item.title}
                      </p>
                    </div>
                    <span className="text-[10px] text-zinc-500">
                      [{item.startYear ?? 'COMIC'}]
                    </span>
                  </div>
                )}
              </div>
              <div className="flex flex-1 flex-col justify-between gap-2 p-2.5 border-t border-zinc-800/80">
                <div className="space-y-1">
                  <h2 className="line-clamp-2 text-xs font-semibold text-zinc-100 leading-snug">
                    {item.title}
                  </h2>
                  {item.publisher && (
                    <p className="line-clamp-1 text-[10px] text-zinc-500">{item.publisher}</p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1 text-[10px] uppercase tracking-wide text-zinc-400">
                  <span className="border border-zinc-700 bg-[#0a0c0b] px-1 py-0.5 text-cyan-300">
                    {item.mediaType}
                  </span>
                  {item.status !== 'unknown' && (
                    <span className="border border-zinc-800 bg-[#0a0c0b] px-1 py-0.5">
                      {item.status}
                    </span>
                  )}
                  {item.startYear && <span className="text-zinc-500">{item.startYear}</span>}
                  <span className="ml-auto text-zinc-600">
                    {item.source === 'metron' ? 'MT' : 'MD'}
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}

      <p className="pt-2 text-center text-[11px] text-zinc-600">
        {'// metadata by mangadex · comics by metron'}
      </p>
    </section>
  );
}
