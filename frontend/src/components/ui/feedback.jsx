import React from 'react';
import clsx from 'clsx';
import CircularProgress from '@mui/material/CircularProgress';
import MuiSkeleton from '@mui/material/Skeleton';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { SecondaryButton } from './Button';

export const Spinner = ({ size = 20, className, label = 'Loading' }) => (
    <span role="status" aria-live="polite" className={clsx('inline-flex', className)}>
        <CircularProgress size={size} thickness={4.5} aria-hidden="true" />
        <span className="sr-only">{label}</span>
    </span>
);

/** Layout-preserving skeleton block. Sizing still comes from the caller. */
export const Skeleton = ({ className }) => (
    <MuiSkeleton
        variant="rectangular"
        className={className}
        aria-hidden="true"
        sx={{ borderRadius: 'var(--radius)' }}
    />
);

/** A full table skeleton with N rows. */
export const TableSkeleton = ({ rows = 6, cols = 4 }) => (
    <div className="surface-card overflow-hidden" aria-hidden="true">
        <div className="border-b border-border p-3">
            <Skeleton className="h-4 w-40" />
        </div>
        <div className="divide-y divide-border">
            {Array.from({ length: rows }).map((_, r) => (
                <div key={r} className="flex items-center gap-4 p-4">
                    {Array.from({ length: cols }).map((_, c) => (
                        <Skeleton key={c} className={clsx('h-4', c === 0 ? 'w-1/3' : 'w-24')} />
                    ))}
                </div>
            ))}
        </div>
    </div>
);

export const CardGridSkeleton = ({ count = 4 }) => (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-hidden="true">
        {Array.from({ length: count }).map((_, i) => (
            <Skeleton key={i} className="h-[92px]" />
        ))}
    </div>
);

/** Explains *why* a view is empty and offers one relevant next action. */
export const EmptyState = ({ icon: Icon, title, description, action, className }) => (
    <div className={clsx('surface-card empty-grid flex flex-col items-center px-6 py-14 text-center', className)}>
        {Icon && (
            <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-brand-soft text-brand ring-1 ring-inset ring-brand/15">
                <Icon size={24} aria-hidden="true" />
            </span>
        )}
        <h3 className="text-base font-semibold text-content">{title}</h3>
        {description && <p className="mt-1 max-w-md text-sm text-content-secondary">{description}</p>}
        {action && <div className="mt-5">{action}</div>}
    </div>
);

/** Error state with an optional retry. */
export const ErrorState = ({ title = 'Unable to load data', description, onRetry, className }) => (
    <div className={clsx('surface-card flex flex-col items-center px-6 py-14 text-center', className)}>
        <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-danger/10 text-danger ring-1 ring-inset ring-danger/20">
            <AlertTriangle size={24} aria-hidden="true" />
        </span>
        <h3 className="text-base font-semibold text-content">{title}</h3>
        {description && <p className="mt-1 max-w-md text-sm text-content-secondary">{description}</p>}
        {onRetry && (
            <SecondaryButton className="mt-5" onClick={onRetry}>
                <RefreshCw size={15} aria-hidden="true" /> Retry
            </SecondaryButton>
        )}
    </div>
);
