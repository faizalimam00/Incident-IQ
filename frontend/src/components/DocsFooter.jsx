import React from 'react';
import { useLocation, NavLink } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';

export const DocsFooter = ({ sidebarItems }) => {
    const location = useLocation();

    // Flatten items to finding prev/next
    const flatItems = React.useMemo(() => {
        return sidebarItems.flatMap(section => section.items);
    }, [sidebarItems]);

    const currentIndex = flatItems.findIndex(item => item.path === location.pathname);
    const prevItem = flatItems[currentIndex - 1];
    const nextItem = flatItems[currentIndex + 1];

    if (currentIndex === -1) return null;

    return (
        <div className="mt-16 border-t border-border pt-10 flex justify-between">
            {prevItem ? (
                <NavLink
                    to={prevItem.path}
                    className="inline-flex items-center justify-center rounded-lg border border-border bg-surface h-10 px-4 py-2 text-sm font-medium text-content hover:border-brand/50 hover:text-brand transition-colors group"
                >
                    <ChevronRight className="mr-2 h-4 w-4 rotate-180 group-hover:-translate-x-1 transition-transform" />
                    {prevItem.title}
                </NavLink>
            ) : (
                <div /> // Spacer
            )}

            {nextItem && (
                <NavLink
                    to={nextItem.path}
                    className="inline-flex items-center justify-center rounded-lg border border-border bg-surface h-10 px-4 py-2 text-sm font-medium text-content hover:border-brand/50 hover:text-brand transition-colors group"
                >
                    {nextItem.title}
                    <ChevronRight className="ml-2 h-4 w-4 group-hover:translate-x-1 transition-transform" />
                </NavLink>
            )}
        </div>
    );
};
