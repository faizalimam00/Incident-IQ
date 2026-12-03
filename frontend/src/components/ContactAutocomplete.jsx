import React, { useState, useEffect, useRef, useId } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/axios';
import { Search, Loader2, Mail, Phone, X } from 'lucide-react';
import clsx from 'clsx';
import { formatPhone, initials } from '../lib/format';

/**
 * Debounced responder search that autofills a selected contact. Value passed to
 * the API is never altered here. Keyboard accessible (arrow keys, Enter, Esc).
 */
const ContactAutocomplete = ({
    value = '',
    onChange,
    onSelect,
    placeholder = 'Search responders by name or email…',
    error = '',
    disabled = false,
    id,
}) => {
    const [searchTerm, setSearchTerm] = useState('');
    const [contacts, setContacts] = useState([]);
    const [loading, setLoading] = useState(false);
    const [open, setOpen] = useState(false);
    const [activeIndex, setActiveIndex] = useState(-1);
    const wrapperRef = useRef(null);
    const generatedId = useId();
    const inputId = id || generatedId;
    const listboxId = `${inputId}-listbox`;

    useEffect(() => {
        if (!searchTerm) {
            setContacts([]);
            setOpen(false);
            return undefined;
        }
        const timer = setTimeout(async () => {
            try {
                setLoading(true);
                const { data } = await api.get('/contacts/', {
                    params: { search: searchTerm, status: 'Active', limit: 10 },
                });
                setContacts(data);
                setOpen(true);
            } catch (err) {
                console.error('Responder search failed', err);
                setContacts([]);
            } finally {
                setLoading(false);
            }
        }, 300);
        return () => clearTimeout(timer);
    }, [searchTerm]);

    useEffect(() => {
        const onDocClick = (e) => {
            if (wrapperRef.current && !wrapperRef.current.contains(e.target)) setOpen(false);
        };
        document.addEventListener('mousedown', onDocClick);
        return () => document.removeEventListener('mousedown', onDocClick);
    }, []);

    const select = (contact) => {
        setSearchTerm('');
        setOpen(false);
        setActiveIndex(-1);
        onSelect?.(contact);
        onChange?.(contact.email);
    };

    const clear = () => {
        setSearchTerm('');
        onChange?.('');
        onSelect?.(null);
    };

    const handleKeyDown = (e) => {
        if (!open) return;
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActiveIndex((i) => Math.min(i + 1, contacts.length - 1));
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActiveIndex((i) => Math.max(i - 1, 0));
        } else if (e.key === 'Enter' && activeIndex >= 0) {
            e.preventDefault();
            select(contacts[activeIndex]);
        } else if (e.key === 'Escape') {
            setOpen(false);
        }
    };

    return (
        <div ref={wrapperRef} className="relative">
            <div className="relative">
                <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-content-tertiary" aria-hidden="true" />
                <input
                    id={inputId}
                    type="text"
                    role="combobox"
                    aria-expanded={open}
                    aria-controls={listboxId}
                    aria-autocomplete="list"
                    aria-invalid={!!error || undefined}
                    value={value || searchTerm}
                    onChange={(e) => {
                        setSearchTerm(e.target.value);
                        if (!e.target.value) onChange?.('');
                    }}
                    onFocus={() => searchTerm && contacts.length > 0 && setOpen(true)}
                    onKeyDown={handleKeyDown}
                    placeholder={placeholder}
                    disabled={disabled}
                    className={clsx(
                        'h-9 w-full rounded-md border bg-app pl-9 pr-9 text-sm text-content placeholder:text-content-tertiary',
                        'focus:outline-none focus:ring-2 focus:ring-focusring/60 focus:border-brand disabled:opacity-60',
                        error ? 'border-danger' : 'border-border'
                    )}
                />
                {loading && <Loader2 size={16} className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-brand" aria-hidden="true" />}
                {value && !loading && (
                    <button type="button" onClick={clear} aria-label="Clear selection" className="absolute right-2.5 top-1/2 -translate-y-1/2 text-content-tertiary hover:text-content">
                        <X size={16} />
                    </button>
                )}
            </div>

            {error && <p className="mt-1 text-xs text-danger" role="alert">{error}</p>}

            {open && (
                <ul
                    id={listboxId}
                    role="listbox"
                    className="absolute z-20 mt-1.5 max-h-72 w-full overflow-y-auto rounded-md border border-border bg-surface shadow-lg animate-slide-up"
                >
                    {contacts.length > 0 ? (
                        contacts.map((contact, index) => (
                            <li key={contact.id} role="option" aria-selected={activeIndex === index}>
                                <button
                                    type="button"
                                    onClick={() => select(contact)}
                                    onMouseEnter={() => setActiveIndex(index)}
                                    className={clsx(
                                        'flex w-full items-start gap-3 px-3 py-2.5 text-left',
                                        activeIndex === index ? 'bg-surface-hover' : 'hover:bg-surface-hover'
                                    )}
                                >
                                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand/15 text-xs font-semibold text-brand">
                                        {initials(contact.full_name)}
                                    </span>
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate text-sm font-medium text-content">{contact.full_name}</span>
                                        <span className="mt-0.5 flex items-center gap-1 text-xs text-content-secondary">
                                            <Mail size={11} aria-hidden="true" /> {contact.email}
                                        </span>
                                        <span className="mt-0.5 flex items-center gap-1 text-xs text-content-tertiary">
                                            <Phone size={11} aria-hidden="true" /> {formatPhone(contact.phone)}
                                        </span>
                                    </span>
                                </button>
                            </li>
                        ))
                    ) : (
                        !loading && searchTerm && (
                            <li className="px-3 py-4 text-center text-sm text-content-tertiary">
                                No active responders found.{' '}
                                <Link to="/app/users" className="text-brand hover:underline">Add one</Link>
                            </li>
                        )
                    )}
                </ul>
            )}
        </div>
    );
};

export default ContactAutocomplete;
