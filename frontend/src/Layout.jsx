import React, { useState, useEffect, useCallback } from 'react';
import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom';
import clsx from 'clsx';
import Tooltip from '@mui/material/Tooltip';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Divider from '@mui/material/Divider';
import ListItemIcon from '@mui/material/ListItemIcon';
import MuiBadge from '@mui/material/Badge';
import Avatar from '@mui/material/Avatar';
import Chip from '@mui/material/Chip';
import {
    LayoutDashboard, AlertCircle, Users as UsersIcon, Layers, BookOpen,
    Bell, LogOut, Menu as MenuIcon, X, Plus, PanelLeftClose, PanelLeftOpen,
    ChevronDown, ExternalLink,
} from 'lucide-react';
import { useAuth } from './contexts/AuthContext';
import { Brand } from './components/Brand';
import { IconButton, PrimaryButton } from './components/ui/Button';
import { StatusBadge } from './components/ui/Badge';
import { timeAgo, initials } from './lib/format';
import api from './api/axios';

/*
 * Navigation is grouped so the sidebar reads as an information architecture
 * rather than a flat list. Group labels are hidden when collapsed — a rail of
 * icons under a truncated caption is noise.
 */
const NAV_GROUPS = [
    {
        label: 'Operations',
        items: [
            { label: 'Overview', to: '/app', icon: LayoutDashboard, end: true },
            { label: 'Incidents', to: '/app/incidents', icon: AlertCircle },
        ],
    },
    {
        label: 'Configuration',
        items: [
            { label: 'Responders', to: '/app/users', icon: UsersIcon },
            { label: 'Clusters', to: '/app/clusters', icon: Layers },
        ],
    },
    {
        label: 'Resources',
        items: [
            { label: 'Documentation', to: '/docs', icon: BookOpen, external: true },
        ],
    },
];

const COLLAPSE_KEY = 'iq_sidebar_collapsed';

function pageTitle(pathname) {
    if (pathname.startsWith('/app/incidents')) return 'Incidents';
    if (pathname.startsWith('/app/users')) return 'Responders';
    if (pathname.startsWith('/app/clusters')) return 'Clusters';
    if (pathname.startsWith('/app/policies')) return 'Escalation Policies (deprecated)';
    return 'Overview';
}

/* --------------------------------- sidebar -------------------------------- */

function NavItem({ item, collapsed, onNavigate }) {
    const link = (
        <NavLink
            to={item.to}
            end={item.end}
            onClick={onNavigate}
            className={({ isActive }) =>
                clsx(
                    'group relative flex min-h-10 items-center gap-3 rounded-lg text-sm font-medium',
                    'transition-colors duration-150 focus-visible:outline-none',
                    'focus-visible:ring-2 focus-visible:ring-focusring focus-visible:ring-offset-1 focus-visible:ring-offset-surface',
                    collapsed ? 'w-10 justify-center px-0' : 'px-3 py-2',
                    isActive && !item.external
                        ? 'bg-brand-soft text-brand'
                        : 'text-content-secondary hover:bg-surface-hover hover:text-content'
                )
            }
        >
            {({ isActive }) => (
                <>
                    {/* Active marker sits outside the pill so it reads as a
                        position indicator on the rail, not part of the button. */}
                    {isActive && !item.external && !collapsed && (
                        <span
                            className="absolute -left-3 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-brand"
                            aria-hidden="true"
                        />
                    )}
                    <item.icon
                        size={18}
                        strokeWidth={isActive && !item.external ? 2.25 : 1.85}
                        className="shrink-0"
                        aria-hidden="true"
                    />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                    {!collapsed && item.external && (
                        <ExternalLink size={13} className="ml-auto shrink-0 text-content-tertiary" aria-hidden="true" />
                    )}
                </>
            )}
        </NavLink>
    );

    // Collapsed icons lose their label, so the tooltip becomes the only name.
    return collapsed ? (
        <Tooltip title={item.label} placement="right">
            {link}
        </Tooltip>
    ) : (
        link
    );
}

function SidebarNav({ collapsed, onNavigate }) {
    return (
        <nav
            className={clsx('flex-1 overflow-y-auto overflow-x-hidden py-4', collapsed ? 'px-4' : 'px-3')}
            aria-label="Primary"
        >
            {NAV_GROUPS.map((group, index) => (
                <div key={group.label} className={clsx(index > 0 && (collapsed ? 'mt-4 border-t border-border pt-4' : 'mt-6'))}>
                    {!collapsed && (
                        <p className="mb-1.5 px-3 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-content-tertiary">
                            {group.label}
                        </p>
                    )}
                    <div className={clsx('flex flex-col gap-0.5', collapsed && 'items-center')}>
                        {group.items.map((item) => (
                            <NavItem key={item.to} item={item} collapsed={collapsed} onNavigate={onNavigate} />
                        ))}
                    </div>
                </div>
            ))}
        </nav>
    );
}

/** Live incident count, shown as a status footer when the sidebar is open. */
function SidebarStatus({ collapsed, activeCount }) {
    const calm = activeCount === 0;
    const dotClass = calm ? 'bg-resolved' : 'bg-triggered';

    if (collapsed) {
        return (
            <Tooltip title={calm ? 'All clear' : `${activeCount} active`} placement="right">
                <div className="flex justify-center py-3">
                    <span className={clsx('h-2 w-2 rounded-full', dotClass)} aria-hidden="true" />
                    <span className="sr-only">{calm ? 'All clear' : `${activeCount} active incidents`}</span>
                </div>
            </Tooltip>
        );
    }

    return (
        <div className="mx-3 mb-1 flex items-center gap-2.5 rounded-lg border border-border bg-surface-muted px-3 py-2.5">
            <span className={clsx('h-2 w-2 shrink-0 rounded-full', dotClass, !calm && 'animate-pulse')} aria-hidden="true" />
            <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-content">
                    {calm ? 'All clear' : `${activeCount} active`}
                </p>
                <p className="truncate text-[11px] text-content-tertiary">
                    {calm ? 'No open incidents' : 'Incidents need attention'}
                </p>
            </div>
        </div>
    );
}

/* --------------------------------- header --------------------------------- */

function NotificationsMenu({ count, alerts }) {
    const [anchor, setAnchor] = useState(null);
    const navigate = useNavigate();
    const close = () => setAnchor(null);

    const go = (id) => {
        close();
        navigate(id ? `/app/incidents/${id}` : '/app/incidents');
    };

    return (
        <>
            <IconButton
                label={`Recent alerts${count ? `, ${count} active` : ''}`}
                onClick={(e) => setAnchor(e.currentTarget)}
                aria-haspopup="menu"
                aria-expanded={!!anchor}
            >
                <MuiBadge
                    badgeContent={count}
                    max={99}
                    color="error"
                    slotProps={{ badge: { sx: { fontSize: 10, height: 16, minWidth: 16, fontWeight: 700 } } }}
                >
                    <Bell size={18} />
                </MuiBadge>
            </IconButton>

            <Menu
                anchorEl={anchor}
                open={!!anchor}
                onClose={close}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                transformOrigin={{ vertical: 'top', horizontal: 'right' }}
                slotProps={{ paper: { sx: { width: 340 } } }}
            >
                <div className="flex items-center justify-between px-3 pb-2 pt-1">
                    <span className="text-sm font-semibold text-content">Recent alerts</span>
                    <Chip label={`${count} active`} size="small" variant="outlined" sx={{ height: 20, fontSize: 11 }} />
                </div>
                <Divider />

                {alerts.length ? (
                    alerts.map((a) => (
                        <MenuItem
                            key={a.id}
                            onClick={() => go(a.id)}
                            sx={{ display: 'block', whiteSpace: 'normal', py: 1.25, mt: 0.5 }}
                        >
                            <div className="flex items-center justify-between gap-2">
                                <StatusBadge status={a.status} />
                                <span className="tabular text-xs text-content-tertiary">{timeAgo(a.created_at)}</span>
                            </div>
                            <p className="mt-1.5 line-clamp-2 text-sm text-content">{a.title}</p>
                        </MenuItem>
                    ))
                ) : (
                    <p className="px-4 py-8 text-center text-sm text-content-tertiary">No recent alerts</p>
                )}

                <Divider sx={{ mt: 0.5 }} />
                <MenuItem onClick={() => go(null)} sx={{ justifyContent: 'center', color: 'primary.main', fontWeight: 600, mt: 0.5 }}>
                    View all incidents
                </MenuItem>
            </Menu>
        </>
    );
}

function UserMenu({ user, onSignOut }) {
    const [anchor, setAnchor] = useState(null);
    const close = () => setAnchor(null);
    if (!user) return null;

    return (
        <>
            <button
                onClick={(e) => setAnchor(e.currentTarget)}
                className="flex items-center gap-2 rounded-lg p-1 pr-2 text-left transition-colors hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focusring"
                aria-haspopup="menu"
                aria-expanded={!!anchor}
                aria-label="Account menu"
            >
                <Avatar sx={{ width: 30, height: 30, fontSize: 12, fontWeight: 700, bgcolor: 'primary.light', color: 'primary.main' }}>
                    {initials(user.name)}
                </Avatar>
                <span className="hidden text-sm font-medium text-content sm:block">{user.name}</span>
                <ChevronDown size={15} className="hidden text-content-tertiary sm:block" aria-hidden="true" />
            </button>

            <Menu
                anchorEl={anchor}
                open={!!anchor}
                onClose={close}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                transformOrigin={{ vertical: 'top', horizontal: 'right' }}
                slotProps={{ paper: { sx: { width: 240 } } }}
            >
                <div className="px-3 pb-2 pt-1">
                    <p className="truncate text-sm font-semibold text-content">{user.name}</p>
                    <p className="truncate text-xs text-content-tertiary">{user.email}</p>
                    {user.role && (
                        <Chip
                            label={user.role}
                            size="small"
                            variant="outlined"
                            sx={{ mt: 1, height: 20, fontSize: 10, letterSpacing: '0.06em', textTransform: 'uppercase' }}
                        />
                    )}
                </div>
                <Divider />
                <MenuItem onClick={onSignOut} sx={{ mt: 0.5, color: 'error.main' }}>
                    <ListItemIcon sx={{ minWidth: 30, color: 'inherit' }}>
                        <LogOut size={16} aria-hidden="true" />
                    </ListItemIcon>
                    Sign out
                </MenuItem>
            </Menu>
        </>
    );
}

/* ---------------------------------- shell --------------------------------- */

const Layout = () => {
    const { user, logout } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();

    const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSE_KEY) === '1');
    const [mobileOpen, setMobileOpen] = useState(false);
    const [activeCount, setActiveCount] = useState(0);
    const [alerts, setAlerts] = useState([]);

    useEffect(() => {
        localStorage.setItem(COLLAPSE_KEY, collapsed ? '1' : '0');
    }, [collapsed]);

    // Close the mobile drawer whenever the route changes.
    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setMobileOpen(false);
    }, [location.pathname]);

    // Single 15s poll for the notification bell / active count.
    useEffect(() => {
        if (!user) return undefined;
        let cancelled = false;
        const load = async () => {
            try {
                const { data } = await api.get('/stats/summary');
                if (cancelled) return;
                setActiveCount(data.active_count ?? 0);
                setAlerts(data.latest_alerts || []);
            } catch (err) {
                // Non-critical: a failed poll should not disrupt the UI.
                console.error('Failed to refresh alerts', err);
            }
        };
        load();
        const id = setInterval(load, 15000);
        return () => {
            cancelled = true;
            clearInterval(id);
        };
    }, [user]);

    const handleSignOut = useCallback(() => {
        logout();
        navigate('/login');
    }, [logout, navigate]);

    const createIncident = () => navigate('/app/incidents', { state: { openCreate: true } });

    const collapseLabel = collapsed ? 'Expand sidebar' : 'Collapse sidebar';

    return (
        <div className="min-h-screen bg-app text-content">
            {/* Skip link for keyboard users */}
            <a
                href="#main-content"
                className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[300] focus:rounded-lg focus:bg-brand focus:px-3 focus:py-2 focus:text-sm focus:text-white"
            >
                Skip to content
            </a>

            {/* Desktop sidebar */}
            <aside
                className={clsx(
                    'fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-border bg-surface',
                    'transition-[width] duration-300 ease-[cubic-bezier(.22,1,.36,1)] lg:flex',
                    collapsed ? 'w-sidebar-collapsed' : 'w-sidebar'
                )}
            >
                <div className={clsx('flex h-header shrink-0 items-center border-b border-border', collapsed ? 'justify-center px-0' : 'px-4')}>
                    <Brand showWordmark={!collapsed} />
                </div>

                <SidebarNav collapsed={collapsed} />

                <div className="shrink-0 border-t border-border pb-2 pt-2">
                    <SidebarStatus collapsed={collapsed} activeCount={activeCount} />
                    <div className={clsx('pt-1', collapsed ? 'flex justify-center px-4' : 'px-3')}>
                        <Tooltip title={collapsed ? collapseLabel : ''} placement="right">
                            <button
                                onClick={() => setCollapsed((c) => !c)}
                                className={clsx(
                                    'flex min-h-10 items-center gap-3 rounded-lg text-sm font-medium text-content-secondary',
                                    'transition-colors hover:bg-surface-hover hover:text-content',
                                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focusring',
                                    collapsed ? 'w-10 justify-center' : 'w-full px-3 py-2'
                                )}
                                aria-label={collapseLabel}
                                aria-pressed={collapsed}
                            >
                                {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
                                {!collapsed && <span>Collapse</span>}
                            </button>
                        </Tooltip>
                    </div>
                </div>
            </aside>

            {/* Mobile drawer */}
            {mobileOpen && (
                <div className="fixed inset-0 z-50 lg:hidden">
                    <div className="absolute inset-0 bg-content/40 backdrop-blur-[2px] animate-fade-in" onClick={() => setMobileOpen(false)} aria-hidden="true" />
                    <aside
                        className="nav-drawer absolute inset-y-0 left-0 flex w-[272px] flex-col border-r border-border bg-surface shadow-lg"
                        role="dialog"
                        aria-modal="true"
                        aria-label="Navigation"
                    >
                        <div className="flex h-header shrink-0 items-center justify-between border-b border-border px-4">
                            <Brand />
                            <IconButton label="Close navigation" size="sm" onClick={() => setMobileOpen(false)}>
                                <X size={18} />
                            </IconButton>
                        </div>
                        <SidebarNav collapsed={false} onNavigate={() => setMobileOpen(false)} />
                        <div className="shrink-0 border-t border-border py-2">
                            <SidebarStatus collapsed={false} activeCount={activeCount} />
                        </div>
                    </aside>
                </div>
            )}

            {/* Main column */}
            <div
                className={clsx(
                    'flex min-h-screen flex-col transition-[padding] duration-300 ease-[cubic-bezier(.22,1,.36,1)]',
                    collapsed ? 'lg:pl-sidebar-collapsed' : 'lg:pl-sidebar'
                )}
            >
                <header className="sticky top-0 z-30 flex h-header items-center gap-2 border-b border-border bg-surface/85 px-4 backdrop-blur-xl">
                    <IconButton label="Open navigation" onClick={() => setMobileOpen(true)} className="lg:hidden">
                        <MenuIcon size={18} />
                    </IconButton>

                    <div className="min-w-0 flex-1">
                        <h1 className="truncate text-[15px] font-semibold tracking-tight text-content">
                            {pageTitle(location.pathname)}
                        </h1>
                    </div>

                    <PrimaryButton size="sm" onClick={createIncident} className="hidden sm:inline-flex">
                        <Plus size={16} aria-hidden="true" /> Create incident
                    </PrimaryButton>
                    <IconButton label="Create incident" onClick={createIncident} variant="primary" className="sm:hidden">
                        <Plus size={18} />
                    </IconButton>

                    <NotificationsMenu count={activeCount} alerts={alerts} />
                    <UserMenu user={user} onSignOut={handleSignOut} />
                </header>

                <main id="main-content" className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
                    <div className="mx-auto w-full max-w-content">
                        <Outlet />
                    </div>
                </main>
            </div>
        </div>
    );
};

export default Layout;
