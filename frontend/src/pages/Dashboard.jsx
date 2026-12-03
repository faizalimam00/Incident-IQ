import React, {
    Suspense, lazy, useCallback, useEffect, useLayoutEffect, useRef, useState,
} from 'react';
import { useNavigate } from 'react-router-dom';
import gsap from 'gsap';
import {
    Activity, UserCheck, BellOff, Shield, Plus, ArrowUpRight,
    CheckCircle2, Clock3,
} from 'lucide-react';
import api from '../api/axios';
import {
    PageHeader, PrimaryButton, StatCard, StatusBadge, SeverityBadge,
    EmptyState, ErrorState, CardGridSkeleton, Skeleton,
} from '../components/ui';
import { formatDateTime, shortId } from '../lib/format';
import DashboardFilters from '../components/DashboardFilters';
import DashboardCharts from '../components/DashboardCharts';

const SystemHealthVisual = lazy(() => import('../components/dashboard/SystemHealthVisual'));

const Dashboard = () => {
    const navigate = useNavigate();
    const rootRef = useRef(null);
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);
    const [filters, setFilters] = useState({ days: 7, status: 'ALL' });
    const [show3d, setShow3d] = useState(false);

    const fetchData = useCallback(async () => {
        setLoading(true);
        setError(false);
        try {
            const params = new URLSearchParams({ days: filters.days, status: filters.status });
            const { data: res } = await api.get(`/dashboard?${params.toString()}`);
            setData(res);
        } catch (err) {
            console.error('Failed to load dashboard', err);
            setError(true);
        } finally {
            setLoading(false);
        }
    }, [filters]);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    useEffect(() => {
        const query = window.matchMedia('(min-width: 1100px) and (prefers-reduced-motion: no-preference)');
        const update = () => setShow3d(query.matches);
        update();
        query.addEventListener('change', update);
        return () => query.removeEventListener('change', update);
    }, []);

    useLayoutEffect(() => {
        if (!data || !rootRef.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            return undefined;
        }
        const context = gsap.context(() => {
            gsap.fromTo(
                '.dashboard-card',
                { autoAlpha: 0, y: 14, scale: 0.985 },
                {
                    autoAlpha: 1,
                    y: 0,
                    scale: 1,
                    duration: 0.46,
                    stagger: 0.055,
                    ease: 'power2.out',
                    clearProps: 'opacity,visibility,transform',
                }
            );
        }, rootRef);
        return () => context.revert();
    }, [data]);

    const createIncident = () => navigate('/app/incidents', { state: { openCreate: true } });

    const header = (
        <PageHeader
            title="Overview"
            description="Live operational picture across incidents, escalation and responders."
            actions={<DashboardFilters filters={filters} setFilters={setFilters} />}
        />
    );

    if (error) {
        return (
            <div>
                {header}
                <ErrorState
                    title="Couldn't load the dashboard"
                    description="The overview data failed to load. Check your connection and try again."
                    onRetry={fetchData}
                />
            </div>
        );
    }

    if (loading || !data) {
        return (
            <div>
                {header}
                <CardGridSkeleton count={4} />
                <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
                    <Skeleton className="h-[312px] lg:col-span-2" />
                    <Skeleton className="h-[312px]" />
                </div>
                <Skeleton className="mt-4 h-[120px]" />
                <Skeleton className="mt-6 h-64" />
            </div>
        );
    }

    const { kpis, recent_incidents: recent = [] } = data;
    const today = new Intl.DateTimeFormat(undefined, {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
    }).format(new Date());

    return (
        <div ref={rootRef}>
            {header}

            <section className="dashboard-card glass-panel mb-5 overflow-hidden rounded-2xl p-1">
                <div className="grid gap-1 lg:grid-cols-[1.55fr_0.7fr]">
                    <div className="relative overflow-hidden rounded-xl bg-[linear-gradient(135deg,rgba(255,255,255,.92),rgba(244,248,246,.78))] px-5 py-6 sm:px-7 sm:py-7">
                        <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-brand/10 blur-3xl" aria-hidden="true" />
                        <div className="relative">
                            <span className="inline-flex items-center gap-2 rounded-full border border-resolved/20 bg-resolved/10 px-3 py-1 text-xs font-semibold text-resolved">
                                <span className="relative flex h-2 w-2" aria-hidden="true">
                                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-resolved opacity-30" />
                                    <span className="relative inline-flex h-2 w-2 rounded-full bg-resolved" />
                                </span>
                                Live operations
                            </span>
                            <h2 className="mt-4 max-w-xl text-2xl font-semibold tracking-tight text-content sm:text-3xl">
                                Your response network is ready.
                            </h2>
                            <p className="mt-2 max-w-xl text-sm leading-relaxed text-content-secondary">
                                Escalation services are available, voice routing is online, and every responder
                                workflow is being monitored in real time.
                            </p>
                            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3 text-xs text-content-secondary">
                                <span className="inline-flex items-center gap-1.5">
                                    <CheckCircle2 size={15} className="text-resolved" aria-hidden="true" />
                                    Voice service online
                                </span>
                                <span className="inline-flex items-center gap-1.5">
                                    <Clock3 size={15} className="text-brand" aria-hidden="true" />
                                    {today}
                                </span>
                            </div>
                        </div>
                    </div>
                    <div className="hidden lg:block">
                        {show3d ? (
                            <Suspense fallback={<div className="h-full min-h-[210px] animate-pulse rounded-xl bg-brand/10" />}>
                                <SystemHealthVisual />
                            </Suspense>
                        ) : (
                            <div className="flex h-full min-h-[210px] items-center justify-center rounded-xl bg-brand px-6 text-center text-sm font-medium text-white">
                                Connected response network
                            </div>
                        )}
                    </div>
                </div>
            </section>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard label="Active incidents" value={kpis.running} icon={Activity} token="triggered" />
                <StatCard label="Acknowledged" value={kpis.acked} icon={UserCheck} token="acknowledged" />
                <StatCard label="Silenced" value={kpis.silenced || 0} icon={BellOff} token="silenced" />
                <StatCard label="Escalation policies" value={kpis.policies} icon={Shield} token="brand" />
            </div>

            <div className="mt-4">
                <DashboardCharts data={data} />
            </div>

            <RecentIncidents incidents={recent} onOpen={(id) => navigate(`/app/incidents/${id}`)} onCreate={createIncident} />
        </div>
    );
};

const RecentIncidents = ({ incidents, onOpen, onCreate }) => (
    <section className="mt-6">
        <h2 className="mb-3 text-sm font-semibold text-content">Recent incidents</h2>

        {incidents.length === 0 ? (
            <EmptyState
                className="dashboard-card glass-panel"
                icon={Activity}
                title="No incidents in this period"
                description="Nothing has fired for the selected time range. Create one manually to test escalation."
                action={
                    <PrimaryButton size="sm" onClick={onCreate}>
                        <Plus size={16} aria-hidden="true" /> Create incident
                    </PrimaryButton>
                }
            />
        ) : (
            <div className="dashboard-card glass-panel overflow-hidden rounded-2xl">
                {/* Desktop table */}
                <table className="hidden w-full text-sm md:table">
                    <thead>
                        <tr className="border-b border-border text-left text-xs font-medium uppercase tracking-wide text-content-tertiary">
                            <th scope="col" className="px-4 py-3">Status</th>
                            <th scope="col" className="px-4 py-3">Incident</th>
                            <th scope="col" className="px-4 py-3">Severity</th>
                            <th scope="col" className="px-4 py-3">Last activity</th>
                            <th scope="col" className="px-4 py-3"><span className="sr-only">Open</span></th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                        {incidents.map((inc) => (
                            <tr
                                key={inc.id}
                                onClick={() => onOpen(inc.id)}
                                className="cursor-pointer transition-colors hover:bg-surface-hover"
                            >
                                <td className="px-4 py-3 align-top">
                                    <StatusBadge incident={inc} />
                                </td>
                                <td className="px-4 py-3">
                                    <button
                                        onClick={(e) => { e.stopPropagation(); onOpen(inc.id); }}
                                        className="text-left font-medium text-content hover:text-brand focus-visible:outline-none focus-visible:underline"
                                    >
                                        {inc.title}
                                    </button>
                                    <span className="ml-2 tabular text-xs text-content-tertiary">#{shortId(inc.id)}</span>
                                    {inc.description && (
                                        <p className="mt-0.5 line-clamp-1 max-w-md text-xs text-content-secondary">{inc.description}</p>
                                    )}
                                </td>
                                <td className="px-4 py-3 align-top"><SeverityBadge severity={inc.severity} /></td>
                                <td className="px-4 py-3 align-top tabular text-content-secondary">
                                    {formatDateTime(inc.updated_at || inc.created_at)}
                                </td>
                                <td className="px-4 py-3 align-top text-right">
                                    <ArrowUpRight size={16} className="text-content-tertiary" aria-hidden="true" />
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>

                {/* Mobile cards */}
                <ul className="divide-y divide-border md:hidden">
                    {incidents.map((inc) => (
                        <li key={inc.id}>
                            <button
                                onClick={() => onOpen(inc.id)}
                                className="flex w-full flex-col gap-2 px-4 py-3 text-left hover:bg-surface-hover"
                            >
                                <div className="flex items-center justify-between gap-2">
                                    <StatusBadge incident={inc} />
                                    <span className="tabular text-xs text-content-tertiary">{formatDateTime(inc.updated_at || inc.created_at)}</span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <span className="font-medium text-content">{inc.title}</span>
                                    <span className="tabular text-xs text-content-tertiary">#{shortId(inc.id)}</span>
                                </div>
                                <SeverityBadge severity={inc.severity} />
                            </button>
                        </li>
                    ))}
                </ul>
            </div>
        )}
    </section>
);

export default Dashboard;
