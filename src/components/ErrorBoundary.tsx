'use client';

import React from 'react';

interface Props {
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

/**
 * ErrorBoundary — catches unhandled React render errors and shows a
 * friendly recovery screen. Progress is always saved to localStorage /
 * Supabase so the player can reload safely.
 */
export default class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, errorMessage: error.message };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('[ErrorBoundary] Unhandled error:', error, info.componentStack);
  }

  handleReload = () => {
    // Reset state before reloading so we don't loop on a render error
    this.setState({ hasError: false, errorMessage: '' });
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen bg-stone-950 flex items-center justify-center p-6">
        <div
          role="alert"
          className="max-w-sm w-full border border-amber-800/50 bg-stone-900/80 rounded-sm p-8 text-center space-y-5"
        >
          {/* Icon */}
          <div className="text-4xl text-amber-500/60" aria-hidden="true">⚔</div>

          {/* Heading */}
          <h1 className="font-serif text-xl text-amber-300/90 tracking-wide">
            The Dungeon Encountered a Problem
          </h1>

          {/* Reassurance */}
          <p className="text-stone-400 text-sm leading-relaxed font-serif italic">
            Your progress is saved. Oak Hollow endures.
          </p>

          {/* Technical detail (subtle) */}
          {this.state.errorMessage && (
            <p className="text-stone-700 font-mono text-xs break-all">
              {this.state.errorMessage}
            </p>
          )}

          {/* Return button */}
          <button
            onClick={this.handleReload}
            className="px-5 py-2 text-xs font-mono tracking-widest uppercase border border-amber-700/60 text-amber-300 bg-stone-900 hover:bg-amber-900/30 hover:border-amber-500 rounded-sm transition-all cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-amber-500"
          >
            Return to Town
          </button>
        </div>
      </div>
    );
  }
}
