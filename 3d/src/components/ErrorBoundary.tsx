import React from 'react';
import { RotateCcw, AlertTriangle } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  public state: State = { hasError: false, message: '' };

  public static getDerivedStateFromError(error: Error): State {
    let readable = error.message || 'An unexpected error occurred.';
    try {
      const parsed = JSON.parse(error.message);
      if (parsed?.error) readable = String(parsed.error);
    } catch {
      // Keep original message
    }
    return { hasError: true, message: readable };
  }

  public componentDidCatch(error: Error): void {
    console.error('Velt ErrorBoundary:', error);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#121212] text-white flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#181818] rounded-xl p-8 velt-shadow-heavy text-center">
            <div className="w-12 h-12 rounded-full bg-[#f3727f]/15 text-[#f3727f] flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-bold mb-2">Something went wrong</h1>
            <p className="text-sm text-[#b3b3b3] mb-6 leading-relaxed">{this.state.message}</p>
            <button
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="inline-flex items-center gap-2 rounded-full bg-[#1ed760] text-[#121212] px-6 py-2.5 velt-pill-label hover:bg-[#3be477] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Reload View
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
