import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected rendering issue occurred.',
    };
  }

  componentDidCatch(error: Error): void {
    console.error('UI ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--color-canvas)] px-6 text-center">
          <h1 className="font-display text-3xl font-semibold text-[var(--color-ink)]">
            Something interrupted this view
          </h1>
          <p className="mt-3 max-w-md text-sm text-[var(--color-ink-muted)]">
            Please reload the page to return to Ma Care. If you need help booking an appointment, call +91 90783 47740.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="btn-tactile-primary mt-6 rounded-xl px-5 py-2.5 text-sm font-semibold"
          >
            Reload Ma Care
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
