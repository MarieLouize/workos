import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';

export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[web] route error', error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="mx-auto max-w-lg p-8">
          <div className="rounded-card border border-danger/30 bg-danger/5 p-5">
            <h1 className="text-base font-semibold text-danger">Something broke on this screen</h1>
            <p className="mt-1 text-sm text-muted">{this.state.error.message}</p>
            <div className="mt-4 flex gap-2">
              <Button variant="primary" onClick={() => window.location.reload()}>
                Reload
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  this.setState({ error: null });
                  window.location.href = '/';
                }}
              >
                Go to Today
              </Button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
