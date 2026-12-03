import React, { useEffect, useState, useCallback } from 'react';
import {
    Plus, Pencil, Trash2, Shield, Phone, ChevronRight, Key, Copy, Check, RefreshCw,
} from 'lucide-react';
import api from '../api/axios';
import {
    PageHeader, PrimaryButton, SecondaryButton, Button, IconButton, Badge,
    Modal, ConfirmDialog, EmptyState, ErrorState, Skeleton, Field, FormField,
    PhoneField, Textarea, useToast,
} from '../components/ui';
import ContactAutocomplete from '../components/ContactAutocomplete';
import { maskPhone, errorMessage } from '../lib/format';

const EMPTY_FORM = {
    name: '',
    description: '',
    l1_name: '', l1_phone: '', l1_email: '',
    l2_name: '', l2_phone: '', l2_email: '',
    l3_name: '', l3_phone: '', l3_email: '',
    ring_timeout: 20,
    dtmf_timeout: 8,
    escalation_minutes: 1,
};

const formatDelay = (sec) => {
    const n = Number(sec) || 0;
    if (n === 0) return 'Immediate';
    if (n % 60 === 0) return `${n / 60} min`;
    return `${n}s`;
};

const LevelBlock = ({ level, required, form, onField, onSelectContact }) => {
    const prefix = `l${level}`;
    return (
        <div className="rounded-lg border border-border bg-app/40 p-4">
            <div className="mb-3 flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand/15 text-xs font-semibold text-brand">
                    {level}
                </span>
                <h5 className="text-sm font-semibold text-content">
                    Level {level} responder
                </h5>
                <span className="text-xs text-content-tertiary">{required ? '(required)' : '(optional)'}</span>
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
                    <p className="text-xs text-content-tertiary">
                        Selecting a responder fills the fields below. You can also edit them manually.
                    </p>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <FormField
                        label="Name"
                        value={form[`${prefix}_name`]}
                        onChange={(e) => onField(`${prefix}_name`, e.target.value)}
                        placeholder="e.g. Priya Nair"
                    />
                    <PhoneField
                        label="Phone"
                        required={required}
                        hint="Number that will be called at this level"
                        value={form[`${prefix}_phone`]}
                        onChange={(e) => onField(`${prefix}_phone`, e.target.value)}
                        placeholder="+1 415 555 0198"
                    />
                </div>
            </div>
        </div>
    );
};

const EscalationFlow = ({ policy }) => {
    const levels = [1, 2, 3]
        .map((n) => ({ n, name: policy[`l${n}_name`], phone: policy[`l${n}_phone`] }))
        .filter((l) => l.phone);
    if (levels.length === 0) {
        return <p className="text-sm text-content-tertiary">No responders configured.</p>;
    }
    return (
        <div className="flex flex-col gap-2 md:flex-row md:items-stretch md:gap-0">
            {levels.map((l, i) => (
                <React.Fragment key={l.n}>
                    <div className="flex-1 rounded-md border border-border bg-app/40 p-3">
                        <div className="flex items-center gap-1.5 text-xs font-medium text-content-tertiary">
                            <span className="flex h-4 w-4 items-center justify-center rounded-full bg-brand/15 text-[10px] font-semibold text-brand">
                                {l.n}
                            </span>
                            Level {l.n}
                        </div>
                        <p className="mt-1.5 truncate text-sm font-medium text-content">{l.name || '—'}</p>
                        <p className="mt-0.5 flex items-center gap-1 text-xs text-content-secondary">
                            <Phone size={11} aria-hidden="true" /> {maskPhone(l.phone)}
                        </p>
                    </div>
                    {i < levels.length - 1 && (
                        <div className="flex items-center justify-center px-2 text-content-tertiary" aria-hidden="true">
                            <ChevronRight size={18} className="hidden md:block" />
                            <ChevronRight size={18} className="rotate-90 md:hidden" />
                        </div>
                    )}
                </React.Fragment>
            ))}
        </div>
    );
};

const MetaItem = ({ label, value }) => (
    <div>
        <dt className="text-xs text-content-tertiary">{label}</dt>
        <dd className="mt-0.5 text-sm font-medium text-content">{value}</dd>
    </div>
);

const Policies = () => {
    const toast = useToast();
    const [policies, setPolicies] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);

    const [formOpen, setFormOpen] = useState(false);
    const [editing, setEditing] = useState(null);
    const [form, setForm] = useState(EMPTY_FORM);
    const [formErrors, setFormErrors] = useState({});
    const [saving, setSaving] = useState(false);

    const [apiToken, setApiToken] = useState('');
    const [tokenCopied, setTokenCopied] = useState(false);

    const [deleteTarget, setDeleteTarget] = useState(null);
    const [deleting, setDeleting] = useState(false);

    const fetchPolicies = useCallback(async () => {
        setLoading(true);
        setError(false);
        try {
            const { data } = await api.get('/policies/');
            setPolicies(data || []);
        } catch (err) {
            console.error('Failed to load policies', err);
            setError(true);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchPolicies();
    }, [fetchPolicies]);

    const setField = (key, value) => {
        setForm((f) => ({ ...f, [key]: value }));
        if (formErrors[key]) setFormErrors((e) => ({ ...e, [key]: '' }));
    };

    const handleSelectContact = (level, contact) => {
        const prefix = `l${level}`;
        if (!contact) {
            setForm((f) => ({ ...f, [`${prefix}_email`]: '' }));
            return;
        }
        setForm((f) => ({
            ...f,
            [`${prefix}_email`]: contact.email,
            [`${prefix}_name`]: contact.full_name,
            [`${prefix}_phone`]: contact.phone,
        }));
        if (formErrors[`${prefix}_phone`]) setFormErrors((e) => ({ ...e, [`${prefix}_phone`]: '' }));
    };

    const openCreate = () => {
        setEditing(null);
        setForm(EMPTY_FORM);
        setFormErrors({});
        setApiToken('');
        setTokenCopied(false);
        setFormOpen(true);
    };

    const openEdit = (policy) => {
        setEditing(policy);
        setForm({
            name: policy.name || '',
            description: policy.description || '',
            l1_name: policy.l1_name || '', l1_phone: policy.l1_phone || '', l1_email: '',
            l2_name: policy.l2_name || '', l2_phone: policy.l2_phone || '', l2_email: '',
            l3_name: policy.l3_name || '', l3_phone: policy.l3_phone || '', l3_email: '',
            ring_timeout: policy.ring_timeout_sec ?? 20,
            dtmf_timeout: policy.dtmf_timeout_sec ?? 8,
            escalation_minutes: Math.floor((policy.escalation_delay_sec ?? 60) / 60),
        });
        setFormErrors({});
        setApiToken('');
        setTokenCopied(false);
        setFormOpen(true);
    };

    const validate = () => {
        const errs = {};
        if (!form.name.trim()) errs.name = 'Policy name is required';
        if (!form.l1_phone.trim()) errs.l1_phone = 'A Level 1 phone number is required';
        setFormErrors(errs);
        return Object.keys(errs).length === 0;
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!validate()) return;
        setSaving(true);
        try {
            const payload = {
                name: form.name.trim(),
                description: form.description.trim() || null,
                l1_phone: form.l1_phone.trim(),
                l1_name: form.l1_name.trim() || null,
                l2_phone: form.l2_phone.trim() || null,
                l2_name: form.l2_name.trim() || null,
                l3_phone: form.l3_phone.trim() || null,
                l3_name: form.l3_name.trim() || null,
                ring_timeout: Number(form.ring_timeout) || 20,
                dtmf_timeout: Number(form.dtmf_timeout) || 8,
                escalation_delay: Math.max(0, Number(form.escalation_minutes) || 0) * 60,
            };
            if (apiToken) payload.api_token = apiToken;

            if (editing) {
                await api.put(`/policies/${editing.id}`, payload);
                toast.success('Policy updated');
            } else {
                await api.post('/policies/', payload);
                toast.success('Policy created');
            }
            setFormOpen(false);
            fetchPolicies();
        } catch (err) {
            toast.error(errorMessage(err, `Failed to ${editing ? 'update' : 'create'} policy`));
        } finally {
            setSaving(false);
        }
    };

    const confirmDelete = async () => {
        if (!deleteTarget) return;
        setDeleting(true);
        try {
            await api.delete(`/policies/${deleteTarget.id}`);
            toast.success('Policy deleted');
            setDeleteTarget(null);
            fetchPolicies();
        } catch (err) {
            toast.error(errorMessage(err, 'Failed to delete policy'));
        } finally {
            setDeleting(false);
        }
    };

    const generateToken = () => {
        const bytes = new Uint8Array(32);
        crypto.getRandomValues(bytes);
        setApiToken(Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join(''));
        setTokenCopied(false);
    };

    const copyToken = async () => {
        try {
            await navigator.clipboard.writeText(apiToken);
            setTokenCopied(true);
            setTimeout(() => setTokenCopied(false), 2000);
        } catch (err) {
            console.error('Clipboard copy failed', err);
            toast.error('Could not copy token');
        }
    };

    return (
        <div>
            <PageHeader
                title="Escalation Policies"
                description="Define who is called, in what order, when an incident triggers."
                actions={
                    <PrimaryButton onClick={openCreate}>
                        <Plus size={16} aria-hidden="true" /> New policy
                    </PrimaryButton>
                }
            />

            {loading ? (
                <div className="space-y-4">
                    {[0, 1, 2].map((i) => (
                        <Skeleton key={i} className="h-40 w-full" />
                    ))}
                </div>
            ) : error ? (
                <ErrorState
                    title="Couldn't load policies"
                    description="There was a problem fetching escalation policies."
                    onRetry={fetchPolicies}
                />
            ) : policies.length === 0 ? (
                <EmptyState
                    icon={Shield}
                    title="No escalation policies yet"
                    description="Create a policy to control how incidents reach your responders — level by level, with timing you decide."
                    action={
                        <PrimaryButton onClick={openCreate}>
                            <Plus size={16} aria-hidden="true" /> Create policy
                        </PrimaryButton>
                    }
                />
            ) : (
                <div className="space-y-4">
                    {policies.map((policy) => (
                        <div key={policy.id} className="surface-card p-5">
                            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                                <div className="flex min-w-0 gap-3">
                                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-brand/10 text-brand">
                                        <Shield size={20} aria-hidden="true" />
                                    </span>
                                    <div className="min-w-0">
                                        <h3 className="truncate text-base font-semibold text-content">{policy.name}</h3>
                                        <p className="mt-0.5 text-sm text-content-secondary">
                                            {policy.description || 'No description provided'}
                                        </p>
                                    </div>
                                </div>
                                <div className="flex shrink-0 items-center gap-1.5">
                                    <IconButton label="Edit policy" onClick={() => openEdit(policy)}>
                                        <Pencil size={16} />
                                    </IconButton>
                                    <IconButton label="Delete policy" variant="destructive-outline" onClick={() => setDeleteTarget(policy)}>
                                        <Trash2 size={16} />
                                    </IconButton>
                                </div>
                            </div>

                            <div className="mt-4">
                                <EscalationFlow policy={policy} />
                            </div>

                            <dl className="mt-4 grid grid-cols-2 gap-4 border-t border-border pt-4 sm:grid-cols-3 lg:grid-cols-5">
                                <MetaItem label="Ring duration" value={`${policy.ring_timeout_sec ?? '—'}s`} />
                                <MetaItem label="Keypad timeout" value={`${policy.dtmf_timeout_sec ?? '—'}s`} />
                                <MetaItem label="Next-level delay" value={formatDelay(policy.escalation_delay_sec)} />
                                <MetaItem label="Calling number" value={policy.twilio_from_number || '—'} />
                                <MetaItem
                                    label="API token"
                                    value={
                                        policy.token_last4 ? (
                                            <Badge token="brand" icon={Key}>•••• {policy.token_last4}</Badge>
                                        ) : (
                                            <span className="text-content-tertiary">Not set</span>
                                        )
                                    }
                                />
                            </dl>
                        </div>
                    ))}
                </div>
            )}

            {/* Create / edit modal */}
            <Modal
                open={formOpen}
                onClose={() => !saving && setFormOpen(false)}
                title={editing ? 'Edit policy' : 'New escalation policy'}
                description="Responders are called Level 1 → Level 2 → Level 3 until someone acknowledges."
                size="xl"
                footer={
                    <>
                        <SecondaryButton onClick={() => setFormOpen(false)} disabled={saving}>
                            Cancel
                        </SecondaryButton>
                        <PrimaryButton type="submit" form="policy-form" loading={saving}>
                            {editing ? 'Save changes' : 'Create policy'}
                        </PrimaryButton>
                    </>
                }
            >
                <form id="policy-form" onSubmit={handleSubmit} className="space-y-6">
                    <section className="space-y-3">
                        <h4 className="text-sm font-semibold text-content">Policy details</h4>
                        <FormField
                            label="Policy name"
                            required
                            value={form.name}
                            onChange={(e) => setField('name', e.target.value)}
                            error={formErrors.name}
                            placeholder="e.g. Production database — critical"
                        />
                        <Field label="Description" htmlFor="policy-desc" optional>
                            <Textarea
                                id="policy-desc"
                                value={form.description}
                                onChange={(e) => setField('description', e.target.value)}
                                placeholder="When should this policy be used?"
                            />
                        </Field>
                    </section>

                    <section className="space-y-3">
                        <h4 className="text-sm font-semibold text-content">Escalation levels</h4>
                        <LevelBlock level={1} required form={form} onField={setField} onSelectContact={handleSelectContact} />
                        {formErrors.l1_phone && (
                            <p className="text-xs text-danger" role="alert">{formErrors.l1_phone}</p>
                        )}
                        <LevelBlock level={2} form={form} onField={setField} onSelectContact={handleSelectContact} />
                        <LevelBlock level={3} form={form} onField={setField} onSelectContact={handleSelectContact} />
                    </section>

                    <section className="space-y-3">
                        <h4 className="text-sm font-semibold text-content">Timing</h4>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <FormField
                                label="Ring duration (seconds)"
                                type="number"
                                min="5"
                                max="120"
                                hint="How long each responder's phone rings before moving on."
                                value={form.ring_timeout}
                                onChange={(e) => setField('ring_timeout', e.target.value)}
                            />
                            <FormField
                                label="Keypad response window (seconds)"
                                type="number"
                                min="3"
                                max="30"
                                hint="Time allowed to press a key to acknowledge."
                                value={form.dtmf_timeout}
                                onChange={(e) => setField('dtmf_timeout', e.target.value)}
                            />
                        </div>
                        <FormField
                            label="Delay before next level (minutes)"
                            type="number"
                            min="0"
                            hint="Wait time before escalating to the next responder. 0 escalates immediately when unanswered."
                            value={form.escalation_minutes}
                            onChange={(e) => setField('escalation_minutes', e.target.value)}
                        />
                    </section>

                    <section className="space-y-3">
                        <div className="flex items-center gap-2">
                            <Key size={15} className="text-content-tertiary" aria-hidden="true" />
                            <h4 className="text-sm font-semibold text-content">API token</h4>
                        </div>
                        <p className="text-sm text-content-secondary">
                            Generate a token to trigger incidents against this policy programmatically.
                        </p>
                        {!apiToken ? (
                            <SecondaryButton type="button" onClick={generateToken}>
                                <RefreshCw size={15} aria-hidden="true" /> Generate token
                            </SecondaryButton>
                        ) : (
                            <div className="space-y-2">
                                <div className="flex gap-2">
                                    <input
                                        readOnly
                                        value={apiToken}
                                        aria-label="Generated API token"
                                        className="h-9 flex-1 rounded-md border border-border bg-app px-3 font-mono text-xs text-content"
                                    />
                                    <Button type="button" variant={tokenCopied ? 'secondary' : 'primary'} onClick={copyToken}>
                                        {tokenCopied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
                                        {tokenCopied ? 'Copied' : 'Copy'}
                                    </Button>
                                </div>
                                <p className="text-xs text-warning">
                                    Save this token now — it won't be shown again after you close this form.
                                </p>
                                <pre className="overflow-x-auto rounded-md border border-border bg-app p-3 text-xs text-content-secondary">
{`curl -X POST $API_URL/api/incidents \\
  -H "Authorization: Bearer ${apiToken.slice(0, 8)}…" \\
  -H "Content-Type: application/json" \\
  -d '{"title":"Service down","severity":"critical","description":"..."}'`}
                                </pre>
                            </div>
                        )}
                    </section>
                </form>
            </Modal>

            <ConfirmDialog
                open={!!deleteTarget}
                onClose={() => setDeleteTarget(null)}
                onConfirm={confirmDelete}
                title="Delete this policy?"
                description={
                    deleteTarget
                        ? `"${deleteTarget.name}" will be permanently removed. Incidents can no longer be routed through it.`
                        : ''
                }
                confirmLabel="Delete policy"
                destructive
                loading={deleting}
            />
        </div>
    );
};

export default Policies;
