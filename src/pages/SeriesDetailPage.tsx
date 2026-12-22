import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ArrowLeft, BookOpen, Check, ExternalLink, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { getSeriesDetail } from '../services/api';
import {
  addToLibrary,
  getLibraryEntry,
  removeFromLibrary,
  updateLibraryProgress,
  updateLibraryStatus,
} from '../services/library';
import {
  formatProgress,
  LIBRARY_STATUS_TABS,
  nextIncrementProgress,
  type LibraryEntry,
  type LibraryStatus,
} from '../types/library';
import type { SeriesDetail } from '../types/series';

export function SeriesDetailPage() {
  const { id } = useParams<{ id: string }>();
  const canonicalId = id ? decodeURIComponent(id) : '';
  const location = useLocation();
  const { user } = useAuth();

  const [series, setSeries] = useState<SeriesDetail | null>(null);
  const [staleWarning, setStaleWarning] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [entry, setEntry] = useState<LibraryEntry | null>(null);
  const [initialStatus, setInitialStatus] = useState<LibraryStatus>('reading');
  const [progressInput, setProgressInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [libraryError, setLibraryError] = useState<string | null>(null);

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

  useEffect(() => {
    if (!user || !canonicalId) {
      setEntry(null);
      return;
    }

    let cancelled = false;
    getLibraryEntry(user.uid, canonicalId)
      .then((found) => {
        if (cancelled) return;
        setEntry(found);
        setProgressInput(found ? String(found.progress) : '0');
      })
      .catch(() => {
        // Non-blocking: user can still view series details.
      });

    return () => {
      cancelled = true;
    };
  }, [user, canonicalId]);

  async function handleAdd() {
    if (!user || !series) return;
    setSaving(true);
    setLibraryError(null);
    try {
      const created = await addToLibrary(user.uid, series, initialStatus, 0);
      setEntry(created);
      setProgressInput('0');
    } catch (err) {
      setLibraryError(err instanceof Error ? err.message : 'Failed to add to library.');
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusChange(nextStatus: LibraryStatus) {
    if (!user || !entry) return;
    const prev = entry;
    setEntry({ ...entry, libraryStatus: nextStatus });
    setLibraryError(null);
    try {
      await updateLibraryStatus(user.uid, entry.canonicalId, nextStatus);
    } catch (err) {
      setEntry(prev);
      setLibraryError(err instanceof Error ? err.message : 'Failed to update status.');
    }
  }

  async function handleIncrement() {
    if (!user || !entry) return;
    const prev = entry;
    const nextVal = nextIncrementProgress(entry.progress);
    setEntry({ ...entry, progress: nextVal, progressLabel: null });
    setProgressInput(String(nextVal));
    setLibraryError(null);
    try {
      await updateLibraryProgress(user.uid, entry.canonicalId, nextVal, null);
    } catch (err) {
      setEntry(prev);
      setProgressInput(String(prev.progress));
      setLibraryError(err instanceof Error ? err.message : 'Failed to update progress.');
    }
  }

  async function handleSetProgress(e: FormEvent) {
    e.preventDefault();
    if (!user || !entry) return;
    const parsed = Number(progressInput);
    if (!Number.isFinite(parsed) || parsed < 0) {
      setLibraryError('Enter a valid non-negative number.');
      return;
    }

    const prev = entry;
    setEntry({ ...entry, progress: parsed, progressLabel: null });
    setLibraryError(null);
    try {
      await updateLibraryProgress(user.uid, entry.canonicalId, parsed, null);
    } catch (err) {
      setEntry(prev);
      setProgressInput(String(prev.progress));
      setLibraryError(err instanceof Error ? err.message : 'Failed to update progress.');
    }
  }

  async function handleRemove() {
    if (!user || !entry) return;
    setSaving(true);
    setLibraryError(null);
    try {
      await removeFromLibrary(user.uid, entry.canonicalId);
      setEntry(null);
    } catch (err) {
      setLibraryError(err instanceof Error ? err.message : 'Failed to remove from library.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <section className="space-y-6">
        <div className="h-6 w-32 animate-pulse border border-zinc-800 bg-[#111413]" />
        <div className="h-64 animate-pulse border border-zinc-800 bg-[#111413]" />
      </section>
    );
  }

  if (error || !series) {
    return (
      <section className="space-y-4">
        <Link
          to="/search"
          className="inline-flex min-h-11 items-center gap-2 text-xs text-zinc-400 hover:text-emerald-300"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>cd /search</span>
        </Link>
        <div
          role="alert"
          className="border border-rose-500/60 bg-rose-950/30 p-6 text-xs text-rose-300"
        >
          [ERR] {error ?? 'Series not found.'}
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-6">
      <Link
        to="/search"
        className="inline-flex min-h-11 items-center gap-2 text-xs text-zinc-400 hover:text-emerald-300"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        <span>cd /search</span>
      </Link>

      {staleWarning && (
        <div className="border border-amber-500/50 bg-amber-950/30 px-3 py-2 text-xs text-amber-300">
          [WARN] {staleWarning}
        </div>
      )}

      <div className="flex flex-col gap-6 sm:flex-row">
        <div className="w-40 shrink-0 self-center sm:self-start overflow-hidden border border-zinc-800 bg-[#111413] aspect-[2/3] flex items-center justify-center">
          {series.coverUrl ? (
            <img src={series.coverUrl} alt={series.title} className="h-full w-full object-cover" />
          ) : (
            <BookOpen className="h-10 w-10 text-zinc-700" aria-hidden="true" />
          )}
        </div>

        <div className="flex-1 space-y-4">
          <div className="space-y-1.5">
            <h1 className="text-xl font-bold tracking-tight text-zinc-100">{series.title}</h1>
            {series.altTitles.length > 0 && (
              <p className="text-[11px] text-zinc-500">
                aka: {series.altTitles.slice(0, 3).join(' · ')}
              </p>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5 text-[11px] uppercase tracking-wide">
            <span className="border border-zinc-700 bg-[#111413] px-2 py-0.5 text-cyan-300">
              [{series.mediaType}]
            </span>
            <span className="border border-zinc-800 bg-[#111413] px-2 py-0.5 text-zinc-200">
              [{series.status}]
            </span>
            <span className="border border-zinc-800 bg-[#111413] px-2 py-0.5 text-zinc-400">
              [origin: {series.origin}]
            </span>
            {series.startYear && (
              <span className="border border-zinc-800 bg-[#111413] px-2 py-0.5 text-zinc-400">
                [{series.startYear}]
              </span>
            )}
          </div>

          {series.authors.length > 0 && (
            <p className="text-xs text-zinc-300">
              <span className="text-zinc-500">by:</span> {series.authors.join(', ')}
            </p>
          )}

          {series.publisher && (
            <p className="text-xs text-zinc-300">
              <span className="text-zinc-500">publisher:</span> {series.publisher}
            </p>
          )}

          {series.description && (
            <p className="text-xs leading-relaxed text-zinc-300 whitespace-pre-line">
              {series.description}
            </p>
          )}

          <div className="border border-zinc-800 bg-[#111413] p-4 space-y-3">
            {libraryError && (
              <p role="alert" className="text-xs text-rose-300">
                [ERR] {libraryError}
              </p>
            )}

            {!user ? (
              <div className="flex flex-wrap items-center gap-3">
                <Link
                  to="/login"
                  state={{ from: location.pathname }}
                  className="inline-flex min-h-11 items-center border border-emerald-500/70 bg-emerald-500/15 px-4 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 transition-colors"
                >
                  [sign in to track]
                </Link>
                <a
                  href={series.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-11 items-center gap-1.5 border border-zinc-700 bg-[#0a0c0b] px-3.5 text-xs text-zinc-300 hover:border-zinc-500 transition-colors"
                >
                  <span>
                    {series.source === 'metron' ? '[view on metron]' : '[view on mangadex]'}
                  </span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>
            ) : !entry ? (
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Initial library status"
                  value={initialStatus}
                  onChange={(e) => setInitialStatus(e.target.value as LibraryStatus)}
                  className="min-h-11 border border-zinc-700 bg-[#0a0c0b] px-3 text-xs text-zinc-200 focus:border-emerald-500 focus:outline-none"
                >
                  {LIBRARY_STATUS_TABS.map((tab) => (
                    <option key={tab.status} value={tab.status}>
                      {tab.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleAdd()}
                  className="inline-flex min-h-11 items-center gap-1.5 border border-emerald-500/70 bg-emerald-500/15 px-4 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-50 transition-colors"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{saving ? '> adding...' : '[add to library]'}</span>
                </button>
                <a
                  href={series.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-11 items-center gap-1.5 border border-zinc-700 bg-[#0a0c0b] px-3.5 text-xs text-zinc-300 hover:border-zinc-500 transition-colors"
                >
                  <span>[{series.source === 'metron' ? 'metron' : 'mangadex'}]</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Library status"
                    value={entry.libraryStatus}
                    onChange={(e) => void handleStatusChange(e.target.value as LibraryStatus)}
                    className="min-h-11 border border-zinc-700 bg-[#0a0c0b] px-3 text-xs text-zinc-200 focus:border-emerald-500 focus:outline-none"
                  >
                    {LIBRARY_STATUS_TABS.map((tab) => (
                      <option key={tab.status} value={tab.status}>
                        {tab.label}
                      </option>
                    ))}
                  </select>

                  <span className="text-sm font-semibold text-zinc-100 px-2">
                    {formatProgress(entry.unit, entry.progress, entry.progressLabel)}
                  </span>

                  <button
                    type="button"
                    onClick={() => void handleIncrement()}
                    className="inline-flex min-h-11 min-w-11 items-center justify-center gap-0.5 border border-emerald-500/70 bg-emerald-500/15 px-3.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 transition-colors"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>1</span>
                  </button>

                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleRemove()}
                    aria-label="Remove from library"
                    className="inline-flex min-h-11 min-w-11 items-center justify-center border border-zinc-700 bg-[#0a0c0b] px-3 text-xs text-zinc-400 hover:border-rose-500/60 hover:text-rose-400 transition-colors"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>

                <form onSubmit={handleSetProgress} className="flex flex-wrap items-center gap-2">
                  <label htmlFor="detail-progress" className="text-xs text-zinc-500">
                    exact {entry.unit}:
                  </label>
                  <input
                    id="detail-progress"
                    type="number"
                    step="any"
                    min="0"
                    value={progressInput}
                    onChange={(e) => setProgressInput(e.target.value)}
                    className="min-h-10 w-24 border border-zinc-700 bg-[#0a0c0b] px-2.5 text-xs text-zinc-100 focus:border-emerald-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="inline-flex min-h-10 items-center gap-1 border border-zinc-700 bg-[#0a0c0b] px-3 text-xs font-medium text-zinc-200 hover:border-emerald-500/60 hover:text-emerald-300"
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>[set]</span>
                  </button>
                  <a
                    href={series.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="ml-auto inline-flex min-h-10 items-center gap-1.5 text-xs text-zinc-500 hover:text-emerald-300"
                  >
                    <span>
                      {series.source === 'metron' ? '[metron]' : '[mangadex]'}
                    </span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                </form>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold uppercase tracking-wider text-zinc-300">
            <span className="text-emerald-400">&gt;</span>{' '}
            {series.unit === 'issue' ? 'recent_issues' : 'recent_chapters'}
          </h2>
          {series.latestReleaseLabel && (
            <span className="text-xs text-zinc-500">
              latest:{' '}
              {series.unit === 'issue'
                ? `#${series.latestReleaseLabel}`
                : `Ch. ${series.latestReleaseLabel}`}
            </span>
          )}
        </div>

        {series.recentReleases.length === 0 ? (
          <div className="border border-dashed border-zinc-800 p-6 text-center text-xs text-zinc-500">
            {series.unit === 'issue' ? '> no recent issues found.' : '> no recent chapters found.'}
          </div>
        ) : (
          <ul className="divide-y divide-zinc-800/80 border border-zinc-800 bg-[#111413]">
            {series.recentReleases.map((rel) => (
              <li
                key={rel.id}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs"
              >
                <div className="space-y-0.5">
                  <div className="font-medium text-zinc-100">
                    {series.unit === 'issue'
                      ? rel.label
                        ? `Issue #${rel.label}`
                        : 'Issue'
                      : rel.label
                        ? `Ch. ${rel.label}`
                        : 'Oneshot'}
                    {rel.title ? ` — ${rel.title}` : ''}
                  </div>
                  {rel.scanlationGroups && rel.scanlationGroups.length > 0 && (
                    <div className="text-[11px] text-zinc-500">
                      group: {rel.scanlationGroups.map((g) => g.name).join(', ')}
                    </div>
                  )}
                </div>
                <div className="text-[11px] text-zinc-500">
                  {rel.publishedAt ? new Date(rel.publishedAt).toLocaleDateString() : ''}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <p className="text-center text-[11px] text-zinc-600">
        {series.source === 'metron'
          ? '// comics data powered by metron'
          : '// metadata powered by mangadex'}
      </p>
    </section>
  );
}
