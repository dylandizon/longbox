import { useEffect, useState, type ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { BookOpen, Library, LogIn, LogOut, Search, WifiOff } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';

interface LayoutProps {
  children: ReactNode;
}

function navLinkClass(isActive: boolean): string {
  return isActive
    ? 'text-indigo-400 font-medium'
    : 'text-slate-300 hover:text-white transition-colors';
}

export function Layout({ children }: LayoutProps) {
  const { user, signOut } = useAuth();
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false,
  );

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-slate-950 text-slate-100 font-mono">
      <header className="sticky top-0 z-20 border-b border-slate-800 bg-slate-950/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
          <NavLink to="/" className="flex items-center gap-2 text-lg font-semibold tracking-tight">
            <BookOpen className="h-5 w-5 text-indigo-400" aria-hidden="true" />
            <span>Longbox</span>
          </NavLink>

          <nav aria-label="Primary navigation" className="hidden sm:flex items-center gap-6 text-sm">
            <NavLink to="/" end className={({ isActive }) => navLinkClass(isActive)}>
              Library
            </NavLink>
            <NavLink to="/search" className={({ isActive }) => navLinkClass(isActive)}>
              Search
            </NavLink>
            {user ? (
              <div className="flex items-center gap-3 pl-2 border-l border-slate-800">
                <span className="max-w-40 truncate text-xs text-slate-400">
                  {user.displayName || user.email}
                </span>
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="inline-flex items-center gap-1.5 text-slate-300 hover:text-white transition-colors"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span>Sign Out</span>
                </button>
              </div>
            ) : (
              <NavLink to="/login" className={({ isActive }) => navLinkClass(isActive)}>
                Sign In
              </NavLink>
            )}
          </nav>
        </div>
      </header>

      {isOffline && (
        <div
          role="status"
          className="border-b border-amber-800/60 bg-amber-950/40 px-4 py-2 text-center text-xs text-amber-200 flex items-center justify-center gap-2"
        >
          <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>You&apos;re offline. Changes will sync when you reconnect.</span>
        </div>
      )}

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 pb-24 sm:pb-8">
        {children}
      </main>

      <footer className="hidden sm:block border-t border-slate-900 py-4 text-center text-xs text-slate-500">
        Longbox · Metadata powered by MangaDex · Comics data powered by Metron
      </footer>

      <nav
        aria-label="Mobile navigation"
        className="sm:hidden fixed inset-x-0 bottom-0 z-20 grid grid-cols-3 border-t border-slate-800 bg-slate-950/95 backdrop-blur"
      >
        <NavLink
          to="/"
          end
          className={({ isActive }) =>
            `flex min-h-12 flex-col items-center justify-center gap-1 py-2 text-xs ${navLinkClass(isActive)}`
          }
        >
          <Library className="h-5 w-5" aria-hidden="true" />
          <span>Library</span>
        </NavLink>

        <NavLink
          to="/search"
          className={({ isActive }) =>
            `flex min-h-12 flex-col items-center justify-center gap-1 py-2 text-xs ${navLinkClass(isActive)}`
          }
        >
          <Search className="h-5 w-5" aria-hidden="true" />
          <span>Search</span>
        </NavLink>

        {user ? (
          <button
            type="button"
            onClick={() => void signOut()}
            className="flex min-h-12 flex-col items-center justify-center gap-1 py-2 text-xs text-slate-300 hover:text-white transition-colors"
          >
            <LogOut className="h-5 w-5" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        ) : (
          <NavLink
            to="/login"
            className={({ isActive }) =>
              `flex min-h-12 flex-col items-center justify-center gap-1 py-2 text-xs ${navLinkClass(isActive)}`
            }
          >
            <LogIn className="h-5 w-5" aria-hidden="true" />
            <span>Sign In</span>
          </NavLink>
        )}
      </nav>
    </div>
  );
}
