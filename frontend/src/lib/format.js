/*
 * Formatting utilities shared across the app.
 *
 * The backend returns naive ISO timestamps in UTC (no timezone suffix).
 * We normalize them to real Date objects and render in IST (Asia/Kolkata),
 * matching the platform's existing behavior.
 */

const IST_TZ = 'Asia/Kolkata';

/** Parse a server timestamp, treating tz-less strings as UTC. */
export const parseServerDate = (value) => {
    if (!value) return null;
    if (value instanceof Date) return value;
    const hasTz = /Z$|[+-]\d\d:?\d\d$/.test(value);
    const d = new Date(hasTz ? value : `${value}Z`);
    return Number.isNaN(d.getTime()) ? null : d;
};

/** Full date + time in IST, e.g. "Jul 20, 2:15 PM". */
export const formatDateTime = (value, opts = {}) => {
    const d = parseServerDate(value);
    if (!d) return '—';
    return d.toLocaleString('en-US', {
        timeZone: IST_TZ,
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
        ...opts,
    });
};

/** Time only in IST, e.g. "14:15". */
export const formatTime = (value) => {
    const d = parseServerDate(value);
    if (!d) return '—';
    return d.toLocaleTimeString('en-US', {
        timeZone: IST_TZ,
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
    });
};

/** Date only in IST, e.g. "Jul 20, 2026". */
export const formatDate = (value) => {
    const d = parseServerDate(value);
    if (!d) return '—';
    return d.toLocaleDateString('en-US', {
        timeZone: IST_TZ,
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    });
};

/** Relative time, e.g. "just now", "5m ago", "2h ago", "3d ago". */
export const timeAgo = (value) => {
    const d = parseServerDate(value);
    if (!d) return '—';
    const seconds = Math.floor((Date.now() - d.getTime()) / 1000);
    if (seconds < 0) return 'just now';
    if (seconds < 60) return 'just now';
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    if (days < 30) return `${days}d ago`;
    const months = Math.floor(days / 30);
    if (months < 12) return `${months}mo ago`;
    return `${Math.floor(months / 12)}y ago`;
};

/** Human duration between a start time and now (or an end time). */
export const durationSince = (start, end) => {
    const s = parseServerDate(start);
    if (!s) return '—';
    const e = end ? parseServerDate(end) : new Date();
    const diffMins = Math.max(0, Math.floor((e.getTime() - s.getTime()) / 60000));
    if (diffMins < 60) return `${diffMins}m`;
    const hrs = Math.floor(diffMins / 60);
    if (hrs < 24) return `${hrs}h ${diffMins % 60}m`;
    const days = Math.floor(hrs / 24);
    return `${days}d ${hrs % 24}h`;
};

/**
 * Format a phone number for display without altering the value sent to the API.
 * Groups an E.164-style number, e.g. "+1 415 555 0198".
 */
export const formatPhone = (raw) => {
    if (!raw) return '—';
    const value = String(raw).trim();
    const match = value.match(/^(\+\d{1,3})?[\s-]?(\d{3,})$/);
    if (!match) return value;
    const [, cc = '', rest] = match;
    const groups = rest.replace(/(\d{3,4})(?=\d)/g, '$1 ').trim();
    return `${cc} ${groups}`.trim();
};

/**
 * Partially mask a phone number for surfaces where the full value is sensitive,
 * keeping the country code and last two digits: "+1 ••• •• 98".
 */
export const maskPhone = (raw) => {
    if (!raw) return '—';
    const value = String(raw).trim();
    const digits = value.replace(/\D/g, '');
    if (digits.length < 4) return value;
    const last2 = digits.slice(-2);
    const ccMatch = value.match(/^\+\d{1,3}/);
    const cc = ccMatch ? ccMatch[0] : '';
    return `${cc} •••• ${last2}`.trim();
};

/** Short id label from a UUID or arbitrary id string. */
export const shortId = (id) => {
    if (!id) return '';
    return String(id).split('-')[0].slice(0, 8);
};

/** Initials from a full name, max 2 chars. */
export const initials = (name) => {
    if (!name) return '?';
    return name
        .trim()
        .split(/\s+/)
        .map((n) => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2);
};

/** Safe extraction of an axios error message. */
export const errorMessage = (error, fallback = 'Something went wrong. Please try again.') => {
    const detail = error?.response?.data?.detail;
    if (typeof detail === 'string') return detail;
    if (Array.isArray(detail) && detail[0]?.msg) return detail[0].msg;
    if (error?.message && error.message !== 'Network Error') {
        if (error.message === 'Network Error') return 'Unable to reach the server.';
        return fallback;
    }
    if (error?.message === 'Network Error') return 'Unable to reach the server.';
    return fallback;
};
