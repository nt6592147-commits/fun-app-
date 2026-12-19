import { Component, type ErrorInfo, type ReactNode } from 'react';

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
    console.error('Unhandled UI Error:', error, info);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#FAF9FC] dark:bg-[#0D0B14] px-6 py-12">
          <div className="max-w-md w-full rounded-2xl bg-white dark:bg-[#161321] border border-[#E7E2F2] dark:border-[#2A2440] p-8 text-center">
            <h1 className="font-display text-2xl font-semibold text-[#141122] dark:text-[#F4F2FA]">
              Something went wrong
            </h1>
            <p className="mt-3 text-sm text-[#5C5570] dark:text-[#A69EC0] leading-relaxed">
              We ran into a temporary issue loading this screen. Try refreshing the page.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-medium transition-colors"
            >
              Reload page
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
