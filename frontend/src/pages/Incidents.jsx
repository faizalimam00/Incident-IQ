import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import clsx from 'clsx';
import {
    Plus, Search, BellOff, Bell, Inbox, ChevronRight, X,
} from 'lucide-react';
import api from '../api/axios';
import {
    PageHeader, PrimaryButton, SecondaryButton, GhostButton, IconButton,
    StatusBadge, SeverityBadge, Modal, ConfirmDialog, SelectField, Field,
    TextInput, Textarea, Select, TableSkeleton, EmptyState, ErrorState, useToast,
} from '../components/ui';
import { formatDateTime, shortId, errorMessage } from '../lib/format';

const STATUS_FILTERS = [
    { label: 'All', value: '' },
    { label: 'Triggered', value: 'TRIGGERED' },
    { label: 'Acknowledged', value: 'ACKNOWLEDGED' },
    { label: 'Resolved', value: 'RESOLVED' },
    { label: 'Silenced', value: 'SILENCED' },
];

const SILENCE_DURATIONS = [
    { label: '30 minutes', value: '30' },
    { label: '1 hour', value: '60' },
    { label: '4 hours', value: '240' },
    { label: '12 hours', value: '720' },
    { label: '24 hours', value: '1440' },
    { label: '1 week', value: '10080' },
    { label: 'Indefinite', value: 'indefinite' },
];

const EMPTY_FORM = { title: '', description: '', policy_id: '', incident_id: '' };

const Incidents = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const toast = useToast();

    const [groups, setGroups] = useState([]);
    const [policies, setPolicies] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);
    const [filters, setFilters] = useState({ status: '', policy_id: '', q: '' });
    const [searchInput, setSearchInput] = useState('');
    const [pendingId, setPendingId] = useState(null);

    // Create incident
    const [createOpen, setCreateOpen] = useState(false);
    const [form, setForm] = useState(EMPTY_FORM);
    const [formErrors, setFormErrors] = useState({});
    const [creating, setCreating] = useState(false);
    const [confirmTrigger, setConfirmTrigger] = useState(false);

    // Silence
    const [silenceTarget, setSilenceTarget] = useState(null); // group
    const [silenceForm, setSilenceForm] = useState({ duration: '60', reason: '' });
    const [silencing, setSilencing] = useState(false);

    // Unsilence
    const [unsilenceTarget, setUnsilenceTarget] = useState(null); // group

    const openedFromNav = useRef(false);

    const fetchData = useCallback(async () => {
        setLoading(true);
        setError(false);
        try {
            const params = { grouped: true };
            if (filters.status) params.status = filters.status;
            if (filters.policy_id) params.policy_id = filters.policy_id;
            if (filters.q) params.q = filters.q;
            const [incidentsRes, policiesRes] = await Promise.all([
                api.get('/ui/incidents/', { params }),
                api.get('/policies/'),
            ]);
            setGroups(incidentsRes.data || []);
            setPolicies(policiesRes.data || []);
        } catch (err) {
            console.error('Failed to load incidents', err);
            setError(true);
        } finally {
            setLoading(false);
        }
    }, [filters]);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    // Debounce the free-text search into the active filters.
    useEffect(() => {
        const t = setTimeout(() => {
            setFilters((f) => (f.q === searchInput ? f : { ...f, q: searchInput }));
        }, 300);
        return () => clearTimeout(t);
    }, [searchInput]);

    // Open the create modal when arriving from the global "Create incident" action.
    useEffect(() => {
        if (location.state?.openCreate && !openedFromNav.current) {
            openedFromNav.current = true;
            setCreateOpen(true);
            navigate(location.pathname, { replace: true, state: {} });
        }
    }, [location, navigate]);

    const hasFilters = filters.status || filters.policy_id || filters.q;

    const clearFilters = () => {
        setSearchInput('');
        setFilters({ status: '', policy_id: '', q: '' });
    };

    const openGroup = (group) =>
        navigate(`/app/incidents/group/${encodeURIComponent(group.title)}`, { state: { group } });

    /* ------------------------------- Create ------------------------------- */
    const validateForm = () => {
        const errs = {};
        if (!form.policy_id) errs.policy_id = 'Select an escalation policy';
        if (!form.title.trim()) errs.title = 'Title is required';
        if (!form.description.trim()) errs.description = 'Description is required';
        setFormErrors(errs);
        return Object.keys(errs).length === 0;
    };

    const submitCreate = async (trigger) => {
        setCreating(true);
        try {
            const payload = {
                title: form.title.trim(),
                description: form.description.trim(),
                policy_id: form.policy_id,
                trigger,
            };
            if (form.incident_id.trim()) payload.incident_id = form.incident_id.trim();
            const { data } = await api.post('/ui/incidents/trigger', payload);
            toast.success(trigger ? 'Incident created and escalation triggered' : 'Incident created');
            setCreateOpen(false);
            setForm(EMPTY_FORM);
            setFormErrors({});
            if (trigger && data?.id) {
                navigate(`/app/incidents/${data.id}`);
            } else {
                fetchData();
            }
        } catch (err) {
            toast.error(errorMessage(err, 'Failed to create incident'));
        } finally {
            setCreating(false);
            setConfirmTrigger(false);
        }
    };

    const handleCreateNoTrigger = () => {
        if (validateForm()) submitCreate(false);
    };
    const handleCreateWithTrigger = () => {
        if (validateForm()) setConfirmTrigger(true);
    };

    /* ------------------------------ Silence ------------------------------- */
    const openSilence = (group) => {
        setSilenceForm({ duration: '60', reason: '' });
        setSilenceTarget(group);
    };

    const submitSilence = async () => {
        if (!silenceTarget) return;
        setSilencing(true);
        try {
            const body = { reason: silenceForm.reason || null };
            body.duration_minutes =
                silenceForm.duration === 'indefinite' ? null : parseInt(silenceForm.duration, 10);
            await api.post(`/ui/incidents/${silenceTarget.most_recent.id}/silence`, body);
            toast.success(`Silenced "${silenceTarget.title}"`);
            setSilenceTarget(null);
            fetchData();
        } catch (err) {
            toast.error(errorMessage(err, 'Failed to silence incident'));
        } finally {
            setSilencing(false);
        }
    };

    const submitUnsilence = async () => {
        if (!unsilenceTarget) return;
        const group = unsilenceTarget;
        setPendingId(group.title);
        try {
            await api.post(`/ui/incidents/${group.most_recent.id}/unsilence`);
            toast.success(`Unsilenced "${group.title}"`);
            setUnsilenceTarget(null);
            fetchData();
        } catch (err) {
            toast.error(errorMessage(err, 'Failed to unsilence incident'));
        } finally {
            setPendingId(null);
        }
    };

    /* ------------------------------- Render ------------------------------- */
    const policyName = (group) => group.policy?.name || '—';

    const RowActions = ({ group }) => {
        const silenced = group.most_recent?.is_silenced;
        const busy = pendingId === group.title;
        return (
            <div className="flex items-center justify-end gap-1">
                {silenced ? (
                    <SecondaryButton
                        size="sm"
                        loading={busy}
                        onClick={() => setUnsilenceTarget(group)}
                    >
                        <Bell size={14} aria-hidden="true" /> Unsilence
                    </SecondaryButton>
                ) : (
                    <SecondaryButton size="sm" onClick={() => openSilence(group)}>
                        <BellOff size={14} aria-hidden="true" /> Silence
                    </SecondaryButton>
                )}
                <IconButton label={`Open ${group.title}`} size="sm" onClick={() => openGroup(group)}>
                    <ChevronRight size={16} />
                </IconButton>
            </div>
        );
    };

    const renderContent = () => {
        if (loading) return <TableSkeleton rows={6} cols={5} />;
        if (error) {
            return (
                <ErrorState
                    title="Couldn't load incidents"
                    description="The incident list failed to load. Check your connection and try again."
                    onRetry={fetchData}
                />
            );
        }
        if (groups.length === 0) {
            return hasFilters ? (
                <EmptyState
                    icon={Search}
                    title="No matching incidents"
                    description="No incidents match the current filters. Try clearing them to see everything."
                    action={<SecondaryButton onClick={clearFilters}>Clear filters</SecondaryButton>}
                />
            ) : (
                <EmptyState
                    icon={Inbox}
                    title="No incidents yet"
                    description="When alerts arrive or you create an incident, it will appear here."
                    action={
                        <PrimaryButton onClick={() => setCreateOpen(true)}>
                            <Plus size={16} aria-hidden="true" /> Create incident
                        </PrimaryButton>
                    }
                />
            );
        }

        return (
            <>
                {/* Desktop table */}
                <div className="surface-card hidden overflow-hidden md:block">
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-content-tertiary">
                                <th scope="col" className="px-4 py-3 font-medium">Incident</th>
                                <th scope="col" className="px-4 py-3 font-medium">Severity</th>
                                <th scope="col" className="px-4 py-3 font-medium">Status</th>
                                <th scope="col" className="px-4 py-3 font-medium">Policy</th>
                                <th scope="col" className="px-4 py-3 font-medium">Last activity</th>
                                <th scope="col" className="px-4 py-3 text-right font-medium">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                            {groups.map((group) => (
                                <tr key={group.title} className="hover:bg-surface-hover/60">
                                    <td className="px-4 py-3">
                                        <div className="flex items-start gap-2">
                                            {group.count > 1 && (
                                                <span
                                                    className="mt-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-surface-hover px-1.5 text-xs font-semibold text-content-secondary"
                                                    title={`${group.count} occurrences`}
                                                >
                                                    {group.count}
                                                </span>
                                            )}
                                            <button
                                                onClick={() => openGroup(group)}
                                                className="min-w-0 text-left"
                                            >
                                                <span className="block truncate font-medium text-content hover:text-brand">
                                                    {group.title}
                                                </span>
                                                <span className="mt-0.5 flex items-center gap-2 text-xs text-content-tertiary">
                                                    <span className="tabular">#{shortId(group.most_recent?.id)}</span>
                                                    <span className="truncate">{group.most_recent?.description}</span>
                                                </span>
                                            </button>
                                        </div>
                                    </td>
                                    <td className="px-4 py-3">
                                        <SeverityBadge severity={group.most_recent?.severity} />
                                    </td>
                                    <td className="px-4 py-3">
                                        <StatusBadge status={group.overall_status} />
                                    </td>
                                    <td className="px-4 py-3 text-content-secondary">{policyName(group)}</td>
                                    <td className="px-4 py-3 tabular text-content-secondary">
                                        {formatDateTime(group.most_recent?.created_at)}
                                    </td>
                                    <td className="px-4 py-3">
                                        <RowActions group={group} />
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                {/* Mobile cards */}
                <div className="space-y-3 md:hidden">
                    {groups.map((group) => (
                        <div key={group.title} className="surface-card p-4">
                            <button onClick={() => openGroup(group)} className="w-full text-left">
                                <div className="flex items-center gap-2">
                                    <StatusBadge status={group.overall_status} />
                                    <SeverityBadge severity={group.most_recent?.severity} />
                                    {group.count > 1 && (
                                        <span className="ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-surface-hover px-1.5 text-xs font-semibold text-content-secondary">
                                            {group.count}
                                        </span>
                                    )}
                                </div>
                                <p className="mt-2 font-medium text-content">{group.title}</p>
                                <p className="mt-0.5 line-clamp-2 text-sm text-content-secondary">
                                    {group.most_recent?.description}
                                </p>
                                <p className="mt-2 flex items-center gap-2 text-xs text-content-tertiary">
                                    <span>{policyName(group)}</span>
                                    <span aria-hidden="true">·</span>
                                    <span className="tabular">{formatDateTime(group.most_recent?.created_at)}</span>
                                </p>
                            </button>
                            <div className="mt-3 border-t border-border pt-3">
                                <RowActions group={group} />
                            </div>
                        </div>
                    ))}
                </div>
            </>
        );
    };

    return (
        <div>
            <PageHeader
                title="Incidents"
                description="Active incident work queue across every escalation policy."
                actions={
                    <PrimaryButton onClick={() => setCreateOpen(true)}>
                        <Plus size={16} aria-hidden="true" /> Create incident
                    </PrimaryButton>
                }
            />

            {/* Filters */}
            <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by status">
                    {STATUS_FILTERS.map((s) => (
                        <button
                            key={s.value || 'all'}
                            onClick={() => setFilters((f) => ({ ...f, status: s.value }))}
                            aria-pressed={filters.status === s.value}
                            className={clsx(
                                'h-8 rounded-md px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focusring',
                                filters.status === s.value
                                    ? 'bg-brand/10 text-brand'
                                    : 'text-content-secondary hover:bg-surface-hover hover:text-content'
                            )}
                        >
                            {s.label}
                        </button>
                    ))}
                </div>

                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <div className="relative">
                        <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-content-tertiary" aria-hidden="true" />
                        <TextInput
                            type="search"
                            aria-label="Search incidents"
                            placeholder="Search incidents…"
                            value={searchInput}
                            onChange={(e) => setSearchInput(e.target.value)}
                            className="w-full pl-9 sm:w-64"
                        />
                    </div>
                    <Select
                        aria-label="Filter by policy"
                        value={filters.policy_id}
                        onChange={(e) => setFilters((f) => ({ ...f, policy_id: e.target.value }))}
                        className="sm:w-52"
                    >
                        <option value="">All policies</option>
                        {policies.map((p) => (
                            <option key={p.id} value={p.id}>{p.name}</option>
                        ))}
                    </Select>
                    {hasFilters && (
                        <GhostButton onClick={clearFilters} aria-label="Clear all filters">
                            <X size={15} aria-hidden="true" /> Clear
                        </GhostButton>
                    )}
                </div>
            </div>

            {!loading && !error && (
                <p className="mb-3 text-sm text-content-tertiary" aria-live="polite">
                    {groups.length} {groups.length === 1 ? 'incident' : 'incidents'}
                </p>
            )}

            {renderContent()}

            {/* Create incident modal */}
            <Modal
                open={createOpen}
                onClose={() => !creating && setCreateOpen(false)}
                title="Create incident"
                description="Create an incident, optionally triggering phone escalation to responders."
                size="lg"
                footer={
                    <>
                        <SecondaryButton onClick={() => setCreateOpen(false)} disabled={creating}>
                            Cancel
                        </SecondaryButton>
                        <SecondaryButton onClick={handleCreateNoTrigger} loading={creating}>
                            Create incident
                        </SecondaryButton>
                        <PrimaryButton onClick={handleCreateWithTrigger} disabled={creating}>
                            <Bell size={15} aria-hidden="true" /> Create &amp; trigger escalation
                        </PrimaryButton>
                    </>
                }
            >
                <div className="space-y-4">
                    <SelectField
                        label="Escalation policy"
                        required
                        value={form.policy_id}
                        onChange={(e) => setForm((f) => ({ ...f, policy_id: e.target.value }))}
                        error={formErrors.policy_id}
                    >
                        <option value="">Select a policy…</option>
                        {policies.map((p) => (
                            <option key={p.id} value={p.id}>{p.name}</option>
                        ))}
                    </SelectField>

                    <Field label="Title" htmlFor="inc-title" required error={formErrors.title}>
                        <TextInput
                            id="inc-title"
                            placeholder="Short summary of what's happening"
                            value={form.title}
                            invalid={!!formErrors.title}
                            onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                        />
                    </Field>

                    <Field label="Description" htmlFor="inc-desc" required error={formErrors.description}>
                        <Textarea
                            id="inc-desc"
                            rows={3}
                            placeholder="What is affected, impact, and any context…"
                            value={form.description}
                            invalid={!!formErrors.description}
                            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                        />
                    </Field>

                    <Field
                        label="Custom incident ID"
                        htmlFor="inc-id"
                        optional
                        hint="Leave blank to auto-generate an ID."
                    >
                        <TextInput
                            id="inc-id"
                            placeholder="e.g. INC-1042"
                            value={form.incident_id}
                            onChange={(e) => setForm((f) => ({ ...f, incident_id: e.target.value }))}
                        />
                    </Field>
                </div>
            </Modal>

            <ConfirmDialog
                open={confirmTrigger}
                onClose={() => setConfirmTrigger(false)}
                onConfirm={() => submitCreate(true)}
                title="Trigger phone escalation?"
                description="This creates the incident and immediately starts calling responders on the selected policy. They may receive a phone call within seconds."
                confirmLabel="Create & trigger"
                loading={creating}
            />

            {/* Silence modal */}
            <Modal
                open={!!silenceTarget}
                onClose={() => !silencing && setSilenceTarget(null)}
                title="Silence incident"
                description={silenceTarget ? `"${silenceTarget.title}"` : ''}
                footer={
                    <>
                        <SecondaryButton onClick={() => setSilenceTarget(null)} disabled={silencing}>
                            Cancel
                        </SecondaryButton>
                        <PrimaryButton onClick={submitSilence} loading={silencing}>
                            <BellOff size={15} aria-hidden="true" /> Silence
                        </PrimaryButton>
                    </>
                }
            >
                <div className="space-y-4">
                    <div className="rounded-md border border-border bg-app px-3 py-2.5 text-sm text-content-secondary">
                        Silencing mutes <span className="font-medium text-content">every open incident</span> that shares
                        this title, and new incidents with the same title may inherit the active silence.
                    </div>
                    <SelectField
                        label="Duration"
                        value={silenceForm.duration}
                        onChange={(e) => setSilenceForm((s) => ({ ...s, duration: e.target.value }))}
                    >
                        {SILENCE_DURATIONS.map((d) => (
                            <option key={d.value} value={d.value}>{d.label}</option>
                        ))}
                    </SelectField>
                    <Field label="Reason" htmlFor="silence-reason" optional>
                        <Textarea
                            id="silence-reason"
                            rows={3}
                            placeholder="Why is this being silenced?"
                            value={silenceForm.reason}
                            onChange={(e) => setSilenceForm((s) => ({ ...s, reason: e.target.value }))}
                        />
                    </Field>
                </div>
            </Modal>

            <ConfirmDialog
                open={!!unsilenceTarget}
                onClose={() => setUnsilenceTarget(null)}
                onConfirm={submitUnsilence}
                title="Unsilence incident?"
                description={
                    unsilenceTarget
                        ? `Escalation for "${unsilenceTarget.title}" will resume if it is still open. Note: unsilencing currently applies to the most recent incident in the group.`
                        : ''
                }
                confirmLabel="Unsilence"
                loading={pendingId === unsilenceTarget?.title}
            />
        </div>
    );
};

export default Incidents;
