import type { ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { BookOpen, Library, LogIn, Search } from 'lucide-react';

interface LayoutProps {
  children: ReactNode;
}

const navItems = [
  { to: '/', label: 'Library', icon: Library, end: true },
  { to: '/search', label: 'Search', icon: Search, end: false },
  { to: '/login', label: 'Sign In', icon: LogIn, end: false },
];

function navLinkClass(isActive: boolean): string {
  return isActive
    ? 'text-indigo-400 font-medium'
    : 'text-slate-300 hover:text-white transition-colors';
}

export function Layout({ children }: LayoutProps) {
  return (
    <div className="min-h-screen flex flex-col bg-slate-950 text-slate-100">
      <header className="sticky top-0 z-20 border-b border-slate-800 bg-slate-950/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
          <NavLink to="/" className="flex items-center gap-2 text-lg font-semibold tracking-tight">
            <BookOpen className="h-5 w-5 text-indigo-400" aria-hidden="true" />
            <span>Longbox</span>
          </NavLink>

          <nav aria-label="Primary navigation" className="hidden sm:flex items-center gap-6 text-sm">
            {navItems.map(({ to, label, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) => navLinkClass(isActive)}
              >
                {label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 pb-24 sm:pb-8">
        {children}
      </main>

      <footer className="hidden sm:block border-t border-slate-900 py-4 text-center text-xs text-slate-500">
        Longbox · Comics &amp; Manga Tracker
      </footer>

      <nav
        aria-label="Mobile navigation"
        className="sm:hidden fixed inset-x-0 bottom-0 z-20 grid grid-cols-3 border-t border-slate-800 bg-slate-950/95 backdrop-blur"
      >
        {navItems.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `flex min-h-12 flex-col items-center justify-center gap-1 py-2 text-xs ${navLinkClass(isActive)}`
            }
          >
            <Icon className="h-5 w-5" aria-hidden="true" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
