import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { c } from './theme';

export function ErrorFallback({ onRetry }: { onRetry: () => void }) {
  return (
    <View style={{ flex: 1, backgroundColor: c.ground, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
      <Text style={{ fontSize: 22, fontWeight: '800', color: c.ink, textAlign: 'center' }}>Something went wrong</Text>
      <Text style={{ fontSize: 15, lineHeight: 22, color: c.sub, textAlign: 'center', marginTop: 8 }}>
        Passvio hit an unexpected error. You can try again.
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Try again"
        onPress={onRetry}
        style={{ marginTop: 20, height: 48, paddingHorizontal: 24, borderRadius: 16, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center' }}
      >
        <Text style={{ color: c.white, fontSize: 16, fontWeight: '700' }}>Try again</Text>
      </Pressable>
    </View>
  );
}

type Props = { children: React.ReactNode };
type State = { error: Error | null };

/** Catches render errors so a crash shows a retry screen instead of a blank app. */
export class AppErrorBoundary extends React.Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  retry = () => {
    this.setState({ error: null });
  };

  render() {
    if (this.state.error) return <ErrorFallback onRetry={this.retry} />;
    return this.props.children;
  }
}
