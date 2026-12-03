import React from 'react';
import clsx from 'clsx';
import MuiButton from '@mui/material/Button';
import MuiIconButton from '@mui/material/IconButton';
import CircularProgress from '@mui/material/CircularProgress';
import Tooltip from '@mui/material/Tooltip';

/*
 * Material buttons behind the project's existing API.
 *
 * Pages keep calling <PrimaryButton size="sm" loading>…</PrimaryButton>; this
 * module translates that vocabulary into MUI variants so every screen picks up
 * Material ripples, state layers and focus rings with no page-level edits.
 */

/** Local variant name → MUI variant + colour. */
const VARIANTS = {
    primary: { variant: 'contained', color: 'primary' },
    secondary: { variant: 'outlined', color: 'inherit' },
    ghost: { variant: 'text', color: 'inherit' },
    destructive: { variant: 'contained', color: 'error' },
    'destructive-outline': { variant: 'outlined', color: 'error' },
};

const SIZES = { sm: 'small', md: 'medium', lg: 'large' };

/* Per-variant tweaks that are cheaper to express as sx than as theme rules,
   because they only apply to this project's button vocabulary. */
const VARIANT_SX = {
    secondary: {
        borderColor: 'divider',
        color: 'text.primary',
        '&:hover': { borderColor: 'rgba(79, 70, 229, 0.5)', color: 'primary.main' },
    },
    destructive: {
        boxShadow: '0 1px 2px rgba(220, 38, 38, 0.14), 0 10px 28px -12px rgba(220, 38, 38, 0.42)',
        '&:hover': {
            boxShadow: '0 2px 4px rgba(220, 38, 38, 0.16), 0 14px 32px -12px rgba(220, 38, 38, 0.5)',
        },
    },
    'destructive-outline': {
        backgroundColor: 'rgba(220, 38, 38, 0.04)',
        borderColor: 'rgba(220, 38, 38, 0.3)',
        '&:hover': {
            backgroundColor: 'rgba(220, 38, 38, 0.1)',
            borderColor: 'error.main',
            color: 'error.main',
        },
    },
};

/** Base button. Prefer the named exports below for common intents. */
export const Button = React.forwardRef(function Button(
    { variant = 'primary', size = 'md', loading = false, className, children, disabled, sx, ...props },
    ref
) {
    const { variant: muiVariant, color } = VARIANTS[variant] || VARIANTS.primary;

    return (
        <MuiButton
            ref={ref}
            variant={muiVariant}
            color={color}
            size={SIZES[size] || 'medium'}
            disabled={disabled || loading}
            className={className}
            // Icons are passed inline as children throughout the app rather
            // than via startIcon, so keep them aligned and evenly spaced.
            sx={{
                gap: 1,
                '& > svg': { flexShrink: 0 },
                ...VARIANT_SX[variant],
                ...sx,
            }}
            {...props}
        >
            {loading && (
                <CircularProgress
                    size={15}
                    thickness={5}
                    color="inherit"
                    aria-hidden="true"
                    sx={{ mr: 0.25 }}
                />
            )}
            {children}
        </MuiButton>
    );
});

export const PrimaryButton = (props) => <Button variant="primary" {...props} />;
export const SecondaryButton = (props) => <Button variant="secondary" {...props} />;
export const GhostButton = (props) => <Button variant="ghost" {...props} />;
export const DestructiveButton = (props) => <Button variant="destructive" {...props} />;

const ICON_SIZES = { sm: 34, md: 40, lg: 44 };

const ICON_VARIANT_SX = {
    primary: {
        backgroundColor: 'primary.main',
        color: 'primary.contrastText',
        boxShadow: 'var(--shadow-brand)',
        '&:hover': { backgroundColor: 'primary.dark', color: 'primary.contrastText' },
    },
    secondary: {
        border: '1px solid',
        borderColor: 'divider',
        backgroundColor: 'background.paper',
        '&:hover': { borderColor: 'rgba(79, 70, 229, 0.5)', color: 'primary.main' },
    },
    destructive: {
        color: 'error.main',
        '&:hover': { backgroundColor: 'rgba(220, 38, 38, 0.08)', color: 'error.main' },
    },
    'destructive-outline': {
        border: '1px solid',
        borderColor: 'rgba(220, 38, 38, 0.3)',
        backgroundColor: 'rgba(220, 38, 38, 0.04)',
        color: 'error.main',
        '&:hover': { backgroundColor: 'rgba(220, 38, 38, 0.1)', borderColor: 'error.main' },
    },
};

/** Icon-only button. `label` is required for screen readers. */
export const IconButton = React.forwardRef(function IconButton(
    { label, variant = 'ghost', size = 'md', className, children, sx, tooltip = true, ...props },
    ref
) {
    const dimension = ICON_SIZES[size] || ICON_SIZES.md;
    const withTooltip = tooltip && !!label;

    const button = (
        <MuiIconButton
            ref={ref}
            aria-label={label}
            // With a tooltip the className moves to the wrapper, so responsive
            // visibility classes hide the whole control rather than leaving an
            // empty inline-flex box behind in a gapped flex row.
            className={withTooltip ? undefined : className}
            sx={{
                width: dimension,
                height: dimension,
                ...ICON_VARIANT_SX[variant],
                ...sx,
            }}
            {...props}
        >
            {children}
        </MuiIconButton>
    );

    // A bare icon needs a visible name on hover, not only for screen readers.
    // The wrapper's display comes from a utility class, not an inline style, so
    // responsive visibility classes passed by the caller (`sm:hidden`) can still
    // win — an inline `display` would override them at every breakpoint.
    return withTooltip ? (
        <Tooltip title={label} placement="bottom">
            <span className={clsx('inline-flex', className)}>{button}</span>
        </Tooltip>
    ) : (
        button
    );
});

export default Button;
