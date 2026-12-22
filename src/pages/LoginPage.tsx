export function LoginPage() {
  return (
    <section className="mx-auto max-w-md space-y-6 pt-4">
      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-6 space-y-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Sign In</h1>
          <p className="text-sm text-slate-400">
            Sync your reading list across devices.
          </p>
        </div>

        <p className="text-sm text-slate-300">
          Google and Email/Password authentication will be wired in M1.
        </p>
      </div>
    </section>
  );
}
