import React, { useEffect, useState, useCallback } from 'react';
import { Plus, Search, Edit, UserX, Users as UsersIcon, Mail, Phone } from 'lucide-react';
import api from '../api/axios';
import {
    PageHeader, PrimaryButton, SecondaryButton, IconButton,
    Badge, Modal, ConfirmDialog, TableSkeleton, EmptyState, ErrorState,
    FormField, PhoneField, SelectField,
} from '../components/ui';
import { formatPhone, initials, errorMessage } from '../lib/format';
import { useToast } from '../components/ui/Toast';

const EMPTY_FORM = {
    full_name: '',
    email: '',
    phone: '',
    designation: '',
    role: 'Responder',
    status: 'Active',
};

const ROLE_TOKEN = {
    Admin: 'brand',
    Responder: 'acknowledged',
    Observer: 'silenced',
};

const emailValid = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
const phoneValid = (phone) => /^\+?[1-9]\d{9,14}$/.test(phone.trim());

const RoleBadge = ({ role }) => <Badge token={ROLE_TOKEN[role] || 'silenced'}>{role}</Badge>;
const StatusPill = ({ status }) => (
    <Badge token={status === 'Active' ? 'resolved' : 'silenced'} dot>
        {status}
    </Badge>
);

const Users = () => {
    const toast = useToast();
    const [contacts, setContacts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    const [search, setSearch] = useState('');
    const [roleFilter, setRoleFilter] = useState('');
    const [statusFilter, setStatusFilter] = useState('');

    const [drawerOpen, setDrawerOpen] = useState(false);
    const [editing, setEditing] = useState(null);
    const [form, setForm] = useState(EMPTY_FORM);
    const [formErrors, setFormErrors] = useState({});
    const [saving, setSaving] = useState(false);

    const [toDeactivate, setToDeactivate] = useState(null);
    const [deactivating, setDeactivating] = useState(false);

    const hasFilters = !!(search || roleFilter || statusFilter);

    const fetchContacts = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const params = {};
            if (search) params.search = search;
            if (roleFilter) params.role = roleFilter;
            if (statusFilter) params.status = statusFilter;
            const { data } = await api.get('/contacts/', { params });
            setContacts(data);
        } catch (err) {
            setError(errorMessage(err, 'Failed to load responders.'));
        } finally {
            setLoading(false);
        }
    }, [search, roleFilter, statusFilter]);

    useEffect(() => {
        fetchContacts();
    }, [fetchContacts]);

    const openCreate = () => {
        setEditing(null);
        setForm(EMPTY_FORM);
        setFormErrors({});
        setDrawerOpen(true);
    };

    const openEdit = (contact) => {
        setEditing(contact);
        setForm({
            full_name: contact.full_name || '',
            email: contact.email || '',
            phone: contact.phone || '',
            designation: contact.designation || '',
            role: contact.role || 'Responder',
            status: contact.status || 'Active',
        });
        setFormErrors({});
        setDrawerOpen(true);
    };

    const closeDrawer = () => {
        if (saving) return;
        setDrawerOpen(false);
        setEditing(null);
    };

    const setField = (name, value) => {
        setForm((f) => ({ ...f, [name]: value }));
        if (formErrors[name]) setFormErrors((e) => ({ ...e, [name]: '' }));
    };

    const validate = () => {
        const errs = {};
        if (!form.full_name.trim()) errs.full_name = 'Full name is required';
        if (!form.email.trim()) errs.email = 'Email is required';
        else if (!emailValid(form.email)) errs.email = 'Enter a valid email address';
        if (!form.phone.trim()) errs.phone = 'Phone number is required';
        else if (!phoneValid(form.phone)) errs.phone = 'Enter a valid number with country code';
        setFormErrors(errs);
        return Object.keys(errs).length === 0;
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!validate()) return;
        setSaving(true);
        try {
            if (editing) {
                await api.put(`/contacts/${editing.id}`, form);
                toast.success('Responder updated');
            } else {
                await api.post('/contacts/', form);
                toast.success('Responder added');
            }
            setDrawerOpen(false);
            setEditing(null);
            fetchContacts();
        } catch (err) {
            const detail = err?.response?.data?.detail;
            if (err?.response?.status === 400 && typeof detail === 'string' && /email/i.test(detail)) {
                setFormErrors((prev) => ({ ...prev, email: detail }));
            } else {
                toast.error(errorMessage(err, `Failed to ${editing ? 'update' : 'add'} responder`));
            }
        } finally {
            setSaving(false);
        }
    };

    const confirmDeactivate = async () => {
        if (!toDeactivate) return;
        setDeactivating(true);
        try {
            await api.delete(`/contacts/${toDeactivate.id}`);
            toast.success(`${toDeactivate.full_name} deactivated`);
            setToDeactivate(null);
            fetchContacts();
        } catch (err) {
            toast.error(errorMessage(err, 'Failed to deactivate responder'));
        } finally {
            setDeactivating(false);
        }
    };

    const clearFilters = () => {
        setSearch('');
        setRoleFilter('');
        setStatusFilter('');
    };

    return (
        <div>
            <PageHeader
                title="Responders"
                description="Contacts reached by phone during an escalation. This directory is separate from dashboard sign-in accounts."
                actions={
                    <PrimaryButton onClick={openCreate}>
                        <Plus size={16} aria-hidden="true" /> Add responder
                    </PrimaryButton>
                }
            />

            {/* Toolbar */}
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="relative flex-1">
                    <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-content-tertiary" aria-hidden="true" />
                    <input
                        type="search"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search by name or email…"
                        aria-label="Search responders"
                        className="h-9 w-full rounded-md border border-border bg-app pl-9 pr-3 text-sm text-content placeholder:text-content-tertiary focus:outline-none focus:ring-2 focus:ring-focusring/60 focus:border-brand"
                    />
                </div>
                <select
                    value={roleFilter}
                    onChange={(e) => setRoleFilter(e.target.value)}
                    aria-label="Filter by role"
                    className="h-9 rounded-md border border-border bg-app px-3 text-sm text-content focus:outline-none focus:ring-2 focus:ring-focusring/60 focus:border-brand"
                >
                    <option value="">All roles</option>
                    <option value="Admin">Admin</option>
                    <option value="Responder">Responder</option>
                    <option value="Observer">Observer</option>
                </select>
                <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    aria-label="Filter by status"
                    className="h-9 rounded-md border border-border bg-app px-3 text-sm text-content focus:outline-none focus:ring-2 focus:ring-focusring/60 focus:border-brand"
                >
                    <option value="">All statuses</option>
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                </select>
                {hasFilters && (
                    <SecondaryButton onClick={clearFilters}>Clear filters</SecondaryButton>
                )}
            </div>

            {!loading && !error && (
                <p className="mb-3 text-sm text-content-secondary" aria-live="polite">
                    {contacts.length} {contacts.length === 1 ? 'responder' : 'responders'}
                </p>
            )}

            {/* Content states */}
            {loading ? (
                <TableSkeleton rows={6} cols={5} />
            ) : error ? (
                <ErrorState description={error} onRetry={fetchContacts} />
            ) : contacts.length === 0 ? (
                hasFilters ? (
                    <EmptyState
                        icon={Search}
                        title="No responders match your filters"
                        description="Try a different search term or clear the filters."
                        action={<SecondaryButton onClick={clearFilters}>Clear filters</SecondaryButton>}
                    />
                ) : (
                    <EmptyState
                        icon={UsersIcon}
                        title="No responders yet"
                        description="Add the people who should be contacted when an incident escalates."
                        action={
                            <PrimaryButton onClick={openCreate}>
                                <Plus size={16} aria-hidden="true" /> Add responder
                            </PrimaryButton>
                        }
                    />
                )
            ) : (
                <>
                    {/* Desktop table */}
                    <div className="hidden overflow-hidden rounded-lg border border-border md:block">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="border-b border-border bg-surface text-left">
                                    <th scope="col" className="px-4 py-3 font-medium text-content-secondary">Responder</th>
                                    <th scope="col" className="px-4 py-3 font-medium text-content-secondary">Contact</th>
                                    <th scope="col" className="px-4 py-3 font-medium text-content-secondary">Designation</th>
                                    <th scope="col" className="px-4 py-3 font-medium text-content-secondary">Role</th>
                                    <th scope="col" className="px-4 py-3 font-medium text-content-secondary">Status</th>
                                    <th scope="col" className="px-4 py-3 text-right font-medium text-content-secondary">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border">
                                {contacts.map((c) => {
                                    const inactive = c.status !== 'Active';
                                    return (
                                        <tr key={c.id} className={inactive ? 'bg-surface/40' : 'bg-surface'}>
                                            <td className={`px-4 py-3 ${inactive ? 'opacity-60' : ''}`}>
                                                <div className="flex items-center gap-3">
                                                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand/15 text-xs font-semibold text-brand">
                                                        {initials(c.full_name)}
                                                    </span>
                                                    <span className="font-medium text-content">{c.full_name}</span>
                                                </div>
                                            </td>
                                            <td className={`px-4 py-3 ${inactive ? 'opacity-60' : ''}`}>
                                                <div className="flex items-center gap-1.5 text-content-secondary">
                                                    <Mail size={13} className="text-content-tertiary" aria-hidden="true" /> {c.email}
                                                </div>
                                                <div className="mt-0.5 flex items-center gap-1.5 text-content-tertiary">
                                                    <Phone size={13} aria-hidden="true" /> {formatPhone(c.phone)}
                                                </div>
                                            </td>
                                            <td className={`px-4 py-3 text-content-secondary ${inactive ? 'opacity-60' : ''}`}>
                                                {c.designation || '—'}
                                            </td>
                                            <td className={`px-4 py-3 ${inactive ? 'opacity-60' : ''}`}>
                                                <RoleBadge role={c.role} />
                                            </td>
                                            <td className="px-4 py-3">
                                                <StatusPill status={c.status} />
                                            </td>
                                            <td className="px-4 py-3">
                                                <div className="flex items-center justify-end gap-1">
                                                    <IconButton label={`Edit ${c.full_name}`} onClick={() => openEdit(c)}>
                                                        <Edit size={16} />
                                                    </IconButton>
                                                    {c.status === 'Active' && (
                                                        <IconButton label={`Deactivate ${c.full_name}`} onClick={() => setToDeactivate(c)}>
                                                            <UserX size={16} />
                                                        </IconButton>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>

                    {/* Mobile cards */}
                    <ul className="space-y-3 md:hidden">
                        {contacts.map((c) => {
                            const inactive = c.status !== 'Active';
                            return (
                                <li key={c.id} className={`surface-card p-4 ${inactive ? 'opacity-70' : ''}`}>
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="flex items-center gap-3">
                                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand/15 text-xs font-semibold text-brand">
                                                {initials(c.full_name)}
                                            </span>
                                            <div className="min-w-0">
                                                <p className="font-medium text-content">{c.full_name}</p>
                                                <p className="truncate text-xs text-content-tertiary">{c.designation || '—'}</p>
                                            </div>
                                        </div>
                                        <StatusPill status={c.status} />
                                    </div>
                                    <div className="mt-3 space-y-1 text-sm">
                                        <div className="flex items-center gap-1.5 text-content-secondary">
                                            <Mail size={13} className="text-content-tertiary" aria-hidden="true" /> {c.email}
                                        </div>
                                        <div className="flex items-center gap-1.5 text-content-tertiary">
                                            <Phone size={13} aria-hidden="true" /> {formatPhone(c.phone)}
                                        </div>
                                    </div>
                                    <div className="mt-3 flex items-center justify-between">
                                        <RoleBadge role={c.role} />
                                        <div className="flex gap-2">
                                            <SecondaryButton size="sm" onClick={() => openEdit(c)}>
                                                <Edit size={14} aria-hidden="true" /> Edit
                                            </SecondaryButton>
                                            {c.status === 'Active' && (
                                                <SecondaryButton size="sm" onClick={() => setToDeactivate(c)}>
                                                    <UserX size={14} aria-hidden="true" /> Deactivate
                                                </SecondaryButton>
                                            )}
                                        </div>
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                </>
            )}

            {/* Add / Edit form */}
            <Modal
                open={drawerOpen}
                onClose={closeDrawer}
                title={editing ? 'Edit responder' : 'Add responder'}
                description={editing ? 'Update this contact’s details.' : 'Add a contact to reach during escalations.'}
                size="md"
            >
                <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                    <FormField
                        label="Full name"
                        name="full_name"
                        required
                        value={form.full_name}
                        onChange={(e) => setField('full_name', e.target.value)}
                        error={formErrors.full_name}
                        placeholder="Jane Cooper"
                    />
                    <FormField
                        label="Email"
                        name="email"
                        type="email"
                        required
                        value={form.email}
                        onChange={(e) => setField('email', e.target.value)}
                        error={formErrors.email}
                        placeholder="jane@company.com"
                    />
                    <PhoneField
                        label="Phone number"
                        name="phone"
                        required
                        value={form.phone}
                        onChange={(e) => setField('phone', e.target.value)}
                        error={formErrors.phone}
                        placeholder="+1 415 555 0198"
                    />
                    <FormField
                        label="Designation"
                        name="designation"
                        optional
                        value={form.designation}
                        onChange={(e) => setField('designation', e.target.value)}
                        placeholder="Senior SRE"
                        hint="Job title shown alongside this responder."
                    />
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <SelectField
                            label="Role"
                            name="role"
                            value={form.role}
                            onChange={(e) => setField('role', e.target.value)}
                        >
                            <option value="Admin">Admin</option>
                            <option value="Responder">Responder</option>
                            <option value="Observer">Observer</option>
                        </SelectField>
                        <SelectField
                            label="Status"
                            name="status"
                            value={form.status}
                            onChange={(e) => setField('status', e.target.value)}
                            hint={editing ? 'Set to Active to reactivate.' : undefined}
                        >
                            <option value="Active">Active</option>
                            <option value="Inactive">Inactive</option>
                        </SelectField>
                    </div>
                    <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
                        <SecondaryButton type="button" onClick={closeDrawer} disabled={saving}>
                            Cancel
                        </SecondaryButton>
                        <PrimaryButton type="submit" loading={saving}>
                            {editing ? 'Save changes' : 'Add responder'}
                        </PrimaryButton>
                    </div>
                </form>
            </Modal>

            <ConfirmDialog
                open={!!toDeactivate}
                onClose={() => (deactivating ? null : setToDeactivate(null))}
                onConfirm={confirmDeactivate}
                title={`Deactivate ${toDeactivate?.full_name || 'responder'}?`}
                description="They will be marked inactive and skipped during escalations. You can reactivate them later by editing their status."
                confirmLabel="Deactivate"
                destructive
                loading={deactivating}
            />
        </div>
    );
};

export default Users;
