import { Component, type ReactNode } from 'react';

import { ErrorFallback } from './ErrorFallback';
import { recordError } from '@/services/errorLog';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

/**
 * The last line of defence for a render error.
 *
 * Without it a thrown component unmounts the whole tree and the person sees a
 * blank screen with no way back. This keeps a readable message, a retry, and a
 * record of what happened in the local error log.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: { componentStack?: string | null }): void {
    void recordError(error, info.componentStack ?? 'render');
  }

  private retry = (): void => {
    this.setState({ error: null });
  };

  render(): ReactNode {
    const { error } = this.state;
    if (!error) return this.props.children;
    return <ErrorFallback error={error} onRetry={this.retry} />;
  }
}
