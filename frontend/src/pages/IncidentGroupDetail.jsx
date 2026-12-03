import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useParams, useLocation, useNavigate } from 'react-router-dom';
import {
    Layers, AlertCircle, UserCheck, CheckCircle2, BellOff, Info, Clock,
} from 'lucide-react';
import api from '../api/axios';
import {
    PageHeader, PrimaryButton, SecondaryButton, Button,
    StatusBadge, StatCard, Modal, ConfirmDialog, Field, Select, Textarea,
    Skeleton, ErrorState, useToast,
} from '../components/ui';
import { formatDateTime, shortId, errorMessage } from '../lib/format';
import { normalizeStatus } from '../lib/status';

const SILENCE_DURATIONS = [
    { label: '30 minutes', value: '30' },
    { label: '1 hour', value: '60' },
    { label: '4 hours', value: '240' },
    { label: '12 hours', value: '720' },
    { label: '24 hours', value: '1440' },
    { label: '1 week', value: '10080' },
    { label: 'Indefinite', value: '' },
];

const rawStatusOf = (incident) => incident.status?.value || incident.status;

const IncidentGroupDetail = () => {
    const { title } = useParams();
    const location = useLocation();
    const navigate = useNavigate();
    const toast = useToast();

    const [group, setGroup] = useState(location.state?.group || null);
    const [loading, setLoading] = useState(!location.state?.group);
    const [notFound, setNotFound] = useState(false);

    const [showSilence, setShowSilence] = useState(false);
    const [silenceForm, setSilenceForm] = useState({ duration: '60', reason: '' });
    const [confirmResolve, setConfirmResolve] = useState(false);
    const [pending, setPending] = useState(null); // 'silence' | 'resolve-group' | incidentId

    const decodedTitle = decodeURIComponent(title);

    const fetchGroup = useCallback(async () => {
        try {
            setLoading((prev) => (group ? false : prev));
            const { data } = await api.get('/ui/incidents/', {
                params: { grouped: true, _t: Date.now() },
            });
            const match = data.find((g) => g.title === decodedTitle);
            if (!match) setNotFound(true);
            setGroup(match || null);
        } catch (err) {
            console.error('Failed to load incident group', err);
            if (!group) setNotFound(true);
        } finally {
            setLoading(false);
        }
    }, [decodedTitle, group]);

    useEffect(() => {
        fetchGroup();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [decodedTitle]);

    // Split occurrences into sessions at RESOLVED boundaries (newest first).
    const sessions = useMemo(() => {
        if (!group?.incidents) return [];
        const result = [];
        let current = [];
        group.incidents.forEach((incident) => {
            if (rawStatusOf(incident) === 'RESOLVED') {
                if (current.length) {
                    result.push(current);
                    current = [];
                }
                current.push(incident);
            } else {
                current.push(incident);
            }
        });
        if (current.length) result.push(current);
        return result;
    }, [group]);

    const runAction = async (key, request, successMsg) => {
        setPending(key);
        try {
            await request();
            await fetchGroup();
            toast.success(successMsg);
            return true;
        } catch (err) {
            toast.error(errorMessage(err));
            return false;
        } finally {
            setPending(null);
        }
    };

    const handleResolveGroup = async () => {
        const ok = await runAction(
            'resolve-group',
            () => api.post('/ui/incidents/resolve-group', { title: group.title }),
            'Open incidents resolved'
        );
        if (ok) setConfirmResolve(false);
    };

    const handleSilence = async (e) => {
        e.preventDefault();
        const ok = await runAction(
            'silence',
            () =>
                api.post(`/ui/incidents/${group.most_recent.id}/silence`, {
                    duration_minutes: silenceForm.duration ? parseInt(silenceForm.duration, 10) : null,
                    reason: silenceForm.reason || null,
                }),
            'Incident group silenced'
        );
        if (ok) {
            setShowSilence(false);
            setSilenceForm({ duration: '60', reason: '' });
        }
    };

    const handleAck = (incidentId) =>
        runAction(incidentId, () => api.post(`/ui/incidents/${incidentId}/ack`), 'Incident acknowledged');

    const handleResolve = (incidentId) =>
        runAction(incidentId, () => api.post(`/ui/incidents/${incidentId}/resolve`), 'Incident resolved');

    if (loading) {
        return (
            <div className="space-y-4">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-9 w-1/2" />
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                    {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[92px]" />)}
                </div>
                <Skeleton className="h-64" />
            </div>
        );
    }

    if (notFound || !group) {
        return (
            <ErrorState
                title="Incident group not found"
                description="No open or historical incidents match this title."
                onRetry={fetchGroup}
            />
        );
    }

    const counts = group.status_counts || {};
    const openCount =
        (counts.TRIGGERED || 0) + (counts.CALLING || 0) + (counts.NEW || 0) + (counts.FAILED || 0);
    const isResolvedOverall = group.overall_status === 'RESOLVED';

    return (
        <div>
            <PageHeader
                breadcrumbs={[{ label: 'Incidents', to: '/app/incidents' }, { label: 'Group' }]}
                title={group.title}
                description={
                    <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-content-secondary">
                        <span className="inline-flex items-center gap-1.5">
                            <Clock size={14} aria-hidden="true" /> Last triggered {formatDateTime(group.most_recent?.created_at)}
                        </span>
                    </span>
                }
                actions={
                    <div className="flex flex-wrap items-center gap-2">
                        {!isResolvedOverall && (
                            <SecondaryButton onClick={() => setShowSilence(true)}>
                                <BellOff size={16} aria-hidden="true" /> Silence group
                            </SecondaryButton>
                        )}
                        {!isResolvedOverall && openCount > 0 && (
                            <Button variant="destructive-outline" onClick={() => setConfirmResolve(true)}>
                                <CheckCircle2 size={16} aria-hidden="true" /> Resolve open incidents
                            </Button>
                        )}
                    </div>
                }
            />

            <div className="mb-6 flex flex-wrap items-center gap-2">
                <StatusBadge status={group.overall_status} />
                {group.policy?.name && (
                    <span className="text-sm text-content-secondary">Policy: {group.policy.name}</span>
                )}
            </div>

            {group.most_recent?.description && (
                <p className="mb-6 max-w-3xl text-sm leading-relaxed text-content-secondary">
                    {group.most_recent.description}
                </p>
            )}

            {/* Explanatory note about grouping + silence scope */}
            <div className="mb-6 flex gap-3 rounded-lg border border-border bg-surface-muted p-4">
                <Info size={16} className="mt-0.5 shrink-0 text-brand" aria-hidden="true" />
                <p className="text-sm text-content-secondary">
                    Incidents sharing this exact title are grouped together. <span className="text-content">Silencing</span> mutes
                    every open incident in the group, and new matching incidents may inherit an active silence.
                    Unsilencing currently applies to a single incident.
                </p>
            </div>

            {/* Stats reflect the latest session */}
            <div className="mb-8 grid grid-cols-2 gap-4 sm:grid-cols-4">
                <StatCard label="Occurrences" value={group.count} icon={Layers} token="brand" />
                <StatCard label="Open" value={openCount} icon={AlertCircle} token="triggered" />
                <StatCard label="Acknowledged" value={counts.ACKNOWLEDGED || 0} icon={UserCheck} token="acknowledged" />
                <StatCard label="Resolved" value={counts.RESOLVED || 0} icon={CheckCircle2} token="resolved" />
            </div>

            {/* Sessions */}
            <div className="space-y-8">
                {sessions.map((session, sessionIndex) => {
                    const isLatest = sessionIndex === 0;
                    const sessionResolved = rawStatusOf(session[0]) === 'RESOLVED';
                    return (
                        <section key={sessionIndex} className={isLatest ? '' : 'opacity-80'}>
                            {!isLatest && (
                                <div className="mb-4 flex items-center gap-3">
                                    <span className="h-px flex-1 bg-border" />
                                    <span className="rounded border border-border bg-surface-muted px-2 py-0.5 text-xs font-medium uppercase tracking-wide text-content-tertiary">
                                        Earlier session · {formatDateTime(session[0].created_at)}
                                    </span>
                                    <span className="h-px flex-1 bg-border" />
                                </div>
                            )}
                            <div className="surface-card overflow-hidden">
                                <div className="flex items-center justify-between border-b border-border px-5 py-3">
                                    <h2 className="flex items-center gap-2 text-sm font-semibold text-content">
                                        {isLatest && !sessionResolved ? (
                                            <><span className="h-2 w-2 rounded-full bg-triggered" aria-hidden="true" /> Active session</>
                                        ) : (
                                            <><CheckCircle2 size={15} className="text-content-tertiary" aria-hidden="true" /> Resolved session</>
                                        )}
                                    </h2>
                                    <span className="text-xs tabular text-content-tertiary">{session.length} occurrence{session.length !== 1 ? 's' : ''}</span>
                                </div>
                                <ol className="divide-y divide-border">
                                    {session.map((incident) => {
                                        const raw = rawStatusOf(incident);
                                        const isOpen = normalizeStatus(raw) === 'TRIGGERED';
                                        const busy = pending === incident.id;
                                        return (
                                            <li key={incident.id} className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                                                <div className="min-w-0">
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <StatusBadge incident={incident} />
                                                        <span className="font-mono text-xs text-content-tertiary">#{shortId(incident.id)}</span>
                                                    </div>
                                                    <p className="mt-1 text-sm text-content-secondary">
                                                        Triggered {formatDateTime(incident.created_at)}
                                                        {incident.acknowledged_by && (
                                                            <span> · Acknowledged by <span className="text-content">{incident.acknowledged_by}</span></span>
                                                        )}
                                                    </p>
                                                </div>
                                                <div className="flex shrink-0 flex-wrap items-center gap-2">
                                                    {isLatest && isOpen && (
                                                        <SecondaryButton size="sm" onClick={() => handleAck(incident.id)} loading={busy}>
                                                            Acknowledge
                                                        </SecondaryButton>
                                                    )}
                                                    {isLatest && raw !== 'RESOLVED' && (
                                                        <SecondaryButton size="sm" onClick={() => handleResolve(incident.id)} loading={busy}>
                                                            Resolve
                                                        </SecondaryButton>
                                                    )}
                                                    <SecondaryButton
                                                        size="sm"
                                                        onClick={() => navigate(`/app/incidents/${incident.id}`, { state: { incident } })}
                                                    >
                                                        Details
                                                    </SecondaryButton>
                                                </div>
                                            </li>
                                        );
                                    })}
                                </ol>
                            </div>
                        </section>
                    );
                })}
            </div>

            {/* Silence modal */}
            <Modal
                open={showSilence}
                onClose={() => setShowSilence(false)}
                title="Silence this group"
                description="Silencing mutes every open incident that shares this title. New matching incidents may inherit the silence."
                footer={
                    <>
                        <SecondaryButton onClick={() => setShowSilence(false)}>Cancel</SecondaryButton>
                        <PrimaryButton form="group-silence-form" type="submit" loading={pending === 'silence'}>
                            <BellOff size={16} aria-hidden="true" /> Silence group
                        </PrimaryButton>
                    </>
                }
            >
                <form id="group-silence-form" onSubmit={handleSilence} className="space-y-4">
                    <Field label="Duration" htmlFor="group-silence-duration">
                        <Select
                            id="group-silence-duration"
                            value={silenceForm.duration}
                            onChange={(e) => setSilenceForm((f) => ({ ...f, duration: e.target.value }))}
                        >
                            {SILENCE_DURATIONS.map((d) => (
                                <option key={d.label} value={d.value}>{d.label}</option>
                            ))}
                        </Select>
                    </Field>
                    <Field label="Reason" htmlFor="group-silence-reason" optional>
                        <Textarea
                            id="group-silence-reason"
                            value={silenceForm.reason}
                            onChange={(e) => setSilenceForm((f) => ({ ...f, reason: e.target.value }))}
                            placeholder="Why are you silencing this group?"
                        />
                    </Field>
                </form>
            </Modal>

            <ConfirmDialog
                open={confirmResolve}
                onClose={() => setConfirmResolve(false)}
                onConfirm={handleResolveGroup}
                loading={pending === 'resolve-group'}
                title="Resolve all open incidents?"
                description="This resolves every open incident in this group and stops any active escalation. This cannot be undone."
                confirmLabel="Resolve open incidents"
            />
        </div>
    );
};

export default IncidentGroupDetail;
