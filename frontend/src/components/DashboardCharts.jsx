import React from 'react';
import {
    AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts';
import { TrendingUp, PieChart, BarChart3 } from 'lucide-react';
import { getSeverityConfig } from '../lib/status';

// Hex values mirror the design tokens so Recharts (which needs literal colors)
// stays in sync with the rest of the UI.
const STATUS_HEX = {
    TRIGGERED: '#ef4444',
    ACKNOWLEDGED: '#f59e0b',
    SILENCED: '#64748b',
    RESOLVED: '#10b981',
};
const SEVERITY_HEX = {
    critical: '#f43f5e',
    high: '#f97316',
    medium: '#f59e0b',
    low: '#38bdf8',
    unknown: '#64748b',
};

const TREND_SERIES = [
    { key: 'RESOLVED', label: 'Resolved' },
    { key: 'ACKNOWLEDGED', label: 'Acknowledged' },
    { key: 'SILENCED', label: 'Silenced' },
    { key: 'TRIGGERED', label: 'Triggered' },
];

const ChartTooltip = ({ active, payload, label }) => {
    if (!active || !payload || !payload.length) return null;
    return (
        <div className="rounded-md border border-border-strong bg-surface px-3 py-2 shadow-lg">
            <p className="mb-1.5 text-xs font-semibold text-content">{label}</p>
            {payload
                .filter((e) => e.value > 0)
                .map((e) => (
                    <p key={e.name} className="flex items-center justify-between gap-4 text-xs text-content-secondary">
                        <span className="flex items-center gap-1.5">
                            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: e.color }} aria-hidden="true" />
                            {e.name}
                        </span>
                        <span className="font-semibold tabular text-content">{e.value}</span>
                    </p>
                ))}
        </div>
    );
};

const ChartCard = ({ title, subtitle, action, className = '', children }) => (
    <section className={`dashboard-card glass-panel flex flex-col rounded-2xl p-5 ${className}`}>
        <div className="flex items-start justify-between gap-3">
            <div>
                <h2 className="text-sm font-semibold text-content">{title}</h2>
                {subtitle && <p className="mt-0.5 text-xs text-content-tertiary">{subtitle}</p>}
            </div>
            {action}
        </div>
        <div className="mt-4 flex-1">{children}</div>
    </section>
);

/** Intentional empty panel: dotted texture + chip + primary/secondary copy. */
const EmptyPanel = ({ icon: Icon, title, hint, height = 'h-[240px]' }) => (
    <div className={`empty-grid flex ${height} flex-col items-center justify-center rounded-md border border-dashed border-border text-center`}>
        <span className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-surface-hover text-content-tertiary">
            {Icon && <Icon size={20} aria-hidden="true" />}
        </span>
        <p className="text-sm font-medium text-content-secondary">{title}</p>
        {hint && <p className="mt-0.5 text-xs text-content-tertiary">{hint}</p>}
    </div>
);

const Legend = ({ items }) => (
    <ul className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {items.map((s) => (
            <li key={s.label} className="flex items-center gap-1.5 text-[11px] text-content-secondary">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: s.color }} aria-hidden="true" />
                {s.label}
            </li>
        ))}
    </ul>
);

const IncidentTrend = ({ trends }) => {
    const hasData = trends.length > 0 && trends.some((d) => d.count > 0);
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const legendItems = TREND_SERIES.map((s) => ({ label: s.label, color: STATUS_HEX[s.key] }));
    return (
        <ChartCard
            title="Incident trend"
            subtitle="Volume over the selected period"
            className="lg:col-span-2"
            action={hasData ? <Legend items={legendItems} /> : null}
        >
            {hasData ? (
                <div className="h-[240px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={trends} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
                            <defs>
                                {TREND_SERIES.map((s) => (
                                    <linearGradient key={s.key} id={`fill-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="0%" stopColor={STATUS_HEX[s.key]} stopOpacity={0.22} />
                                        <stop offset="100%" stopColor={STATUS_HEX[s.key]} stopOpacity={0} />
                                    </linearGradient>
                                ))}
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e1e6e3" />
                            <XAxis dataKey="date" tick={{ fill: '#6a7a75', fontSize: 11 }} axisLine={false} tickLine={false} dy={6} minTickGap={16} />
                            <YAxis allowDecimals={false} tick={{ fill: '#6a7a75', fontSize: 11 }} axisLine={false} tickLine={false} width={36} />
                            <Tooltip content={<ChartTooltip />} cursor={{ stroke: '#bec7c2' }} />
                            {TREND_SERIES.map((s) => (
                                <Area
                                    key={s.key}
                                    type="monotone"
                                    dataKey={s.key}
                                    name={s.label}
                                    stackId="1"
                                    stroke={STATUS_HEX[s.key]}
                                    strokeWidth={1.75}
                                    fill={`url(#fill-${s.key})`}
                                    isAnimationActive={!reduceMotion}
                                    animationDuration={520}
                                    animationEasing="ease-out"
                                />
                            ))}
                        </AreaChart>
                    </ResponsiveContainer>
                </div>
            ) : (
                <EmptyPanel
                    icon={TrendingUp}
                    title="No incidents in this period"
                    hint="Trend appears once incidents are recorded in this range."
                />
            )}
        </ChartCard>
    );
};

/** Horizontal bar with a text label + count — never color-only. */
const DistributionBar = ({ label, value, total, color }) => {
    const pct = total > 0 ? Math.round((value / total) * 100) : 0;
    return (
        <li>
            <div className="mb-1 flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 font-medium text-content">
                    <span className="h-2 w-2 rounded-sm" style={{ backgroundColor: color }} aria-hidden="true" />
                    {label}
                </span>
                <span className="tabular text-content-secondary">{value} · {pct}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-hover" role="presentation">
                <span
                    className="distribution-fill block h-full origin-left rounded-full"
                    style={{ width: `${pct}%`, backgroundColor: color }}
                />
            </div>
        </li>
    );
};

const StatusDistribution = ({ data }) => {
    const total = data.reduce((sum, d) => sum + d.value, 0);
    return (
        <ChartCard title="Status distribution" subtitle="Breakdown for the selected period">
            {data.length ? (
                <ul className="space-y-3.5">
                    {data.map((d) => (
                        <DistributionBar
                            key={d.name}
                            label={d.name.charAt(0) + d.name.slice(1).toLowerCase()}
                            value={d.value}
                            total={total}
                            color={STATUS_HEX[d.name] || '#64748b'}
                        />
                    ))}
                </ul>
            ) : (
                <EmptyPanel icon={PieChart} title="No status data" height="h-[200px]" />
            )}
        </ChartCard>
    );
};

const SeverityDistribution = ({ data }) => {
    const total = data.reduce((sum, d) => sum + d.value, 0);
    return (
        <ChartCard title="Severity distribution" subtitle="Breakdown for the selected period" className="lg:col-span-3">
            {data.length ? (
                <ul className="grid grid-cols-1 gap-x-8 gap-y-3.5 sm:grid-cols-2 lg:grid-cols-4">
                    {data.map((d) => {
                        const cfg = getSeverityConfig(d.name);
                        return (
                            <DistributionBar
                                key={d.name}
                                label={cfg.label}
                                value={d.value}
                                total={total}
                                color={SEVERITY_HEX[String(d.name).toLowerCase()] || SEVERITY_HEX.unknown}
                            />
                        );
                    })}
                </ul>
            ) : (
                <EmptyPanel icon={BarChart3} title="No severity data" height="h-[120px]" />
            )}
        </ChartCard>
    );
};

const DashboardCharts = ({ data }) => {
    const trends = data?.charts?.trends || [];
    const statusData = data?.charts?.status_distribution || [];
    const severityData = data?.charts?.severity_distribution || [];

    return (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <IncidentTrend trends={trends} />
            <StatusDistribution data={statusData} />
            <SeverityDistribution data={severityData} />
        </div>
    );
};

export default DashboardCharts;
