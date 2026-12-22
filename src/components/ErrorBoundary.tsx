import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Unhandled UI error:', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="mx-auto max-w-md border border-rose-500/60 bg-[#111413] p-6 text-center space-y-4">
          <h1 className="text-base font-bold text-rose-400">[ERR] Something went wrong</h1>
          <p className="text-xs text-zinc-400">
            An unexpected error occurred while rendering this view.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex min-h-11 items-center border border-emerald-500/60 bg-emerald-500/15 px-4 text-sm font-medium text-emerald-300 hover:bg-emerald-500/25 transition-colors"
          >
            [reload]
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
