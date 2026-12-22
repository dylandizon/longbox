import { useState, type FormEvent } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { formatAuthError } from '../lib/authErrors';

export function LoginPage() {
  const { user, loading, isConfigured, signInWithGoogle, signInWithEmail, signUpWithEmail } =
    useAuth();
  const location = useLocation();
  const redirectTo = (location.state as { from?: string } | null)?.from ?? '/';

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (loading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center text-sm text-emerald-400/80">
        &gt; loading auth...
      </div>
    );
  }

  if (user) {
    return <Navigate to={redirectTo} replace />;
  }

  if (!isConfigured) {
    return (
      <section className="mx-auto max-w-md pt-4">
        <div className="border border-amber-500/50 bg-[#111413] p-6 space-y-3">
          <h1 className="text-base font-bold text-amber-300">[WARN] Firebase Not Configured</h1>
          <p className="text-xs leading-relaxed text-zinc-400">
            Copy <code className="text-amber-300">.env.example</code> to{' '}
            <code className="text-amber-300">.env.local</code> and add your{' '}
            <code className="text-amber-300">VITE_FIREBASE_*</code> keys from the Firebase Console
            to enable Google and Email/Password sign-in.
          </p>
        </div>
      </section>
    );
  }

  async function handleGoogleSignIn() {
    setError(null);
    setSubmitting(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleEmailSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'signin') {
        await signInWithEmail(email.trim(), password);
      } else {
        await signUpWithEmail(email.trim(), password);
      }
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="mx-auto max-w-md pt-4">
      <div className="border border-zinc-800 bg-[#111413] p-6 space-y-5">
        <div className="space-y-1">
          <h1 className="text-lg font-bold tracking-tight text-zinc-100">
            <span className="text-emerald-400">$</span> auth --{mode === 'signin' ? 'login' : 'signup'}
          </h1>
          <p className="text-xs text-zinc-500">Sync your reading list across devices.</p>
        </div>

        {error && (
          <div
            role="alert"
            className="border border-rose-500/60 bg-rose-950/30 px-3 py-2 text-xs text-rose-300"
          >
            [ERR] {error}
          </div>
        )}

        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={submitting}
          className="flex min-h-11 w-full items-center justify-center border border-zinc-700 bg-[#0a0c0b] px-4 text-sm font-medium text-zinc-200 hover:border-emerald-500/60 hover:text-emerald-300 disabled:opacity-50 transition-colors"
        >
          [continue with google]
        </button>

        <div className="relative flex items-center py-1">
          <div className="flex-grow border-t border-zinc-800" />
          <span className="mx-3 shrink text-[11px] uppercase text-zinc-600">or</span>
          <div className="flex-grow border-t border-zinc-800" />
        </div>

        <form onSubmit={handleEmailSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="email" className="block text-xs font-medium text-zinc-400">
              email:
            </label>
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="min-h-11 w-full border border-zinc-700 bg-[#0a0c0b] px-3 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500 focus:outline-none"
              placeholder="you@example.com"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="password" className="block text-xs font-medium text-zinc-400">
              password:
            </label>
            <input
              id="password"
              type="password"
              required
              minLength={6}
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="min-h-11 w-full border border-zinc-700 bg-[#0a0c0b] px-3 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500 focus:outline-none"
              placeholder="at least 6 characters"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="flex min-h-11 w-full items-center justify-center border border-emerald-500/70 bg-emerald-500/15 px-4 text-sm font-semibold text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-50 transition-colors"
          >
            {submitting
              ? '> authenticating...'
              : mode === 'signin'
                ? '[sign in]'
                : '[create account]'}
          </button>
        </form>

        <p className="text-center text-xs text-zinc-500">
          {mode === 'signin' ? 'no account?' : 'already registered?'}{' '}
          <button
            type="button"
            onClick={() => {
              setMode(mode === 'signin' ? 'signup' : 'signin');
              setError(null);
            }}
            className="font-medium text-emerald-400 hover:text-emerald-300"
          >
            [{mode === 'signin' ? 'create one' : 'sign in'}]
          </button>
        </p>
      </div>
    </section>
  );
}
