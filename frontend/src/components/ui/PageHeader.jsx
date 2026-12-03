import React from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import clsx from 'clsx';

/** Breadcrumb trail. `items` = [{ label, to? }]. Last item is current page. */
export const Breadcrumbs = ({ items = [], className }) => {
    if (!items.length) return null;
    return (
        <nav aria-label="Breadcrumb" className={clsx('flex items-center gap-1 text-sm', className)}>
            <ol className="flex items-center gap-1">
                {items.map((item, i) => {
                    const last = i === items.length - 1;
                    return (
                        <li key={i} className="flex items-center gap-1">
                            {item.to && !last ? (
                                <Link to={item.to} className="text-content-secondary hover:text-content transition-colors">
                                    {item.label}
                                </Link>
                            ) : (
                                <span className={last ? 'font-medium text-content' : 'text-content-secondary'} aria-current={last ? 'page' : undefined}>
                                    {item.label}
                                </span>
                            )}
                            {!last && <ChevronRight size={14} className="text-content-tertiary" aria-hidden="true" />}
                        </li>
                    );
                })}
            </ol>
        </nav>
    );
};

/** Consistent page heading block with optional description and actions. */
export const PageHeader = ({ title, description, actions, breadcrumbs, className }) => (
    <div className={clsx('mb-6', className)}>
        {breadcrumbs && <Breadcrumbs items={breadcrumbs} className="mb-3" />}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
                <h1 className="text-xl font-semibold tracking-tight text-content">{title}</h1>
                {description && <p className="mt-1 text-sm text-content-secondary">{description}</p>}
            </div>
            {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
        </div>
    </div>
);

export default PageHeader;
