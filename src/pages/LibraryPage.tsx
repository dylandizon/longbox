import { Link } from 'react-router-dom';
import { Search } from 'lucide-react';

const STATUS_TABS = ['Reading', 'Plan to Read', 'Completed', 'On Hold', 'Dropped'];

export function LibraryPage() {
  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">My Library</h1>
          <p className="text-sm text-slate-400">
            Track your comics, manga, manhwa, and manhua in one place.
          </p>
        </div>
        <Link
          to="/search"
          className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-indigo-600 px-4 text-sm font-medium text-white hover:bg-indigo-500 transition-colors"
        >
          <Search className="h-4 w-4" aria-hidden="true" />
          <span>Find Series</span>
        </Link>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1">
        {STATUS_TABS.map((tab, idx) => (
          <button
            key={tab}
            type="button"
            className={`min-h-11 shrink-0 rounded-lg px-3.5 text-sm font-medium transition-colors ${
              idx === 0
                ? 'bg-slate-800 text-white'
                : 'bg-slate-900 text-slate-400 hover:text-slate-200'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      <div className="rounded-xl border border-dashed border-slate-800 bg-slate-900/40 p-8 text-center">
        <p className="text-sm text-slate-300">
          Your library is empty. Authentication (M1) and library tracking (M3) are coming next.
        </p>
      </div>
    </section>
  );
}
