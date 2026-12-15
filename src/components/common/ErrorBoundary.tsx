import { Component, type ReactNode } from 'react';
import { View } from 'react-native';

import { AppText } from './AppText';
import { PrimaryButton } from './PrimaryButton';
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
    return (
      <View className="flex-1 items-center justify-center gap-4 bg-surface px-6">
        <AppText variant="heading" className="text-center">
          Something went wrong
        </AppText>
        <AppText variant="caption" muted className="text-center">
          {error.message || 'The screen could not be drawn.'}
        </AppText>
        <AppText variant="caption" muted className="text-center">
          The error was saved under Settings, Diagnostics.
        </AppText>
        <PrimaryButton label="Try again" icon="refresh-outline" onPress={this.retry} />
      </View>
    );
  }
}
