import { Component, type ErrorInfo, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { AppShell } from './app/AppShell.tsx';
import './index.css';

const useLegacyUi =
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).get('ui') === 'old';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  stack: string;
}

class RootErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '', stack: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || String(error),
      stack: error?.stack || '',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[MeoCamStudio ErrorBoundary]', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            minHeight: '100vh',
            background: '#141418',
            color: '#f5f2eb',
            padding: '32px',
            fontFamily: 'system-ui, sans-serif',
          }}
        >
          <h2 style={{ color: '#fbbf24', fontSize: '20px', fontWeight: 700, marginBottom: '8px' }}>
            Ứng dụng gặp lỗi khi hiển thị kịch bản
          </h2>
          <p style={{ color: '#fca5a5', fontSize: '14px', marginBottom: '12px' }}>
            {this.state.message}
          </p>
          <pre
            style={{
              background: '#0b0b0e',
              border: '1px solid #333',
              borderRadius: '8px',
              padding: '12px',
              fontSize: '12px',
              overflowX: 'auto',
              whiteSpace: 'pre-wrap',
              color: '#d6d3d1',
              marginBottom: '16px',
            }}
          >
            {this.state.stack}
          </pre>
          <button
            onClick={() => window.location.reload()}
            style={{
              background: '#f59e0b',
              color: '#111',
              border: 'none',
              borderRadius: '8px',
              padding: '8px 16px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Tải lại trang
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <RootErrorBoundary>
    {useLegacyUi ? <App /> : <AppShell />}
  </RootErrorBoundary>
);
