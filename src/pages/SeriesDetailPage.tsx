import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, BookOpen, ExternalLink } from 'lucide-react';
import { getSeriesDetail } from '../services/api';
import type { SeriesDetail } from '../types/series';

export function SeriesDetailPage() {
  const { id } = useParams<{ id: string }>();
  const canonicalId = id ? decodeURIComponent(id) : '';

  const [series, setSeries] = useState<SeriesDetail | null>(null);
  const [staleWarning, setStaleWarning] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!canonicalId) {
      setError('Missing series ID.');
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);
    setStaleWarning(null);

    getSeriesDetail(canonicalId)
      .then((res) => {
        if (cancelled) return;
        setSeries(res.series);
        if (res.stale && res.warning) {
          setStaleWarning(res.warning);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Failed to load series.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [canonicalId]);

  if (loading) {
    return (
      <section className="space-y-6">
        <div className="h-6 w-32 animate-pulse rounded bg-slate-800" />
        <div className="h-64 animate-pulse rounded-xl bg-slate-900" />
      </section>
    );
  }

  if (error || !series) {
    return (
      <section className="space-y-4">
        <Link
          to="/search"
          className="inline-flex min-h-11 items-center gap-2 text-sm text-slate-300 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Search</span>
        </Link>
        <div
          role="alert"
          className="rounded-xl border border-rose-800 bg-rose-950/40 p-6 text-sm text-rose-200"
        >
          {error ?? 'Series not found.'}
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-6">
      <Link
        to="/search"
        className="inline-flex min-h-11 items-center gap-2 text-sm text-slate-300 hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back to Search</span>
      </Link>

      {staleWarning && (
        <div className="rounded-lg border border-amber-800/60 bg-amber-950/30 px-3 py-2 text-sm text-amber-200">
          {staleWarning}
        </div>
      )}

      <div className="flex flex-col gap-6 sm:flex-row">
        <div className="w-40 shrink-0 self-center sm:self-start overflow-hidden rounded-xl border border-slate-800 bg-slate-900 aspect-[2/3] flex items-center justify-center">
          {series.coverUrl ? (
            <img src={series.coverUrl} alt={series.title} className="h-full w-full object-cover" />
          ) : (
            <BookOpen className="h-10 w-10 text-slate-700" aria-hidden="true" />
          )}
        </div>

        <div className="flex-1 space-y-4">
          <div className="space-y-1.5">
            <h1 className="text-2xl font-bold tracking-tight">{series.title}</h1>
            {series.altTitles.length > 0 && (
              <p className="text-xs text-slate-400">
                Also known as: {series.altTitles.slice(0, 3).join(' · ')}
              </p>
            )}
          </div>

          <div className="flex flex-wrap gap-2 text-xs uppercase tracking-wide">
            <span className="rounded-md bg-indigo-950/70 border border-indigo-800/60 px-2 py-1 text-indigo-200">
              {series.mediaType}
            </span>
            <span className="rounded-md bg-slate-800 px-2 py-1 text-slate-200">
              {series.status}
            </span>
            <span className="rounded-md bg-slate-800 px-2 py-1 text-slate-300">
              Origin: {series.origin}
            </span>
            {series.startYear && (
              <span className="rounded-md bg-slate-800 px-2 py-1 text-slate-300">
                {series.startYear}
              </span>
            )}
          </div>

          {series.authors.length > 0 && (
            <p className="text-sm text-slate-300">
              <span className="text-slate-500">By:</span> {series.authors.join(', ')}
            </p>
          )}

          {series.description && (
            <p className="text-sm leading-relaxed text-slate-300 whitespace-pre-line">
              {series.description}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              disabled
              className="min-h-11 rounded-lg bg-slate-800 px-4 text-sm font-medium text-slate-400 cursor-not-allowed"
            >
              Add to Library (M3)
            </button>
            <a
              href={series.sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-700 px-3.5 text-sm text-slate-200 hover:bg-slate-800 transition-colors"
            >
              <span>View on MangaDex</span>
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Recent Chapters</h2>
          {series.latestReleaseLabel && (
            <span className="text-xs text-slate-400">Latest: Ch. {series.latestReleaseLabel}</span>
          )}
        </div>

        {series.recentReleases.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-800 p-6 text-center text-sm text-slate-400">
            No recent chapters found.
          </div>
        ) : (
          <ul className="divide-y divide-slate-800 rounded-xl border border-slate-800 bg-slate-900/40">
            {series.recentReleases.map((rel) => (
              <li key={rel.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                <div className="space-y-0.5">
                  <div className="font-medium text-slate-100">
                    {rel.label ? `Ch. ${rel.label}` : 'Oneshot'}
                    {rel.title ? ` — ${rel.title}` : ''}
                  </div>
                  {rel.scanlationGroups && rel.scanlationGroups.length > 0 && (
                    <div className="text-xs text-slate-400">
                      Scanlation: {rel.scanlationGroups.map((g) => g.name).join(', ')}
                    </div>
                  )}
                </div>
                <div className="text-xs text-slate-500">
                  {rel.publishedAt ? new Date(rel.publishedAt).toLocaleDateString() : ''}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <p className="text-center text-xs text-slate-500">Metadata powered by MangaDex</p>
    </section>
  );
}
