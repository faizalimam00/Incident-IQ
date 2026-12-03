import React from 'react';
import Chip from '@mui/material/Chip';
import {
    AlertCircle, PhoneCall, UserCheck, CheckCircle2, XCircle, BellOff, Circle,
} from 'lucide-react';
import { getStatusConfig, getSeverityConfig, displayStatus } from '../../lib/status';

const ICONS = {
    AlertCircle, PhoneCall, UserCheck, CheckCircle2, XCircle, BellOff, Circle,
};

/**
 * Generic soft badge colored by a design token.
 *
 * Colour is resolved straight from the CSS custom property rather than through
 * Tailwind classes, so any token works without needing a safelist entry — and
 * a token change in `index.css` propagates here with no rebuild of class names.
 */
export const Badge = ({ token = 'silenced', icon: Icon, children, className, dot = false }) => (
    <Chip
        size="small"
        variant="outlined"
        className={className}
        icon={
            dot ? (
                <span
                    aria-hidden="true"
                    style={{
                        width: 6,
                        height: 6,
                        borderRadius: 999,
                        background: `rgb(var(--${token}))`,
                    }}
                />
            ) : Icon ? (
                <Icon size={12} aria-hidden="true" />
            ) : undefined
        }
        label={children}
        sx={{
            height: 22,
            color: `rgb(var(--${token}))`,
            backgroundColor: `rgb(var(--${token}) / 0.1)`,
            borderColor: `rgb(var(--${token}) / 0.25)`,
            '& .MuiChip-icon': { color: 'inherit', marginLeft: '6px', marginRight: '-2px' },
            '& .MuiChip-label': { paddingInline: '7px', fontSize: 11.5, fontWeight: 600 },
        }}
    />
);

/**
 * Status badge. Pass either a display status string, or an `incident` object to
 * derive the status (including the silenced flag). Uses icon + text so the state
 * never depends on color alone.
 */
export const StatusBadge = ({ status, incident, className }) => {
    const value = incident ? displayStatus(incident) : status;
    const cfg = getStatusConfig(value);
    const Icon = ICONS[cfg.icon] || Circle;
    return (
        <Badge token={cfg.token} icon={Icon} className={className}>
            {cfg.label}
        </Badge>
    );
};

/** Severity badge with a rank dot + label. */
export const SeverityBadge = ({ severity, className }) => {
    const cfg = getSeverityConfig(severity);
    return (
        <Badge token={cfg.token} dot className={className}>
            {cfg.label}
        </Badge>
    );
};

/** Explicit silenced indicator, optionally with an "until" time. */
export const SilencedBadge = ({ until, className }) => (
    <Badge token="silenced" icon={BellOff} className={className}>
        Silenced{until ? ` · until ${until}` : ''}
    </Badge>
);

export default Badge;
