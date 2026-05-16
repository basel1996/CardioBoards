import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { Toaster } from 'sonner';
import { ErrorBoundary } from './ErrorBoundary.tsx';
import { logger } from './utils/logger.ts';
import { ThemeProvider } from './contexts/ThemeContext';

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').then(
      registration => {
        logger.info('ServiceWorker registration successful with scope: ', registration.scope);
      },
      err => {
        logger.error('ServiceWorker registration failed: ', err);
      }
    );
  });
}

// Global error handlers to ensure all crashes are logged
window.onerror = function (message, source, lineno, colno, error) {
  logger.error('Global error:', { message, source, lineno, colno, stack: error?.stack });
};

window.onunhandledrejection = function (event) {
  logger.error('Unhandled promise rejection:', event.reason);
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <ThemeProvider>
        <App />
        <Toaster position="top-center" richColors />
      </ThemeProvider>
    </ErrorBoundary>
  </StrictMode>,
);
