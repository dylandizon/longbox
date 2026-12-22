import { Search } from 'lucide-react';

export function SearchPage() {
  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Search</h1>
        <p className="text-sm text-slate-400">
          Search across manga, manhwa, manhua, and Western comics.
        </p>
      </div>

      <form
        onSubmit={(e) => e.preventDefault()}
        className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900 px-3"
      >
        <Search className="h-5 w-5 text-slate-400" aria-hidden="true" />
        <input
          type="search"
          placeholder="Search titles (e.g., Berserk, Batman, Solo Leveling)..."
          aria-label="Search series"
          className="min-h-12 w-full bg-transparent text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none"
        />
      </form>

      <div className="rounded-xl border border-dashed border-slate-800 bg-slate-900/40 p-8 text-center">
        <p className="text-sm text-slate-300">
          Unified search connects in M2 (MangaDex) and M4 (Metron).
        </p>
      </div>
    </section>
  );
}
