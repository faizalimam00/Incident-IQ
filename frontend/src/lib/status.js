/*
 * Central status & severity configuration.
 *
 * The backend uses these incident statuses: NEW, CALLING, ACKNOWLEDGED,
 * FAILED, RESOLVED. The UI historically collapses NEW / CALLING / FAILED into
 * a single "TRIGGERED" display state, plus a derived "SILENCED" state driven by
 * the is_silenced flag. We keep that compatibility while exposing the raw
 * underlying status where it adds clarity (e.g. incident detail views).
 */

// Lucide icon names — resolved to components at call sites to keep this file
// framework-light and tree-shakeable.
export const RAW_STATUS = {
    NEW: 'NEW',
    CALLING: 'CALLING',
    ACKNOWLEDGED: 'ACKNOWLEDGED',
    FAILED: 'FAILED',
    RESOLVED: 'RESOLVED',
};

const OPEN_RAW = ['NEW', 'CALLING', 'FAILED', 'TRIGGERED'];

/** Collapse raw backend status into the simplified UI status. */
export const normalizeStatus = (status) => {
    if (OPEN_RAW.includes(status)) return 'TRIGGERED';
    return status;
};

/** Simplified status shown in badges/lists. Honors the silenced flag. */
export const displayStatus = (incident) => {
    if (!incident) return 'TRIGGERED';
    const raw = incident.status?.value || incident.status;
    if (incident.is_silenced && raw !== 'RESOLVED') return 'SILENCED';
    return normalizeStatus(raw);
};

/**
 * Config for each *display* status. `icon` is a lucide icon name; `token` maps
 * to a design token color used for text/border/background/dot.
 */
export const STATUS_CONFIG = {
    TRIGGERED: { label: 'Triggered', token: 'triggered', icon: 'AlertCircle' },
    CALLING: { label: 'Calling', token: 'calling', icon: 'PhoneCall' },
    ACKNOWLEDGED: { label: 'Acknowledged', token: 'acknowledged', icon: 'UserCheck' },
    RESOLVED: { label: 'Resolved', token: 'resolved', icon: 'CheckCircle2' },
    FAILED: { label: 'Failed', token: 'failed', icon: 'XCircle' },
    SILENCED: { label: 'Silenced', token: 'silenced', icon: 'BellOff' },
    NEW: { label: 'New', token: 'triggered', icon: 'AlertCircle' },
};

export const getStatusConfig = (status) =>
    STATUS_CONFIG[status] || STATUS_CONFIG[normalizeStatus(status)] || {
        label: status || 'Unknown',
        token: 'silenced',
        icon: 'Circle',
    };

/** Severity config. Backend severity is a free string; we normalize casing. */
export const SEVERITY_CONFIG = {
    critical: { label: 'Critical', token: 'critical', rank: 4 },
    high: { label: 'High', token: 'high', rank: 3 },
    medium: { label: 'Medium', token: 'medium', rank: 2 },
    low: { label: 'Low', token: 'low', rank: 1 },
};

export const getSeverityConfig = (severity) => {
    const key = String(severity || '').toLowerCase();
    return (
        SEVERITY_CONFIG[key] || {
            label: severity ? String(severity) : 'Unknown',
            token: 'silenced',
            rank: 0,
        }
    );
};

/** Tailwind classes for a token-colored soft badge. */
export const tokenBadgeClass = (token) =>
    `text-${token} bg-${token}/10 border-${token}/25`;

/*
 * Tailwind can only see class names that appear literally in source. The
 * dynamic `text-${token}` strings above are enumerated here so the JIT compiler
 * keeps them. Do not remove — this array is intentionally unused at runtime.
 *
 * text-triggered bg-triggered/10 border-triggered/25
 * text-calling bg-calling/10 border-calling/25
 * text-acknowledged bg-acknowledged/10 border-acknowledged/25
 * text-resolved bg-resolved/10 border-resolved/25
 * text-failed bg-failed/10 border-failed/25
 * text-silenced bg-silenced/10 border-silenced/25
 * text-critical bg-critical/10 border-critical/25
 * text-high bg-high/10 border-high/25
 * text-medium bg-medium/10 border-medium/25
 * text-low bg-low/10 border-low/25
 * bg-triggered bg-calling bg-acknowledged bg-resolved bg-failed bg-silenced
 * bg-critical bg-high bg-medium bg-low
 */
