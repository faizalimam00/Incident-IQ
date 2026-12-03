import React from 'react';
import { AlertTriangle } from 'lucide-react';

/** Top-level error boundary so a render error never leaves a blank screen. */
class ErrorBoundary extends React.Component {
    constructor(props) {
        super(props);
        this.state = { hasError: false };
    }

    static getDerivedStateFromError() {
        return { hasError: true };
    }

    componentDidCatch(error, info) {
        // Surface for debugging without leaking to end users.
        console.error('Unhandled UI error:', error, info);
    }

    handleReload = () => {
        this.setState({ hasError: false });
        window.location.reload();
    };

    render() {
        if (!this.state.hasError) return this.props.children;
        return (
            <div className="flex min-h-screen items-center justify-center bg-app p-6">
                <div className="surface-card max-w-md p-8 text-center">
                    <span className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-danger/10 text-danger">
                        <AlertTriangle size={24} aria-hidden="true" />
                    </span>
                    <h1 className="text-lg font-semibold text-content">Something went wrong</h1>
                    <p className="mt-1 text-sm text-content-secondary">
                        The interface hit an unexpected error. Reloading usually resolves it.
                    </p>
                    <button
                        onClick={this.handleReload}
                        className="mt-5 inline-flex h-9 items-center rounded-md bg-brand px-4 text-sm font-medium text-white hover:bg-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focusring focus-visible:ring-offset-2 focus-visible:ring-offset-app"
                    >
                        Reload
                    </button>
                </div>
            </div>
        );
    }
}

export default ErrorBoundary;
