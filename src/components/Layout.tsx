import { useEffect, useState, type ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { BookOpen, Library, LogIn, LogOut, Search, WifiOff } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';

interface LayoutProps {
  children: ReactNode;
}

function desktopNavClass(isActive: boolean): string {
  return isActive
    ? 'text-emerald-400 font-semibold'
    : 'text-zinc-400 hover:text-zinc-100 transition-colors';
}

function mobileNavClass(isActive: boolean): string {
  return isActive
    ? 'border-t-2 border-emerald-400 text-emerald-400 bg-[#111413]'
    : 'border-t-2 border-transparent text-zinc-400 hover:text-zinc-100 transition-colors';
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
    <div className="min-h-screen flex flex-col bg-[#0a0c0b] text-zinc-100 font-mono">
      <header className="sticky top-0 z-20 border-b border-zinc-800 bg-[#0a0c0b]/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
          <NavLink to="/" className="flex items-center gap-2 text-base font-bold tracking-tight">
            <span className="inline-flex h-7 w-7 items-center justify-center border border-emerald-500/70 bg-emerald-500/15 text-emerald-400">
              <BookOpen className="h-4 w-4" aria-hidden="true" />
            </span>
            <span>longbox</span>
            <span className="text-emerald-500 animate-pulse" aria-hidden="true">
              _
            </span>
          </NavLink>

          <nav aria-label="Primary navigation" className="hidden sm:flex items-center gap-5 text-sm">
            <NavLink to="/" end className={({ isActive }) => desktopNavClass(isActive)}>
              [library]
            </NavLink>
            <NavLink to="/search" className={({ isActive }) => desktopNavClass(isActive)}>
              [search]
            </NavLink>
            {user ? (
              <div className="flex items-center gap-3 pl-3 border-l border-zinc-800">
                <span className="max-w-44 truncate text-xs text-zinc-500">
                  {user.displayName || user.email}
                </span>
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="inline-flex items-center gap-1 text-zinc-400 hover:text-rose-400 transition-colors"
                >
                  <span>[logout]</span>
                </button>
              </div>
            ) : (
              <NavLink to="/login" className={({ isActive }) => desktopNavClass(isActive)}>
                [sign in]
              </NavLink>
            )}
          </nav>
        </div>
      </header>

      {isOffline && (
        <div
          role="status"
          className="border-b border-amber-500/40 bg-amber-950/30 px-4 py-2 text-center text-xs text-amber-300 flex items-center justify-center gap-2"
        >
          <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>[!] OFFLINE — changes will sync when reconnected</span>
        </div>
      )}

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 pb-24 sm:pb-8">
        {children}
      </main>

      <footer className="hidden sm:block border-t border-zinc-900 py-4 text-center text-xs text-zinc-600">
        {'// longbox :: metadata by mangadex · comics by metron'}
      </footer>

      <nav
        aria-label="Mobile navigation"
        className="sm:hidden fixed inset-x-0 bottom-0 z-20 grid grid-cols-3 border-t border-zinc-800 bg-[#0a0c0b]/95 backdrop-blur"
      >
        <NavLink
          to="/"
          end
          className={({ isActive }) =>
            `flex min-h-12 flex-col items-center justify-center gap-1 py-2 text-[11px] ${mobileNavClass(isActive)}`
          }
        >
          <Library className="h-4 w-4" aria-hidden="true" />
          <span>library</span>
        </NavLink>

        <NavLink
          to="/search"
          className={({ isActive }) =>
            `flex min-h-12 flex-col items-center justify-center gap-1 py-2 text-[11px] ${mobileNavClass(isActive)}`
          }
        >
          <Search className="h-4 w-4" aria-hidden="true" />
          <span>search</span>
        </NavLink>

        {user ? (
          <button
            type="button"
            onClick={() => void signOut()}
            className="flex min-h-12 flex-col items-center justify-center gap-1 border-t-2 border-transparent py-2 text-[11px] text-zinc-400 hover:text-rose-400 transition-colors"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>logout</span>
          </button>
        ) : (
          <NavLink
            to="/login"
            className={({ isActive }) =>
              `flex min-h-12 flex-col items-center justify-center gap-1 py-2 text-[11px] ${mobileNavClass(isActive)}`
            }
          >
            <LogIn className="h-4 w-4" aria-hidden="true" />
            <span>sign in</span>
          </NavLink>
        )}
      </nav>
    </div>
  );
}
