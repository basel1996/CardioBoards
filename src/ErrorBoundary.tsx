import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertCircle, Mail, RefreshCw } from 'lucide-react';
import { logger } from './utils/logger';

interface Props {
  children?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    logger.error('Uncaught component error:', error.message, errorInfo.componentStack);
  }

  private handleEmailLogs = () => {
    // mailto links have size limits, so we only send the last few logs or truncate it
    let logsText = logger.getLogs(50);
    if (logsText.length > 1500) {
      logsText = logsText.substring(logsText.length - 1500);
    }
    const mailto = `mailto:bd23102014@gmail.com?subject=CardioSim Error Logs&body=${encodeURIComponent(
      "Hello,\n\nI encountered the following error in the app:\n\n" + 
      (this.state.error?.message || "Unknown error") + "\n\nLogs:\n" + logsText
    )}`;
    
    try {
      const a = document.createElement('a');
      a.href = mailto;
      a.target = '_blank'; 
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch (e) {
      window.top?.location.replace(mailto);
    }
  };

  private handleReload = () => {
    this.setState({ hasError: false, error: null });
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-page flex items-center justify-center p-4">
          <div className="bg-surface p-6 rounded-2xl shadow-xl max-w-lg w-full text-center space-y-6">
            <div className="mx-auto w-16 h-16 bg-danger-bg rounded-full flex items-center justify-center">
              <AlertCircle className="w-8 h-8 text-danger" />
            </div>
            
            <div>
              <h1 className="text-2xl font-bold text-text-main mb-2">Something went wrong</h1>
              <p className="text-text-muted text-opacity-90 text-sm">
                We've encountered an unexpected error. Please help us fix it by sending the error logs!
              </p>
            </div>
            
            <div className="bg-page p-4 rounded-lg text-left overflow-auto max-h-32 text-xs font-mono text-text-main text-opacity-90">
              {this.state.error?.message || "An unknown error occurred."}
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <button 
                onClick={this.handleReload}
                className="flex-1 bg-page text-text-main text-opacity-90 py-2.5 px-4 rounded-lg font-semibold hover:bg-border transition-colors flex items-center justify-center gap-2"
              >
                <RefreshCw className="w-4 h-4" />
                Reload App
              </button>
              <button
                onClick={this.handleEmailLogs}
                className="flex-1 bg-primary text-primary-fg py-2.5 px-4 rounded-lg font-semibold hover:bg-primary-hover transition-colors flex items-center justify-center gap-2"
              >
                <Mail className="w-4 h-4" />
                Email Logs
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
