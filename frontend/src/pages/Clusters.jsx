import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    AlertCircle, Check, ChevronRight, Copy, KeyRound, Layers, Phone,
    Plus, RefreshCw, Search, ShieldAlert, Trash2, UserPlus,
} from 'lucide-react';
import api from '../api/axios';
import {
    Badge, Button, ConfirmDialog, EmptyState, ErrorState,
    Field, FormField, IconButton, Modal, PageHeader, PhoneField, PrimaryButton,
    SecondaryButton, Skeleton, TextInput, Textarea, useToast,
} from '../components/ui';
import ContactAutocomplete from '../components/ContactAutocomplete';
import { errorMessage, maskPhone, timeAgo } from '../lib/format';

/*
 * Clusters.
 *
 * A cluster is a tenant *and* its escalation chain — it replaced the old
 * Escalation Policies page when the two concepts were merged. One cluster is
 * one L1→L2→L3 rotation behind one Grafana token.
 *
 * The piece that needs the most care here is the token. The backend stores only
 * a hash, so the plaintext exists in exactly one HTTP response and then never
 * again. `TokenRevealModal` is therefore deliberately awkward to dismiss: it
 * cannot be closed by clicking the backdrop or pressing Escape, and the confirm
 * button stays disabled until the value has been copied. Losing a token is
 * recoverable only by rotating it, which breaks live alert delivery until
 * someone updates Grafana.
 */

const EMPTY_FORM = {
    name: '',
    display_name: '',
    description: '',
    l1_name: '', l1_phone: '', l1_email: '',
    l2_name: '', l2_phone: '', l2_email: '',
    l3_name: '', l3_phone: '', l3_email: '',
    ringing_timeout_sec: 20,
    keypad_timeout_sec: 8,
    escalation_delay_sec: 60,
};

/** "sng-payments" from "SNG Payments" — clusters need a machine name. */
const slugify = (value) =>
    value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);

const formatDelay = (sec) => {
    const n = Number(sec) || 0;
    if (n === 0) return 'Immediate';
    if (n % 60 === 0) return `${n / 60} min`;
    return `${n}s`;
};

/* -------------------------------------------------------------------------- */
/* Token reveal                                                                */
/* -------------------------------------------------------------------------- */

/**
 * Mounted with `key={token}` so each new token gets a fresh component instance
 * — that resets `copied` without an effect, and guarantees a rotated token can
 * never inherit the previous one's "already copied" state.
 */
function TokenRevealModal({ open, token, warning, clusterName, onAcknowledge }) {
    const [copied, setCopied] = useState(false);
    const toast = useToast();

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(token);
            setCopied(true);
        } catch {
            // Clipboard can be blocked by permissions. The value is selectable,
            // so let them copy by hand rather than trapping them in the modal.
            setCopied(true);
            toast.info('Copy failed — select the token and copy it manually.');
        }
    };

    if (!open) return null;

    return (
        <Modal
            open={open}
            // No onClose and no X: the token exists in this render and nowhere
            // else, so the only way out is to acknowledge having copied it.
            onClose={() => {}}
            hideClose
            size="md"
            title={`Grafana token for ${clusterName}`}
        >
            <div className="flex gap-3 rounded border border-danger/30 bg-danger/5 p-3">
                <ShieldAlert size={18} className="mt-0.5 shrink-0 text-danger" aria-hidden="true" />
                <p className="text-sm text-content">{warning}</p>
            </div>

            <div className="mt-4">
                <p className="meta mb-2">Token</p>
                <div className="flex items-stretch gap-2">
                    <code
                        className="terminal flex-1 select-all break-all p-3 font-mono text-[12.5px] leading-relaxed"
                        data-testid="cluster-token"
                    >
                        {token}
                    </code>
                    <Button variant={copied ? 'secondary' : 'primary'} onClick={copy} className="shrink-0">
                        {copied ? <Check size={15} /> : <Copy size={15} />}
                        {copied ? 'Copied' : 'Copy'}
                    </Button>
                </div>
            </div>

            <div className="mt-5 rounded border border-border bg-surface-muted p-3">
                <p className="meta mb-1.5">Next step</p>
                <p className="text-[13px] leading-relaxed text-content-secondary">
                    Paste this into the Grafana contact point for this cluster as the
                    <code className="mx-1 font-mono text-[12px] text-content">Authorization</code>
                    header, in the form
                    <code className="mx-1 font-mono text-[12px] text-content">Bearer &lt;token&gt;</code>.
                </p>
            </div>

            <div className="mt-6 flex justify-end">
                <PrimaryButton onClick={onAcknowledge} disabled={!copied}>
                    I&apos;ve copied this token
                </PrimaryButton>
            </div>
        </Modal>
    );
}

/* -------------------------------------------------------------------------- */
/* Create / edit form                                                          */
/* -------------------------------------------------------------------------- */

function LevelBlock({ level, required, form, onField, onSelectContact }) {
    const prefix = `l${level}`;
    return (
        <div className="rounded border border-border bg-surface-muted/60 p-4">
            <div className="mb-3 flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-soft text-xs font-bold text-brand">
                    {level}
                </span>
                <h5 className="text-sm font-semibold text-content">Level {level} responder</h5>
                <span className="text-xs text-content-tertiary">
                    {required ? '(required)' : '(optional)'}
                </span>
            </div>

            <div className="space-y-3">
                <div className="space-y-1.5">
                    <label htmlFor={`${prefix}-search`} className="block text-sm font-medium text-content">
                        Find a responder
                    </label>
                    <ContactAutocomplete
                        id={`${prefix}-search`}
                        value={form[`${prefix}_email`]}
                        onChange={(email) => onField(`${prefix}_email`, email)}
                        onSelect={(c) => onSelectContact(level, c)}
                        placeholder="Search directory to autofill…"
                    />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                    <FormField
                        label="Name"
                        value={form[`${prefix}_name`]}
                        onChange={(e) => onField(`${prefix}_name`, e.target.value)}
                        placeholder="Full name"
                    />
                    <PhoneField
                        label="Phone"
                        required={required}
                        hint=""
                        value={form[`${prefix}_phone`]}
                        onChange={(e) => onField(`${prefix}_phone`, e.target.value)}
                        placeholder="+91 98765 43210"
                    />
                </div>
            </div>
        </div>
    );
}

function ClusterForm({ form, setForm, errors, isEdit }) {
    const field = (key, value) => setForm((f) => ({ ...f, [key]: value }));

    const onSelectContact = (level, contact) => {
        setForm((f) => ({
            ...f,
            [`l${level}_name`]: contact.full_name || '',
            [`l${level}_phone`]: contact.phone || '',
            [`l${level}_email`]: contact.email || '',
        }));
    };

    return (
        <div className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                    label="Display name"
                    required
                    value={form.display_name}
                    error={errors.display_name}
                    onChange={(e) => {
                        const display_name = e.target.value;
                        setForm((f) => ({
                            ...f,
                            display_name,
                            // Only auto-derive while creating; renaming a live
                            // cluster's machine name would orphan its token.
                            name: isEdit ? f.name : slugify(display_name),
                        }));
                    }}
                    placeholder="SNG Payments"
                />
                <FormField
                    label="Cluster name"
                    required
                    hint={isEdit ? 'Cannot be changed after creation.' : 'Lowercase, digits and hyphens.'}
                    disabled={isEdit}
                    value={form.name}
                    error={errors.name}
                    onChange={(e) => field('name', slugify(e.target.value))}
                    placeholder="sng-payments"
                />
            </div>

            <Field label="Description" htmlFor="cluster-description" optional>
                <Textarea
                    id="cluster-description"
                    rows={2}
                    value={form.description || ''}
                    onChange={(e) => field('description', e.target.value)}
                    placeholder="Which services this cluster covers"
                />
            </Field>

            <div className="space-y-3">
                <p className="meta">Escalation chain</p>
                <LevelBlock level={1} required form={form} onField={field} onSelectContact={onSelectContact} />
                <LevelBlock level={2} form={form} onField={field} onSelectContact={onSelectContact} />
                <LevelBlock level={3} form={form} onField={field} onSelectContact={onSelectContact} />
                {errors.l1_phone && (
                    <p className="flex items-center gap-1 text-xs text-danger" role="alert">
                        <AlertCircle size={13} aria-hidden="true" /> {errors.l1_phone}
                    </p>
                )}
            </div>

            <div className="space-y-3">
                <p className="meta">Timing</p>
                <div className="grid gap-3 sm:grid-cols-3">
                    <FormField
                        label="Ringing timeout"
                        type="number"
                        hint="Seconds to ring"
                        value={form.ringing_timeout_sec}
                        onChange={(e) => field('ringing_timeout_sec', Number(e.target.value))}
                    />
                    <FormField
                        label="Keypad timeout"
                        type="number"
                        hint="Seconds to press a key"
                        value={form.keypad_timeout_sec}
                        onChange={(e) => field('keypad_timeout_sec', Number(e.target.value))}
                    />
                    <FormField
                        label="Escalation delay"
                        type="number"
                        hint="Seconds between levels"
                        value={form.escalation_delay_sec}
                        onChange={(e) => field('escalation_delay_sec', Number(e.target.value))}
                    />
                </div>
            </div>
        </div>
    );
}

/* -------------------------------------------------------------------------- */
/* Aligned users                                                               */
/* -------------------------------------------------------------------------- */

function AddUserPicker({ clusterId, onAdded, onClose }) {
    const [query, setQuery] = useState('');
    const [results, setResults] = useState([]);
    const [loading, setLoading] = useState(false);
    const toast = useToast();

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        const t = setTimeout(async () => {
            try {
                const { data } = await api.get(`/clusters/${clusterId}/available-users`, {
                    params: { q: query },
                });
                if (!cancelled) setResults(data);
            } catch (err) {
                if (!cancelled) toast.error(errorMessage(err));
            } finally {
                if (!cancelled) setLoading(false);
            }
        }, 220);
        return () => { cancelled = true; clearTimeout(t); };
    }, [clusterId, query, toast]);

    const add = async (user) => {
        try {
            await api.post(`/clusters/${clusterId}/users`, { user_id: user.id });
            toast.success(`${user.name} aligned to this cluster`);
            onAdded();
            onClose();
        } catch (err) {
            toast.error(errorMessage(err));
        }
    };

    return (
        <div className="space-y-3">
            <p className="text-[13px] leading-relaxed text-content-secondary">
                Pick from people who already have an account. New accounts are created
                by a superadmin or through the access-request flow — not from here.
            </p>

            <div className="relative">
                <Search
                    size={16}
                    className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 text-content-tertiary"
                    aria-hidden="true"
                />
                <TextInput
                    aria-label="Search users"
                    placeholder="Search by name or email…"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    sx={{ '& .MuiOutlinedInput-input': { paddingLeft: '30px' } }}
                />
            </div>

            <div className="max-h-72 divide-y divide-border overflow-y-auto rounded border border-border">
                {loading && <div className="p-4"><Skeleton className="h-4 w-40" /></div>}
                {!loading && results.length === 0 && (
                    <p className="p-6 text-center text-sm text-content-tertiary">
                        {query ? 'No matching active users.' : 'No unaligned active users.'}
                    </p>
                )}
                {!loading && results.map((u) => (
                    <button
                        key={u.id}
                        onClick={() => add(u)}
                        className="flex w-full items-center justify-between gap-3 p-3 text-left transition-colors hover:bg-surface-hover"
                    >
                        <span className="min-w-0">
                            <span className="block truncate text-sm font-medium text-content">{u.name}</span>
                            <span className="block truncate text-xs text-content-tertiary">{u.email}</span>
                        </span>
                        <span className="flex shrink-0 items-center gap-2">
                            {u.role && <Badge token="acknowledged">{u.role}</Badge>}
                            <Plus size={15} className="text-content-tertiary" aria-hidden="true" />
                        </span>
                    </button>
                ))}
            </div>
        </div>
    );
}

/* -------------------------------------------------------------------------- */
/* Detail                                                                      */
/* -------------------------------------------------------------------------- */

function ClusterDetail({ cluster, onClose, onChanged, onRotate }) {
    const [users, setUsers] = useState([]);
    const [picking, setPicking] = useState(false);
    const toast = useToast();

    const loadUsers = useCallback(async () => {
        try {
            const { data } = await api.get(`/clusters/${cluster.id}/users`);
            setUsers(data);
        } catch (err) {
            toast.error(errorMessage(err));
        }
    }, [cluster.id, toast]);

    // eslint-disable-next-line react-hooks/set-state-in-effect
    useEffect(() => { loadUsers(); }, [loadUsers]);

    const removeUser = async (user) => {
        try {
            await api.delete(`/clusters/${cluster.id}/users/${user.id}`);
            toast.success(`${user.name} removed from this cluster`);
            loadUsers();
            onChanged();
        } catch (err) {
            toast.error(errorMessage(err));
        }
    };

    const levels = [1, 2, 3].map((n) => ({
        level: n,
        name: cluster[`l${n}_name`],
        phone: cluster[`l${n}_phone`],
    }));

    return (
        <Modal open onClose={onClose} size="lg" title={cluster.display_name}>
            <div className="space-y-6">
                <div className="flex flex-wrap items-center gap-2">
                    <Badge token={cluster.status === 'active' ? 'resolved' : 'silenced'} dot>
                        {cluster.status}
                    </Badge>
                    <span className="chip">{cluster.name}</span>
                    {cluster.token_last4 && (
                        <span className="chip">token ····{cluster.token_last4}</span>
                    )}
                    {!cluster.is_routable && (
                        <Badge token="triggered" icon={AlertCircle}>Not routable</Badge>
                    )}
                </div>

                {cluster.description && (
                    <p className="text-sm text-content-secondary">{cluster.description}</p>
                )}

                <div>
                    <p className="meta mb-2">Escalation chain</p>
                    <div className="divide-y divide-border rounded border border-border">
                        {levels.map(({ level, name, phone }) => (
                            <div key={level} className="flex items-center gap-3 p-3">
                                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-soft font-mono text-[11px] font-bold text-brand">
                                    L{level}
                                </span>
                                <span className="min-w-0 flex-1 truncate text-sm text-content">
                                    {name || <span className="text-content-tertiary">Not set</span>}
                                </span>
                                <span className="shrink-0 font-mono text-xs tabular text-content-secondary">
                                    {phone ? maskPhone(phone) : '—'}
                                </span>
                            </div>
                        ))}
                    </div>
                </div>

                <div>
                    <p className="meta mb-2">Timing</p>
                    <div className="grid grid-cols-3 gap-px overflow-hidden rounded border border-border bg-border">
                        {[
                            ['Ringing', `${cluster.ringing_timeout_sec}s`],
                            ['Keypad', `${cluster.keypad_timeout_sec}s`],
                            ['Delay', formatDelay(cluster.escalation_delay_sec)],
                        ].map(([label, value]) => (
                            <div key={label} className="bg-surface p-3">
                                <p className="meta">{label}</p>
                                <p className="mt-1 text-sm font-semibold tabular text-content">{value}</p>
                            </div>
                        ))}
                    </div>
                </div>

                <div>
                    <div className="mb-2 flex items-center justify-between">
                        <p className="meta">Aligned users ({users.length})</p>
                        <SecondaryButton size="sm" onClick={() => setPicking(true)}>
                            <UserPlus size={15} /> Add user
                        </SecondaryButton>
                    </div>
                    <div className="divide-y divide-border rounded border border-border">
                        {users.length === 0 && (
                            <p className="p-5 text-center text-sm text-content-tertiary">
                                Nobody aligned yet.
                            </p>
                        )}
                        {users.map((u) => (
                            <div key={u.id} className="flex items-center gap-3 p-3">
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate text-sm text-content">{u.name}</span>
                                    <span className="block truncate text-xs text-content-tertiary">{u.email}</span>
                                </span>
                                {u.role && <Badge token="acknowledged">{u.role}</Badge>}
                                <IconButton
                                    label={`Remove ${u.name}`}
                                    size="sm"
                                    variant="destructive"
                                    onClick={() => removeUser(u)}
                                >
                                    <Trash2 size={15} />
                                </IconButton>
                            </div>
                        ))}
                    </div>
                </div>

                <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
                    <SecondaryButton onClick={() => onRotate(cluster)}>
                        <RefreshCw size={15} /> Rotate token
                    </SecondaryButton>
                    <SecondaryButton onClick={onClose}>Close</SecondaryButton>
                </div>
            </div>

            {picking && (
                <Modal open onClose={() => setPicking(false)} size="md" title="Add an existing user">
                    <AddUserPicker
                        clusterId={cluster.id}
                        onAdded={() => { loadUsers(); onChanged(); }}
                        onClose={() => setPicking(false)}
                    />
                </Modal>
            )}
        </Modal>
    );
}

/* -------------------------------------------------------------------------- */
/* Page                                                                        */
/* -------------------------------------------------------------------------- */

const Clusters = () => {
    const [clusters, setClusters] = useState([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState(null);

    const [creating, setCreating] = useState(false);
    const [form, setForm] = useState(EMPTY_FORM);
    const [errors, setErrors] = useState({});
    const [saving, setSaving] = useState(false);

    const [reveal, setReveal] = useState(null);
    const [detail, setDetail] = useState(null);
    const [rotateTarget, setRotateTarget] = useState(null);
    const [rotating, setRotating] = useState(false);

    const toast = useToast();

    const load = useCallback(async () => {
        setLoading(true);
        setLoadError(null);
        try {
            const { data } = await api.get('/clusters/');
            setClusters(data);
        } catch (err) {
            setLoadError(errorMessage(err));
        } finally {
            setLoading(false);
        }
    }, []);

    // eslint-disable-next-line react-hooks/set-state-in-effect
    useEffect(() => { load(); }, [load]);

    const validate = () => {
        const next = {};
        if (!form.display_name.trim()) next.display_name = 'Display name is required';
        if (!form.name.trim()) next.name = 'Cluster name is required';
        else if (!/^[a-z0-9][a-z0-9_-]*$/.test(form.name)) {
            next.name = 'Lowercase letters, digits, hyphens and underscores only';
        }
        if (!form.l1_phone.trim()) next.l1_phone = 'Level 1 needs a phone number — it is the first ring';
        setErrors(next);
        return Object.keys(next).length === 0;
    };

    const submit = async () => {
        if (!validate()) return;
        setSaving(true);
        try {
            // The *_email fields only drive the responder autocomplete; the
            // API stores names and phones.
            const payload = Object.fromEntries(
                Object.entries(form).filter(([key]) => !key.endsWith('_email')),
            );
            const { data } = await api.post('/clusters/', payload);
            setCreating(false);
            setForm(EMPTY_FORM);
            // The token is in this response and nowhere else — show it before
            // anything can navigate away.
            setReveal({ token: data.token, warning: data.token_warning, name: data.display_name });
            load();
        } catch (err) {
            toast.error(errorMessage(err));
        } finally {
            setSaving(false);
        }
    };

    const rotate = async () => {
        setRotating(true);
        try {
            const { data } = await api.post(`/clusters/${rotateTarget.id}/rotate-token`);
            setRotateTarget(null);
            setDetail(null);
            setReveal({ token: data.token, warning: data.token_warning, name: data.display_name });
            load();
        } catch (err) {
            toast.error(errorMessage(err));
        } finally {
            setRotating(false);
        }
    };

    const stats = useMemo(() => ({
        total: clusters.length,
        active: clusters.filter((c) => c.status === 'active').length,
        unroutable: clusters.filter((c) => !c.is_routable).length,
    }), [clusters]);

    return (
        <>
            <PageHeader
                title="Clusters"
                description="Each cluster is a team, its escalation chain, and the Grafana token that reaches it."
                actions={
                    <PrimaryButton onClick={() => { setForm(EMPTY_FORM); setErrors({}); setCreating(true); }}>
                        <Plus size={16} aria-hidden="true" /> Create cluster
                    </PrimaryButton>
                }
            />

            {stats.unroutable > 0 && (
                <div className="mb-4 flex items-start gap-3 rounded border border-danger/30 bg-danger/5 p-3">
                    <AlertCircle size={17} className="mt-0.5 shrink-0 text-danger" aria-hidden="true" />
                    <p className="text-sm text-content">
                        <strong className="font-semibold">{stats.unroutable}</strong>{' '}
                        cluster{stats.unroutable === 1 ? '' : 's'} cannot receive alerts — a token
                        without a Level 1 phone number rings nobody.
                    </p>
                </div>
            )}

            {loading && (
                <div className="space-y-3">
                    {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-20" />)}
                </div>
            )}

            {!loading && loadError && <ErrorState description={loadError} onRetry={load} />}

            {!loading && !loadError && clusters.length === 0 && (
                <EmptyState
                    icon={Layers}
                    title="No clusters yet"
                    description="A cluster holds one escalation chain and one Grafana token. Create the first one to start routing alerts."
                    action={
                        <PrimaryButton onClick={() => setCreating(true)}>
                            <Plus size={16} /> Create cluster
                        </PrimaryButton>
                    }
                />
            )}

            {!loading && !loadError && clusters.length > 0 && (
                <div className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface shadow-sm">
                    {clusters.map((c) => (
                        <div key={c.id} className="group flex items-center gap-4 p-4 transition-colors hover:bg-surface-hover">
                            <button
                                onClick={() => setDetail(c)}
                                className="flex min-w-0 flex-1 items-center gap-4 text-left"
                            >
                                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded bg-brand-soft text-brand">
                                    <Layers size={17} aria-hidden="true" />
                                </span>

                                <span className="min-w-0 flex-1">
                                    <span className="flex flex-wrap items-center gap-2">
                                        <span className="truncate text-sm font-semibold text-content">
                                            {c.display_name}
                                        </span>
                                        <Badge token={c.status === 'active' ? 'resolved' : 'silenced'} dot>
                                            {c.status}
                                        </Badge>
                                        {!c.is_routable && (
                                            <Badge token="triggered" icon={AlertCircle}>Not routable</Badge>
                                        )}
                                    </span>
                                    <span className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] uppercase tracking-wider text-content-tertiary">
                                        <span>{c.name}</span>
                                        <span>{c.aligned_users} user{c.aligned_users === 1 ? '' : 's'}</span>
                                        {c.l1_phone && (
                                            <span className="flex items-center gap-1">
                                                <Phone size={11} aria-hidden="true" /> {maskPhone(c.l1_phone)}
                                            </span>
                                        )}
                                        {c.token_last4 && (
                                            <span className="flex items-center gap-1">
                                                <KeyRound size={11} aria-hidden="true" /> ····{c.token_last4}
                                            </span>
                                        )}
                                        <span>
                                            {c.last_incident_at
                                                ? `last alert ${timeAgo(c.last_incident_at)}`
                                                : 'no alerts yet'}
                                        </span>
                                    </span>
                                </span>
                            </button>

                            <div className="flex shrink-0 items-center gap-1">
                                <IconButton
                                    label={`Rotate token for ${c.display_name}`}
                                    size="sm"
                                    onClick={() => setRotateTarget(c)}
                                >
                                    <RefreshCw size={15} />
                                </IconButton>
                                <ChevronRight size={16} className="text-content-tertiary" aria-hidden="true" />
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* Create */}
            <Modal
                open={creating}
                onClose={() => setCreating(false)}
                size="lg"
                title="Create cluster"
                description="The Grafana token is generated on save and shown once."
                footer={
                    <>
                        <SecondaryButton onClick={() => setCreating(false)} disabled={saving}>
                            Cancel
                        </SecondaryButton>
                        <PrimaryButton onClick={submit} loading={saving}>
                            Create cluster
                        </PrimaryButton>
                    </>
                }
            >
                <ClusterForm form={form} setForm={setForm} errors={errors} isEdit={false} />
            </Modal>

            {/* Detail */}
            {detail && (
                <ClusterDetail
                    cluster={detail}
                    onClose={() => setDetail(null)}
                    onChanged={load}
                    onRotate={(c) => setRotateTarget(c)}
                />
            )}

            {/* Rotate confirmation */}
            <ConfirmDialog
                open={!!rotateTarget}
                onClose={() => setRotateTarget(null)}
                onConfirm={rotate}
                loading={rotating}
                destructive
                title={`Rotate the token for ${rotateTarget?.display_name ?? ''}?`}
                description="The current token stops working immediately. Alerts from this cluster will fail to deliver until you update its Grafana contact point with the new token."
                confirmLabel="Rotate token"
            />

            {/* Token reveal — shown after create and after rotate */}
            <TokenRevealModal
                key={reveal?.token}
                open={!!reveal}
                token={reveal?.token}
                warning={reveal?.warning}
                clusterName={reveal?.name}
                onAcknowledge={() => setReveal(null)}
            />
        </>
    );
};

export default Clusters;
