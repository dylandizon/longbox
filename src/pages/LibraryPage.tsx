import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Check, LayoutGrid, List, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import {
  removeFromLibrary,
  subscribeUserLibrary,
  updateLibraryProgress,
  updateLibraryStatus,
} from '../services/library';
import {
  applyOptimisticIncrement,
  formatProgress,
  hasNewRelease,
  LIBRARY_STATUS_TABS,
  nextIncrementProgress,
  type LibraryEntry,
  type LibraryStatus,
} from '../types/library';

type LibraryViewMode = 'cards' | 'list';
const VIEW_STORAGE_KEY = 'longbox:library-view';

function readStoredViewMode(): LibraryViewMode {
  try {
    const raw = localStorage.getItem(VIEW_STORAGE_KEY);
    return raw === 'list' ? 'list' : 'cards';
  } catch {
    return 'cards';
  }
}

export function LibraryPage() {
  const { user } = useAuth();
  const [entries, setEntries] = useState<LibraryEntry[]>([]);
  const [activeTab, setActiveTab] = useState<LibraryStatus>('reading');
  const [viewMode, setViewMode] = useState<LibraryViewMode>(readStoredViewMode);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editProgress, setEditProgress] = useState('');

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    setError(null);

    const unsubscribe = subscribeUserLibrary(
      user.uid,
      (next) => {
        setEntries(next);
        setLoading(false);
      },
      (err) => {
        setError(err.message);
        setLoading(false);
      },
    );

    return unsubscribe;
  }, [user]);

  function changeViewMode(next: LibraryViewMode) {
    setViewMode(next);
    try {
      localStorage.setItem(VIEW_STORAGE_KEY, next);
    } catch {
      // Ignore storage errors
    }
  }

  const countsByStatus = useMemo(() => {
    const counts: Record<LibraryStatus, number> = {
      reading: 0,
      plan_to_read: 0,
      completed: 0,
      on_hold: 0,
      dropped: 0,
    };
    for (const entry of entries) {
      counts[entry.libraryStatus] += 1;
    }
    return counts;
  }, [entries]);

  const newReleaseCount = useMemo(
    () => entries.filter((entry) => hasNewRelease(entry)).length,
    [entries],
  );

  const visibleEntries = useMemo(() => {
    const filtered = entries.filter((entry) => entry.libraryStatus === activeTab);
    if (activeTab !== 'reading') return filtered;

    return [...filtered].sort((a, b) => {
      const aNew = hasNewRelease(a) ? 1 : 0;
      const bNew = hasNewRelease(b) ? 1 : 0;
      return bNew - aNew;
    });
  }, [entries, activeTab]);

  async function handleIncrement(entry: LibraryEntry) {
    if (!user) return;
    const prev = entries;
    const nextVal = nextIncrementProgress(entry.progress);
    setEntries((curr) => applyOptimisticIncrement(curr, entry.canonicalId));
    setError(null);

    try {
      await updateLibraryProgress(user.uid, entry.canonicalId, nextVal, null);
    } catch (err) {
      setEntries(prev);
      setError(err instanceof Error ? err.message : 'Failed to update progress.');
    }
  }

  async function handleSaveEdit(e: FormEvent, entry: LibraryEntry) {
    e.preventDefault();
    if (!user) return;
    const parsed = Number(editProgress);
    if (!Number.isFinite(parsed) || parsed < 0) {
      setError('Enter a valid non-negative number.');
      return;
    }

    const prev = entries;
    setEntries((curr) =>
      curr.map((item) =>
        item.canonicalId === entry.canonicalId
          ? { ...item, progress: parsed, progressLabel: null }
          : item,
      ),
    );
    setEditingId(null);
    setError(null);

    try {
      await updateLibraryProgress(user.uid, entry.canonicalId, parsed, null);
    } catch (err) {
      setEntries(prev);
      setError(err instanceof Error ? err.message : 'Failed to update progress.');
    }
  }

  async function handleStatusChange(entry: LibraryEntry, nextStatus: LibraryStatus) {
    if (!user) return;
    const prev = entries;
    setEntries((curr) =>
      curr.map((item) =>
        item.canonicalId === entry.canonicalId ? { ...item, libraryStatus: nextStatus } : item,
      ),
    );
    setError(null);

    try {
      await updateLibraryStatus(user.uid, entry.canonicalId, nextStatus);
    } catch (err) {
      setEntries(prev);
      setError(err instanceof Error ? err.message : 'Failed to update status.');
    }
  }

  async function handleRemove(entry: LibraryEntry) {
    if (!user) return;
    const prev = entries;
    setEntries((curr) => curr.filter((item) => item.canonicalId !== entry.canonicalId));
    setEditingId(null);
    setError(null);

    try {
      await removeFromLibrary(user.uid, entry.canonicalId);
    } catch (err) {
      setEntries(prev);
      setError(err instanceof Error ? err.message : 'Failed to remove series.');
    }
  }

  function renderEditControls(entry: LibraryEntry) {
    return (
      <div className="border-t border-zinc-800 pt-3 mt-3 flex flex-wrap items-center gap-2">
        <form
          onSubmit={(e) => void handleSaveEdit(e, entry)}
          className="flex items-center gap-1.5"
        >
          <input
            type="number"
            step="any"
            min="0"
            aria-label="Exact progress"
            value={editProgress}
            onChange={(e) => setEditProgress(e.target.value)}
            className="min-h-10 w-20 border border-zinc-700 bg-[#0a0c0b] px-2 text-sm text-zinc-100 focus:border-emerald-500 focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex min-h-10 items-center gap-1 border border-zinc-700 bg-[#0a0c0b] px-2.5 text-xs font-medium text-zinc-200 hover:border-emerald-500/60 hover:text-emerald-300"
          >
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            <span>[save]</span>
          </button>
        </form>

        <select
          aria-label="Change status"
          value={entry.libraryStatus}
          onChange={(e) => void handleStatusChange(entry, e.target.value as LibraryStatus)}
          className="min-h-10 border border-zinc-700 bg-[#0a0c0b] px-2 text-xs text-zinc-200 focus:border-emerald-500 focus:outline-none"
        >
          {LIBRARY_STATUS_TABS.map((tab) => (
            <option key={tab.status} value={tab.status}>
              {tab.label}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => void handleRemove(entry)}
          aria-label={`Remove ${entry.title}`}
          className="ml-auto inline-flex min-h-10 min-w-10 items-center justify-center border border-zinc-700 bg-[#0a0c0b] px-2.5 text-zinc-400 hover:border-rose-500/60 hover:text-rose-400"
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    );
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-zinc-100">
            <span className="text-emerald-400">$</span> library
          </h1>
          <p className="text-xs text-zinc-500">
            Track comics, manga, manhwa, and manhua in one place.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div
            role="group"
            aria-label="Library view mode"
            className="inline-flex border border-zinc-800 bg-[#111413]"
          >
            <button
              type="button"
              onClick={() => changeViewMode('cards')}
              aria-pressed={viewMode === 'cards'}
              aria-label="Card view"
              className={`inline-flex min-h-11 items-center gap-1.5 px-3 text-xs font-medium transition-colors ${
                viewMode === 'cards'
                  ? 'bg-emerald-500/15 text-emerald-300 border-r border-emerald-500/50'
                  : 'text-zinc-400 hover:text-zinc-100 border-r border-zinc-800'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
              <span>cards</span>
            </button>
            <button
              type="button"
              onClick={() => changeViewMode('list')}
              aria-pressed={viewMode === 'list'}
              aria-label="List view"
              className={`inline-flex min-h-11 items-center gap-1.5 px-3 text-xs font-medium transition-colors ${
                viewMode === 'list'
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              <List className="h-3.5 w-3.5" aria-hidden="true" />
              <span>list</span>
            </button>
          </div>

          <Link
            to="/search"
            className="inline-flex min-h-11 items-center gap-1.5 border border-emerald-500/70 bg-emerald-500/15 px-3.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 transition-colors"
          >
            <Search className="h-3.5 w-3.5" aria-hidden="true" />
            <span>[+ search]</span>
          </Link>
        </div>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Library status">
        {LIBRARY_STATUS_TABS.map((tab) => {
          const isActive = activeTab === tab.status;
          return (
            <button
              key={tab.status}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.status)}
              className={`min-h-11 shrink-0 border px-3 text-xs font-medium transition-colors ${
                isActive
                  ? 'border-emerald-500 bg-emerald-500/15 text-emerald-300'
                  : 'border-zinc-800 bg-[#111413] text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
              }`}
            >
              {tab.label} <span className="text-zinc-500">({countsByStatus[tab.status]})</span>
              {tab.status === 'reading' && newReleaseCount > 0 && (
                <span className="ml-1.5 border border-amber-500/50 bg-amber-950/40 px-1 py-0.5 text-[10px] font-semibold text-amber-300">
                  {newReleaseCount} new
                </span>
              )}
            </button>
          );
        })}
      </div>

      {error && (
        <div
          role="alert"
          className="border border-rose-500/60 bg-rose-950/30 px-3 py-2 text-xs text-rose-300"
        >
          [ERR] {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="h-20 animate-pulse border border-zinc-800 bg-[#111413]" />
          ))}
        </div>
      ) : visibleEntries.length === 0 ? (
        <div className="border border-dashed border-zinc-800 bg-[#111413]/50 p-8 text-center space-y-3">
          <p className="text-xs text-zinc-400">
            No series in{' '}
            <span className="text-zinc-200">
              [{LIBRARY_STATUS_TABS.find((t) => t.status === activeTab)?.label}]
            </span>
            .
          </p>
          <Link
            to="/search"
            className="inline-flex min-h-11 items-center border border-zinc-700 px-4 text-xs text-zinc-200 hover:border-emerald-500/60 hover:text-emerald-300"
          >
            [search for a series]
          </Link>
        </div>
      ) : viewMode === 'list' ? (
        <div className="border border-zinc-800 bg-[#111413]">
          <div className="hidden sm:grid sm:grid-cols-[1fr_auto_auto] gap-4 border-b border-zinc-800 px-3 py-2 text-[11px] uppercase tracking-wider text-zinc-500">
            <span>Series</span>
            <span className="w-28 text-right">Progress</span>
            <span className="w-24 text-right">Actions</span>
          </div>
          <ul className="divide-y divide-zinc-800/80">
            {visibleEntries.map((entry) => {
              const isEditing = editingId === entry.canonicalId;
              const showNewBadge = hasNewRelease(entry);

              return (
                <li key={entry.canonicalId} className="px-3 py-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 sm:flex-nowrap">
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <span className="shrink-0 text-[10px] uppercase text-cyan-300">
                        [{entry.mediaType}]
                      </span>
                      <Link
                        to={`/series/${encodeURIComponent(entry.canonicalId)}`}
                        className="truncate text-sm font-medium text-zinc-100 hover:text-emerald-300"
                      >
                        {entry.title}
                      </Link>
                      {showNewBadge && (
                        <span className="shrink-0 border border-amber-500/50 bg-amber-950/40 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-amber-300">
                          NEW{' '}
                          {formatProgress(
                            entry.unit,
                            entry.latestReleaseNumber ?? 0,
                            entry.latestReleaseLabel,
                          )}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-3 ml-auto">
                      <div className="text-xs text-zinc-300 sm:w-28 sm:text-right">
                        <span className="font-semibold text-zinc-100">
                          {formatProgress(entry.unit, entry.progress, entry.progressLabel)}
                        </span>
                        {entry.latestReleaseNumber !== null && (
                          <span className="text-zinc-500">
                            {' '}
                            / {entry.latestReleaseLabel ?? entry.latestReleaseNumber}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 sm:w-24 sm:justify-end">
                        <button
                          type="button"
                          onClick={() => {
                            if (isEditing) {
                              setEditingId(null);
                            } else {
                              setEditingId(entry.canonicalId);
                              setEditProgress(String(entry.progress));
                            }
                          }}
                          aria-label={`Edit ${entry.title}`}
                          className="inline-flex min-h-11 min-w-11 items-center justify-center border border-zinc-700 bg-[#0a0c0b] text-zinc-400 hover:border-zinc-500 hover:text-zinc-100"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleIncrement(entry)}
                          aria-label={`Increment ${entry.title} progress`}
                          className="inline-flex min-h-11 min-w-11 items-center justify-center gap-0.5 border border-emerald-500/70 bg-emerald-500/15 px-2.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 transition-colors"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>1</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {isEditing && renderEditControls(entry)}
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {visibleEntries.map((entry) => {
            const isEditing = editingId === entry.canonicalId;
            const showNewBadge = hasNewRelease(entry);

            return (
              <li key={entry.canonicalId} className="border border-zinc-800 bg-[#111413] p-3">
                <div className="flex gap-3">
                  <Link
                    to={`/series/${encodeURIComponent(entry.canonicalId)}`}
                    className="h-24 w-16 shrink-0 overflow-hidden border border-zinc-800 bg-[#0a0c0b] flex items-center justify-center"
                  >
                    {entry.coverUrl ? (
                      <img
                        src={entry.coverUrl}
                        alt={entry.title}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <BookOpen className="h-5 w-5 text-zinc-700" aria-hidden="true" />
                    )}
                  </Link>

                  <div className="flex flex-1 flex-col justify-between min-w-0">
                    <div className="space-y-1.5">
                      <Link
                        to={`/series/${encodeURIComponent(entry.canonicalId)}`}
                        className="line-clamp-1 text-sm font-semibold text-zinc-100 hover:text-emerald-300"
                      >
                        {entry.title}
                      </Link>
                      <div className="flex flex-wrap items-center gap-1.5 text-[10px] uppercase tracking-wide">
                        <span className="border border-zinc-700 bg-[#0a0c0b] px-1.5 py-0.5 text-cyan-300">
                          {entry.mediaType}
                        </span>
                        {showNewBadge && (
                          <span className="border border-amber-500/50 bg-amber-950/40 px-1.5 py-0.5 font-semibold text-amber-300">
                            NEW{' '}
                            {formatProgress(
                              entry.unit,
                              entry.latestReleaseNumber ?? 0,
                              entry.latestReleaseLabel,
                            )}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2">
                      <div className="text-xs text-zinc-400">
                        <span className="font-semibold text-zinc-100">
                          {formatProgress(entry.unit, entry.progress, entry.progressLabel)}
                        </span>
                        {entry.latestReleaseNumber !== null && (
                          <span className="text-zinc-500">
                            {' '}
                            / {entry.latestReleaseLabel ?? entry.latestReleaseNumber}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            if (isEditing) {
                              setEditingId(null);
                            } else {
                              setEditingId(entry.canonicalId);
                              setEditProgress(String(entry.progress));
                            }
                          }}
                          aria-label={`Edit ${entry.title}`}
                          className="inline-flex min-h-11 min-w-11 items-center justify-center border border-zinc-700 bg-[#0a0c0b] text-zinc-400 hover:border-zinc-500 hover:text-zinc-100"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleIncrement(entry)}
                          aria-label={`Increment ${entry.title} progress`}
                          className="inline-flex min-h-11 min-w-11 items-center justify-center gap-0.5 border border-emerald-500/70 bg-emerald-500/15 px-3 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 transition-colors"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>1</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {isEditing && renderEditControls(entry)}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
