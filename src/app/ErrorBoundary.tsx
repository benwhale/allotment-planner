import { TriangleAlert } from 'lucide-react';
import { Component, type ReactNode } from 'react';
import { Button } from '../ui/Button';
import { Notice } from '../ui/Notice';

interface Props {
  /** A change here clears the error, so moving to another screen recovers. */
  resetKey?: string;
  /** A small inline message instead of a whole screen. */
  inline?: boolean;
  children: ReactNode;
}

export class ErrorBoundary extends Component<Props, { error: Error | null }> {
  override state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  override componentDidUpdate(previous: Props) {
    if (this.state.error && previous.resetKey !== this.props.resetKey) {
      this.setState({ error: null });
    }
  }

  override render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    if (this.props.inline) {
      return (
        <div role="alert" className="flex items-center gap-3 text-small text-alert">
          <p className="min-w-0 flex-1">This part could not be shown. ({error.message})</p>
          <Button variant="secondary" onClick={() => this.setState({ error: null })}>
            Try again
          </Button>
        </div>
      );
    }
    return <ErrorScreen error={error} />;
  }
}

export function ErrorScreen({ error }: { error: Error }) {
  return (
    <main
      role="alert"
      className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 p-6"
    >
      <h1 className="text-title">Something went wrong</h1>
      <p className="text-ink-muted">Your plot is still saved on this device.</p>
      <Notice icon={TriangleAlert} title="What it says">
        <p className="break-words">{error.message}</p>
      </Notice>
      <Button onClick={() => window.location.reload()}>Reload</Button>
    </main>
  );
}
