import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = { hasError: false, message: '' };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'An unexpected error occurred.' };
  }

  public componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Uncaught application error:', error, info);
  }

  public render() {
    if (this.state.hasError) {
      let readable = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed && typeof parsed.error === 'string') {
          readable = `${parsed.operationType?.toUpperCase() || 'DATA'} error on ${parsed.path || 'database'}: ${parsed.error}`;
        }
      } catch {
        // non-JSON error
      }
      return (
        <div className="min-h-screen workshop-backdrop flex items-center justify-center p-6">
          <div className="max-w-lg w-full parchment-slip p-8">
            <div className="flex items-center gap-3 text-[#8A2C22] mb-3">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h1 className="text-xl font-semibold font-display text-[#211B16]">
                Something interrupted Kalye Luma Workspace
              </h1>
            </div>
            <p className="text-sm text-[#594D43] mb-6 break-words">{readable}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#2D3E30] text-[#F9F6F0] text-sm font-semibold hover:bg-[#233226] transition-colors"
            >
              <RotateCcw className="w-4 h-4 text-[#E2B588]" />
              Reload Application
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
