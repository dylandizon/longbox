import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

export function SeriesDetailPage() {
  const { id } = useParams<{ id: string }>();

  return (
    <section className="space-y-6">
      <Link
        to="/search"
        className="inline-flex min-h-11 items-center gap-2 text-sm text-slate-300 hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back to Search</span>
      </Link>

      <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-6 space-y-2">
        <h1 className="text-xl font-bold tracking-tight">Series Detail</h1>
        <p className="text-sm text-slate-400">
          Series ID: <code className="text-indigo-300">{id}</code>
        </p>
        <p className="text-sm text-slate-400">
          Full metadata, cover art, and recent releases will load here in M2/M4.
        </p>
      </div>
    </section>
  );
}
