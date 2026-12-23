import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  public componentDidCatch(error: Error) {
    console.error('Application Error:', error);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[#f4f1ea] dark:bg-[#090a0d] text-zinc-900 dark:text-zinc-100">
          <div className="max-w-md w-full p-6 rounded-2xl border border-zinc-300 dark:border-amber-500/30 bg-white dark:bg-[#13151c] space-y-4">
            <h1 className="font-display text-2xl font-bold text-amber-700 dark:text-amber-400">
              Something went wrong
            </h1>
            <p className="text-sm text-zinc-600 dark:text-zinc-300 break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-lg text-sm font-semibold bg-amber-600 hover:bg-amber-500 text-white transition-colors"
            >
              Reload Game
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
