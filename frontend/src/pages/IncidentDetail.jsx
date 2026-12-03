import React, { useEffect, useState, useCallback } from 'react';
import { useParams, useLocation, Link } from 'react-router-dom';
import {
    ArrowLeft, AlertCircle, PhoneCall, UserCheck, CheckCircle2, BellOff, Bell,
    Shield, Activity, Clock, ListTree, PhoneOff,
} from 'lucide-react';
import api from '../api/axios';
import { useAuth } from '../contexts/AuthContext';
import ContactAutocomplete from '../components/ContactAutocomplete';
import {
    PrimaryButton, SecondaryButton, Button,
    StatusBadge, SeverityBadge, SilencedBadge, Badge,
    Modal, ConfirmDialog, Field, Select, Textarea,
    Skeleton, ErrorState, EmptyState, useToast,
} from '../components/ui';
import { PageHeader } from '../components/ui/PageHeader';
import {
    formatDateTime, formatTime, timeAgo, durationSince, maskPhone, shortId,
    parseServerDate, errorMessage,
} from '../lib/format';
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

const TIMELINE_ICONS = {
    created: AlertCircle,
    call: PhoneCall,
    acknowledged: UserCheck,
    silenced: BellOff,
    unsilenced: Bell,
    resolved: CheckCircle2,
};

function parsePayload(incident) {
    if (!incident?.payload_json) return {};
    try {
        const parsed = JSON.parse(incident.payload_json);
        return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
        return {};
    }
}

function buildTimeline(incident) {
    const events = [];
    events.push({
        kind: 'created', token: 'triggered', time: incident.created_at,
        title: 'Incident created', detail: incident.title,
    });

    (incident.call_logs || []).forEach((log) => {
        const bits = [];
        if (log.status) bits.push(`Status: ${log.status}`);
        if (log.digits) bits.push(`Keypad: ${log.digits}`);
        events.push({
            kind: 'call', token: 'calling', time: log.created_at,
            title: `Called Level ${log.level ?? '?'} · ${maskPhone(log.to_number)}`,
            detail: bits.join(' · ') || 'Call placed',
        });
    });

    if (incident.acknowledged_by) {
        const meta = [];
        meta.push(`By ${incident.acknowledged_by}`);
        if (incident.ack_method) meta.push(incident.ack_method.replace(/_/g, ' '));
        if (incident.ack_level != null) meta.push(`Level ${incident.ack_level}`);
        events.push({
            kind: 'acknowledged', token: 'acknowledged', time: incident.updated_at,
            title: 'Acknowledged', detail: meta.join(' · '),
        });
    }

    if (incident.silenced_at) {
        const meta = [];
        if (incident.silenced_by) meta.push(`By ${incident.silenced_by}`);
        if (incident.silence_reason) meta.push(`“${incident.silence_reason}”`);
        if (incident.silenced_until) meta.push(`Until ${formatDateTime(incident.silenced_until)}`);
        events.push({
            kind: 'silenced', token: 'silenced', time: incident.silenced_at,
            title: 'Silenced', detail: meta.join(' · ') || 'Alerts muted',
        });
    }

    if (incident.unsilenced_at) {
        events.push({
            kind: 'unsilenced', token: 'brand', time: incident.unsilenced_at,
            title: 'Unsilenced',
            detail: incident.unsilenced_by ? `By ${incident.unsilenced_by}` : 'Alerts resumed',
        });
    }

    if ((incident.status?.value || incident.status) === 'RESOLVED') {
        events.push({
            kind: 'resolved', token: 'resolved', time: incident.updated_at,
            title: 'Resolved', detail: 'Incident closed',
        });
    }

    return events.sort((a, b) => {
        const ta = parseServerDate(a.time)?.getTime() ?? 0;
        const tb = parseServerDate(b.time)?.getTime() ?? 0;
        return ta - tb;
    });
}

const DetailRow = ({ label, children }) => (
    <div className="flex flex-col gap-0.5 border-b border-border py-2.5 last:border-0 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
        <span className="text-sm text-content-secondary">{label}</span>
        <span className="text-sm font-medium text-content sm:text-right">{children}</span>
    </div>
);

const IncidentDetail = () => {
    const { id } = useParams();
    const location = useLocation();
    const { user } = useAuth();
    const toast = useToast();

    const [incident, setIncident] = useState(location.state?.incident || null);
    const [loading, setLoading] = useState(!location.state?.incident);
    const [error, setError] = useState(null);
    const [pending, setPending] = useState(null); // 'ack' | 'resolve' | 'silence' | 'unsilence' | 'assign'

    const [showSilence, setShowSilence] = useState(false);
    const [silenceForm, setSilenceForm] = useState({ duration: '60', reason: '' });
    const [confirmResolve, setConfirmResolve] = useState(false);
    const [confirmUnsilence, setConfirmUnsilence] = useState(false);
    const [showAssign, setShowAssign] = useState(false);
    const [selectedResponder, setSelectedResponder] = useState(null);

    const fetchIncident = useCallback(
        async ({ silent = false } = {}) => {
            try {
                if (!silent && !incident) setLoading(true);
                const { data } = await api.get(`/ui/incidents/${id}`);
                setIncident(data);
                setError(null);
            } catch (err) {
                console.error(err);
                if (!incident) setError(errorMessage(err, 'Failed to load incident details.'));
            } finally {
                setLoading(false);
            }
        },
        [id, incident]
    );

    useEffect(() => {
        fetchIncident();
        const interval = setInterval(() => fetchIncident({ silent: true }), 30000);
        return () => clearInterval(interval);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [id]);

    const runAction = async (key, request, successMsg) => {
        setPending(key);
        try {
            await request();
            await fetchIncident({ silent: true });
            toast.success(successMsg);
            return true;
        } catch (err) {
            toast.error(errorMessage(err));
            return false;
        } finally {
            setPending(null);
        }
    };

    const handleAck = () =>
        runAction(
            'ack',
            () => api.post(`/ui/incidents/${id}/ack`, { acknowledged_by: user?.name || 'Web User' }),
            'Incident acknowledged'
        );

    const handleResolve = async () => {
        const ok = await runAction('resolve', () => api.post(`/ui/incidents/${id}/resolve`), 'Incident resolved');
        if (ok) setConfirmResolve(false);
    };

    const handleUnsilence = async () => {
        const ok = await runAction('unsilence', () => api.post(`/ui/incidents/${id}/unsilence`), 'Incident unsilenced');
        if (ok) setConfirmUnsilence(false);
    };

    const handleSilence = async (e) => {
        e.preventDefault();
        const ok = await runAction(
            'silence',
            () =>
                api.post(`/ui/incidents/${id}/silence`, {
                    duration_minutes: silenceForm.duration ? parseInt(silenceForm.duration, 10) : null,
                    reason: silenceForm.reason || null,
                }),
            'Incident silenced'
        );
        if (ok) {
            setShowSilence(false);
            setSilenceForm({ duration: '60', reason: '' });
        }
    };

    const handleAssign = async () => {
        if (!selectedResponder) return;
        const ok = await runAction(
            'assign',
            () => api.post(`/ui/incidents/${id}/assign`, { responder_name: selectedResponder.full_name }),
            'Responder assigned'
        );
        if (ok) {
            setShowAssign(false);
            setSelectedResponder(null);
        }
    };

    if (loading) {
        return (
            <div className="space-y-4">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-10 w-2/3" />
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                    <Skeleton className="h-64 lg:col-span-2" />
                    <Skeleton className="h-64" />
                </div>
            </div>
        );
    }

    if (error || !incident) {
        return (
            <ErrorState
                title={error || 'Incident not found'}
                description="This incident may have been resolved or removed."
                onRetry={() => fetchIncident()}
            />
        );
    }

    const rawStatus = incident.status?.value || incident.status;
    const isOpen = normalizeStatus(rawStatus) === 'TRIGGERED';
    const isResolved = rawStatus === 'RESOLVED';
    const showRawChip = ['NEW', 'CALLING', 'FAILED'].includes(rawStatus);

    const payload = parsePayload(incident);
    const source = payload.source || incident.source;
    const metadataEntries = Object.entries(payload).filter(
        ([k, v]) => !['description', 'source'].includes(k) && v != null && typeof v !== 'object'
    );

    const policy = incident.policy;
    const levels = policy
        ? [1, 2, 3]
              .map((n) => ({ level: n, name: policy[`l${n}_name`], phone: policy[`l${n}_phone`] }))
              .filter((l) => l.phone)
        : [];

    const timeline = buildTimeline(incident);
    const callLogs = [...(incident.call_logs || [])].sort(
        (a, b) => (parseServerDate(b.created_at)?.getTime() ?? 0) - (parseServerDate(a.created_at)?.getTime() ?? 0)
    );

    return (
        <div>
            <PageHeader
                breadcrumbs={[
                    { label: 'Incidents', to: '/app/incidents' },
                    { label: `#${shortId(incident.id)}` },
                ]}
                title={incident.title}
                description={
                    <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-content-secondary">
                        <span className="inline-flex items-center gap-1.5"><Clock size={14} aria-hidden="true" /> Created {formatDateTime(incident.created_at)}</span>
                        <span>Updated {timeAgo(incident.updated_at)}</span>
                        <span>Open for {durationSince(incident.created_at, isResolved ? incident.updated_at : undefined)}</span>
                    </span>
                }
                actions={
                    <div className="flex flex-wrap items-center gap-2">
                        {isOpen && (
                            <PrimaryButton onClick={handleAck} loading={pending === 'ack'}>
                                <UserCheck size={16} aria-hidden="true" /> Acknowledge
                            </PrimaryButton>
                        )}
                        {!isResolved &&
                            (incident.is_silenced ? (
                                <SecondaryButton onClick={() => setConfirmUnsilence(true)} loading={pending === 'unsilence'}>
                                    <Bell size={16} aria-hidden="true" /> Unsilence
                                </SecondaryButton>
                            ) : (
                                <SecondaryButton onClick={() => setShowSilence(true)}>
                                    <BellOff size={16} aria-hidden="true" /> Silence
                                </SecondaryButton>
                            ))}
                        {!isResolved && (
                            <Button variant="destructive-outline" onClick={() => setConfirmResolve(true)}>
                                <CheckCircle2 size={16} aria-hidden="true" /> Resolve
                            </Button>
                        )}
                    </div>
                }
            />

            <div className="mb-6 flex flex-wrap items-center gap-2">
                <StatusBadge incident={incident} />
                {showRawChip && (
                    <span className="rounded border border-border bg-surface-muted px-1.5 py-0.5 text-[11px] font-medium uppercase tracking-wide text-content-tertiary">
                        {rawStatus}
                    </span>
                )}
                <SeverityBadge severity={incident.severity} />
                {incident.is_silenced && <SilencedBadge until={incident.silenced_until ? formatTime(incident.silenced_until) : undefined} />}
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                {/* Main column */}
                <div className="space-y-6 lg:col-span-2">
                    <section className="surface-card p-5" aria-labelledby="summary-h">
                        <h2 id="summary-h" className="mb-3 flex items-center gap-2 text-sm font-semibold text-content">
                            <AlertCircle size={16} className="text-brand" aria-hidden="true" /> Summary
                        </h2>
                        <p className="whitespace-pre-wrap text-sm leading-relaxed text-content-secondary">
                            {incident.description || 'No description provided.'}
                        </p>
                        <div className="mt-4">
                            <DetailRow label="Source">{source || '—'}</DetailRow>
                            <DetailRow label="Escalation policy">{policy?.name || '—'}</DetailRow>
                            <DetailRow label="Current level">{incident.current_level ? `Level ${incident.current_level}` : 'Not started'}</DetailRow>
                            <DetailRow label="Acknowledging responder">
                                {incident.acknowledged_by || <span className="text-content-tertiary">Unassigned</span>}
                            </DetailRow>
                            {incident.ack_method && <DetailRow label="Ack method">{incident.ack_method.replace(/_/g, ' ')}</DetailRow>}
                        </div>
                        <div className="mt-4">
                            <SecondaryButton size="sm" onClick={() => setShowAssign(true)}>
                                <UserCheck size={15} aria-hidden="true" /> Update responder
                            </SecondaryButton>
                        </div>
                    </section>

                    <section className="surface-card p-5" aria-labelledby="timeline-h">
                        <h2 id="timeline-h" className="mb-4 flex items-center gap-2 text-sm font-semibold text-content">
                            <Activity size={16} className="text-brand" aria-hidden="true" /> Timeline
                        </h2>
                        <ol className="relative space-y-5 pl-2">
                            {timeline.map((event, idx) => {
                                const Icon = TIMELINE_ICONS[event.kind] || Activity;
                                const last = idx === timeline.length - 1;
                                return (
                                    <li key={idx} className="relative flex gap-3">
                                        {!last && <span className="absolute left-[13px] top-7 h-[calc(100%+4px)] w-px bg-border" aria-hidden="true" />}
                                        <span className={`z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-${event.token}/10 text-${event.token}`}>
                                            <Icon size={14} aria-hidden="true" />
                                        </span>
                                        <div className="min-w-0 flex-1 pt-0.5">
                                            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                                                <p className="text-sm font-medium text-content">{event.title}</p>
                                                <time className="text-xs tabular text-content-tertiary">{formatDateTime(event.time)}</time>
                                            </div>
                                            {event.detail && <p className="mt-0.5 text-sm text-content-secondary">{event.detail}</p>}
                                        </div>
                                    </li>
                                );
                            })}
                        </ol>
                    </section>

                    <section className="surface-card overflow-hidden" aria-labelledby="calls-h">
                        <h2 id="calls-h" className="flex items-center gap-2 border-b border-border px-5 py-3 text-sm font-semibold text-content">
                            <PhoneCall size={16} className="text-brand" aria-hidden="true" /> Call history
                        </h2>
                        {callLogs.length ? (
                            <div className="overflow-x-auto">
                                <table className="w-full text-sm">
                                    <thead>
                                        <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-content-tertiary">
                                            <th scope="col" className="px-5 py-2.5 font-medium">Level</th>
                                            <th scope="col" className="px-5 py-2.5 font-medium">Responder</th>
                                            <th scope="col" className="px-5 py-2.5 font-medium">Status</th>
                                            <th scope="col" className="px-5 py-2.5 font-medium">Keypad</th>
                                            <th scope="col" className="px-5 py-2.5 font-medium">Time</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-border">
                                        {callLogs.map((log) => (
                                            <tr key={log.id}>
                                                <td className="px-5 py-2.5 text-content">L{log.level ?? '?'}</td>
                                                <td className="px-5 py-2.5 font-mono text-content-secondary">{maskPhone(log.to_number)}</td>
                                                <td className="px-5 py-2.5"><Badge token="calling">{log.status || 'unknown'}</Badge></td>
                                                <td className="px-5 py-2.5 tabular text-content">{log.digits || '—'}</td>
                                                <td className="px-5 py-2.5 tabular text-content-secondary">{formatDateTime(log.created_at)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        ) : (
                            <EmptyState
                                icon={PhoneOff}
                                title="No calls placed yet"
                                description="Call attempts will appear here once escalation begins."
                                className="border-0"
                            />
                        )}
                    </section>
                </div>

                {/* Supporting sidebar */}
                <div className="space-y-6">
                    <section className="surface-card p-5" aria-labelledby="escalation-h">
                        <h2 id="escalation-h" className="mb-4 flex items-center gap-2 text-sm font-semibold text-content">
                            <Shield size={16} className="text-brand" aria-hidden="true" /> Escalation path
                        </h2>
                        {levels.length ? (
                            <ol className="relative space-y-4">
                                {levels.map((lvl, idx) => {
                                    const isCurrent = incident.current_level === lvl.level && !isResolved;
                                    const last = idx === levels.length - 1;
                                    return (
                                        <li key={lvl.level} className="relative flex gap-3">
                                            {!last && <span className="absolute left-[15px] top-8 h-[calc(100%-8px)] w-px bg-border" aria-hidden="true" />}
                                            <span
                                                className={`z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-xs font-semibold ${
                                                    isCurrent
                                                        ? 'border-brand bg-brand/10 text-brand'
                                                        : 'border-border bg-surface-muted text-content-secondary'
                                                }`}
                                            >
                                                {lvl.level}
                                            </span>
                                            <div className="min-w-0 flex-1">
                                                <div className="flex items-center gap-2">
                                                    <p className="truncate text-sm font-medium text-content">{lvl.name || 'Unnamed responder'}</p>
                                                    {isCurrent && <Badge token="brand">Current</Badge>}
                                                </div>
                                                <p className="font-mono text-xs text-content-tertiary">{maskPhone(lvl.phone)}</p>
                                            </div>
                                        </li>
                                    );
                                })}
                            </ol>
                        ) : (
                            <p className="text-sm text-content-tertiary">No escalation levels configured.</p>
                        )}

                        {policy && (
                            <div className="mt-5 border-t border-border pt-4">
                                <DetailRow label="Ring duration">{policy.ring_timeout_sec ?? '—'}s</DetailRow>
                                <DetailRow label="Response window">{policy.dtmf_timeout_sec ?? '—'}s</DetailRow>
                                <DetailRow label="Delay between levels">{policy.escalation_delay_sec ?? '—'}s</DetailRow>
                                <DetailRow label="Calling number">
                                    <span className="font-mono">{policy.twilio_from_number || '—'}</span>
                                </DetailRow>
                            </div>
                        )}
                    </section>

                    {metadataEntries.length > 0 && (
                        <section className="surface-card p-5" aria-labelledby="meta-h">
                            <h2 id="meta-h" className="mb-3 flex items-center gap-2 text-sm font-semibold text-content">
                                <ListTree size={16} className="text-brand" aria-hidden="true" /> Metadata
                            </h2>
                            <dl className="space-y-0">
                                {metadataEntries.map(([k, v]) => (
                                    <div key={k} className="flex justify-between gap-4 border-b border-border py-2 text-sm last:border-0">
                                        <dt className="text-content-secondary">{k}</dt>
                                        <dd className="max-w-[60%] truncate text-right font-medium text-content">{String(v)}</dd>
                                    </div>
                                ))}
                            </dl>
                        </section>
                    )}

                    <Link
                        to="/app/incidents"
                        className="inline-flex items-center gap-1.5 text-sm text-content-secondary hover:text-content"
                    >
                        <ArrowLeft size={15} aria-hidden="true" /> Back to incidents
                    </Link>
                </div>
            </div>

            {/* Silence modal */}
            <Modal
                open={showSilence}
                onClose={() => setShowSilence(false)}
                title="Silence incident"
                description="Silencing mutes every open incident that shares this title. New matching incidents may inherit the silence."
                footer={
                    <>
                        <SecondaryButton onClick={() => setShowSilence(false)}>Cancel</SecondaryButton>
                        <PrimaryButton form="silence-form" type="submit" loading={pending === 'silence'}>
                            <BellOff size={16} aria-hidden="true" /> Silence
                        </PrimaryButton>
                    </>
                }
            >
                <form id="silence-form" onSubmit={handleSilence} className="space-y-4">
                    <Field label="Duration" htmlFor="silence-duration">
                        <Select
                            id="silence-duration"
                            value={silenceForm.duration}
                            onChange={(e) => setSilenceForm((f) => ({ ...f, duration: e.target.value }))}
                        >
                            {SILENCE_DURATIONS.map((d) => (
                                <option key={d.label} value={d.value}>{d.label}</option>
                            ))}
                        </Select>
                    </Field>
                    <Field label="Reason" htmlFor="silence-reason" optional>
                        <Textarea
                            id="silence-reason"
                            value={silenceForm.reason}
                            onChange={(e) => setSilenceForm((f) => ({ ...f, reason: e.target.value }))}
                            placeholder="Why are you silencing this alert?"
                        />
                    </Field>
                </form>
            </Modal>

            {/* Assign modal */}
            <Modal
                open={showAssign}
                onClose={() => { setShowAssign(false); setSelectedResponder(null); }}
                title="Assign responder"
                description="Search the responder directory to take ownership of this incident."
                footer={
                    <>
                        <SecondaryButton onClick={() => { setShowAssign(false); setSelectedResponder(null); }}>Cancel</SecondaryButton>
                        <PrimaryButton onClick={handleAssign} disabled={!selectedResponder} loading={pending === 'assign'}>
                            Assign
                        </PrimaryButton>
                    </>
                }
            >
                <Field label="Responder" htmlFor="assign-search">
                    <ContactAutocomplete id="assign-search" onSelect={setSelectedResponder} />
                </Field>
                {selectedResponder && (
                    <p className="mt-2 text-sm text-content-secondary">
                        Assigning <span className="font-medium text-content">{selectedResponder.full_name}</span>.
                    </p>
                )}
            </Modal>

            <ConfirmDialog
                open={confirmResolve}
                onClose={() => setConfirmResolve(false)}
                onConfirm={handleResolve}
                loading={pending === 'resolve'}
                title="Resolve this incident?"
                description="This marks the incident resolved and stops any active escalation. This cannot be undone."
                confirmLabel="Resolve incident"
            />

            <ConfirmDialog
                open={confirmUnsilence}
                onClose={() => setConfirmUnsilence(false)}
                onConfirm={handleUnsilence}
                loading={pending === 'unsilence'}
                title="Unsilence this incident?"
                description="Escalation may resume and responders could be called again."
                confirmLabel="Unsilence"
            />
        </div>
    );
};

export default IncidentDetail;
