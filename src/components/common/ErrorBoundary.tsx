import { Component, type ReactNode } from 'react';

import { ErrorFallback } from './ErrorFallback';
import { recordError, type ErrorEntry } from '@/services/errorLog';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
  entry: ErrorEntry | null;
}

/**
 * The last line of defence for a render error.
 *
 * Without it a thrown component unmounts the whole tree and the person sees a
 * blank screen with no way back. This keeps a readable message, a retry, and a
 * record of what happened in the local error log.
 *
 * The entry the fallback reports from is built here, in the lifecycle, so the
 * screen only ever renders a value that is already fixed.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, entry: null };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  componentDidCatch(error: Error, info: { componentStack?: string | null }): void {
    const context = info.componentStack?.split('\n')[1]?.trim() || 'render';
    this.setState({
      entry: {
        id: `screen-${Date.now()}`,
        at: Date.now(),
        message: error.message || 'render',
        context,
      },
    });
    void recordError(error, info.componentStack ?? 'render');
  }

  private retry = (): void => {
    this.setState({ error: null, entry: null });
  };

  render(): ReactNode {
    const { error, entry } = this.state;
    if (!error) return this.props.children;
    return <ErrorFallback error={error} entry={entry} onRetry={this.retry} />;
  }
}
