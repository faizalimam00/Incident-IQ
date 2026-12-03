import { createTheme } from '@mui/material/styles';

/*
 * MUI theme — Swiss Modernism: ink, paper, signal red, resolved green.
 *
 * This mirrors the CSS custom properties in `index.css` one-for-one, so a MUI
 * <Button> and a Tailwind `btn-solid` sitting side by side are indistinguishable.
 * When a value changes here it must change there too; the token names are kept
 * identical to make that mapping obvious.
 */

const UI_FONT = '"Inter", "Avenir Next", "Segoe UI", Helvetica, Arial, sans-serif';
const DISPLAY_FONT = '"Space Grotesk", "Inter", system-ui, sans-serif';
const MONO_FONT = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';

/** Raw palette values. Kept in one place so overrides never drift. */
export const palette = {
    surface: '#ffffff',
    canvas: '#fafafa',
    muted: '#f4f4f5',
    hover: '#eeeef0',
    border: '#e4e4e7',
    borderStrong: '#d4d4d8',
    ink: '#0a0a0a',
    inkSecondary: '#52525b',
    inkTertiary: '#94949c',
    brand: '#dc2626',
    brandHover: '#b91c1c',
    brandSoft: '#fef2f2',
    focus: '#dc2626',
};

const shadows = {
    sm: '0 1px 2px rgba(10, 10, 10, 0.05)',
    md: '0 1px 2px rgba(10, 10, 10, 0.05), 0 8px 24px -12px rgba(10, 10, 10, 0.14)',
    lg: '0 1px 3px rgba(10, 10, 10, 0.07), 0 24px 48px -20px rgba(10, 10, 10, 0.2)',
    brand: '0 1px 2px rgba(220, 38, 38, 0.16), 0 10px 28px -12px rgba(220, 38, 38, 0.45)',
};

const typography = {
    fontFamily: UI_FONT,
    // Space Grotesk carries every heading; Inter carries body and controls.
    h1: { fontFamily: DISPLAY_FONT, fontWeight: 700, letterSpacing: '-0.04em', lineHeight: 1.04 },
    h2: { fontFamily: DISPLAY_FONT, fontWeight: 700, letterSpacing: '-0.032em', lineHeight: 1.12 },
    h3: { fontFamily: DISPLAY_FONT, fontWeight: 700, letterSpacing: '-0.028em', lineHeight: 1.2 },
    h4: { fontFamily: DISPLAY_FONT, fontWeight: 700, letterSpacing: '-0.024em', lineHeight: 1.25 },
    h5: { fontFamily: DISPLAY_FONT, fontWeight: 600, letterSpacing: '-0.02em' },
    h6: { fontFamily: DISPLAY_FONT, fontWeight: 600, letterSpacing: '-0.018em' },
    subtitle1: { fontWeight: 600, letterSpacing: '-0.011em' },
    subtitle2: { fontWeight: 600, letterSpacing: '-0.006em' },
    body1: { letterSpacing: '-0.011em' },
    body2: { letterSpacing: '-0.006em' },
    button: {
        fontFamily: DISPLAY_FONT,
        fontWeight: 600,
        textTransform: 'none',
        letterSpacing: '-0.006em',
    },
    overline: {
        fontFamily: MONO_FONT,
        fontWeight: 600,
        fontSize: 10.5,
        letterSpacing: '0.14em',
        textTransform: 'uppercase',
    },
    caption: { letterSpacing: 0 },
};

const muiPalette = {
    mode: 'light',
    primary: {
        main: palette.brand,
        dark: palette.brandHover,
        light: palette.brandSoft,
        contrastText: '#ffffff',
    },
    secondary: {
        main: '#18181b',
        dark: '#0a0a0a',
        light: '#e4e4e7',
        contrastText: '#ffffff',
    },
    background: {
        default: palette.canvas,
        paper: palette.surface,
    },
    text: {
        primary: palette.ink,
        secondary: palette.inkSecondary,
        disabled: palette.inkTertiary,
    },
    divider: palette.border,
    success: { main: '#047857', light: '#d1fae5', dark: '#065f46' },
    warning: { main: '#b45309', light: '#fef3c7', dark: '#92400e' },
    error: { main: '#dc2626', light: '#fee2e2', dark: '#b91c1c' },
    info: { main: '#3f3f46', light: '#f4f4f5', dark: '#27272a' },
    action: {
        hover: 'rgba(10, 10, 10, 0.05)',
        selected: 'rgba(220, 38, 38, 0.08)',
        focus: 'rgba(220, 38, 38, 0.12)',
    },
};

/**
 * Shared Material component overrides.
 *
 * The through-line: 40px minimum target height, near-square radii, no elevation on
 * fills (a coloured ambient shadow instead), and a state layer on every
 * interactive surface so hover/press read without a hue change.
 */
const components = {
    MuiCssBaseline: {
        styleOverrides: {
            body: { backgroundColor: 'transparent' },
        },
    },

    MuiButton: {
        defaultProps: { disableElevation: true, disableRipple: false },
        styleOverrides: {
            root: {
                minHeight: 40,
                borderRadius: 4,
                paddingInline: 16,
                fontSize: 14,
                transition: 'background-color 180ms ease, border-color 180ms ease, box-shadow 180ms ease, transform 180ms ease',
                '&:active': { transform: 'translateY(0)' },
            },
            sizeSmall: { minHeight: 34, paddingInline: 12, fontSize: 13, borderRadius: 4 },
            sizeLarge: { minHeight: 48, paddingInline: 24, fontSize: 15, borderRadius: 6 },
            contained: {
                boxShadow: shadows.brand,
                '&:hover': {
                    boxShadow: '0 2px 4px rgba(220, 38, 38, 0.18), 0 14px 32px -12px rgba(220, 38, 38, 0.5)',
                    transform: 'translateY(-1px)',
                },
                '&:active': { boxShadow: shadows.sm },
                '&.Mui-disabled': { boxShadow: 'none' },
            },
            containedSecondary: {
                boxShadow: shadows.sm,
                '&:hover': { boxShadow: shadows.md, transform: 'translateY(-1px)' },
            },
            outlined: {
                borderColor: palette.borderStrong,
                backgroundColor: palette.surface,
                color: palette.ink,
                boxShadow: shadows.sm,
                '&:hover': {
                    borderColor: 'rgba(220, 38, 38, 0.5)',
                    backgroundColor: palette.brandSoft,
                    color: palette.brand,
                },
            },
            text: {
                color: palette.inkSecondary,
                '&:hover': { backgroundColor: palette.brandSoft, color: palette.brand },
            },
        },
    },

    MuiIconButton: {
        styleOverrides: {
            root: {
                borderRadius: 4,
                color: palette.inkSecondary,
                transition: 'background-color 160ms ease, color 160ms ease',
                '&:hover': { backgroundColor: palette.hover, color: palette.ink },
            },
        },
    },

    MuiToggleButton: {
        styleOverrides: {
            root: {
                textTransform: 'none',
                fontWeight: 600,
                borderColor: palette.border,
                color: palette.inkSecondary,
                '&.Mui-selected': {
                    backgroundColor: palette.brandSoft,
                    color: palette.brand,
                    '&:hover': { backgroundColor: '#fee2e2' },
                },
            },
        },
    },

    MuiPaper: {
        defaultProps: { elevation: 0 },
        styleOverrides: {
            root: { backgroundImage: 'none' },
            outlined: { borderColor: palette.border },
            rounded: { borderRadius: 6 },
        },
    },

    MuiCard: {
        defaultProps: { elevation: 0 },
        styleOverrides: {
            root: {
                border: `1px solid ${palette.border}`,
                borderRadius: 6,
                boxShadow: shadows.sm,
            },
        },
    },

    /* --- Inputs & selectors ------------------------------------------- */

    MuiOutlinedInput: {
        styleOverrides: {
            root: {
                borderRadius: 4,
                backgroundColor: palette.surface,
                transition: 'box-shadow 160ms ease, border-color 160ms ease',
                '& .MuiOutlinedInput-notchedOutline': {
                    borderColor: palette.border,
                    transition: 'border-color 160ms ease',
                },
                '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: palette.borderStrong },
                '&.Mui-focused': { boxShadow: '0 0 0 3px rgba(220, 38, 38, 0.16)' },
                '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
                    borderWidth: 1,
                    borderColor: palette.brand,
                },
                '&.Mui-error.Mui-focused': { boxShadow: '0 0 0 3px rgba(220, 38, 38, 0.16)' },
                '&.Mui-disabled': { backgroundColor: palette.muted },
            },
            input: {
                fontSize: 14,
                '&::placeholder': { color: palette.inkTertiary, opacity: 1 },
            },
            sizeSmall: { fontSize: 14 },
        },
    },

    MuiInputLabel: {
        styleOverrides: {
            root: {
                fontSize: 14,
                color: palette.inkSecondary,
                '&.Mui-focused': { color: palette.brand },
            },
        },
    },

    MuiFormHelperText: {
        styleOverrides: {
            root: { marginLeft: 0, marginTop: 6, fontSize: 12 },
        },
    },

    MuiSelect: {
        defaultProps: {
            MenuProps: {
                // Anchor the list under the field instead of over it — a
                // Material select that covers its own trigger loses context.
                anchorOrigin: { vertical: 'bottom', horizontal: 'left' },
                transformOrigin: { vertical: 'top', horizontal: 'left' },
            },
        },
        styleOverrides: {
            select: { display: 'flex', alignItems: 'center', gap: 8 },
            icon: { color: palette.inkTertiary },
        },
    },

    MuiMenu: {
        styleOverrides: {
            paper: {
                marginTop: 6,
                border: `1px solid ${palette.border}`,
                borderRadius: 6,
                boxShadow: shadows.lg,
            },
            list: { padding: 6 },
        },
    },

    MuiMenuItem: {
        styleOverrides: {
            root: {
                borderRadius: 4,
                fontSize: 14,
                minHeight: 38,
                '&:hover': { backgroundColor: palette.hover },
                '&.Mui-selected': {
                    backgroundColor: palette.brandSoft,
                    color: palette.brand,
                    fontWeight: 600,
                    '&:hover': { backgroundColor: '#fee2e2' },
                },
            },
        },
    },

    MuiCheckbox: {
        styleOverrides: {
            root: { color: palette.borderStrong, '&.Mui-checked': { color: palette.brand } },
        },
    },

    MuiRadio: {
        styleOverrides: {
            root: { color: palette.borderStrong, '&.Mui-checked': { color: palette.brand } },
        },
    },

    MuiSwitch: {
        styleOverrides: {
            root: { padding: 8 },
            track: { borderRadius: 999, backgroundColor: palette.borderStrong, opacity: 1 },
            thumb: { boxShadow: shadows.sm },
        },
    },

    /* --- Display ------------------------------------------------------- */

    MuiChip: {
        styleOverrides: {
            root: { borderRadius: 999, fontWeight: 600, fontSize: 12, letterSpacing: '-0.006em' },
            outlined: { borderColor: palette.border, backgroundColor: palette.surface },
            sizeSmall: { height: 24 },
        },
    },

    MuiTooltip: {
        defaultProps: { arrow: true },
        styleOverrides: {
            tooltip: {
                backgroundColor: palette.ink,
                color: '#ffffff',
                fontSize: 12,
                fontWeight: 500,
                borderRadius: 6,
                padding: '6px 10px',
                boxShadow: shadows.md,
            },
            arrow: { color: palette.ink },
        },
    },

    MuiTabs: {
        styleOverrides: {
            indicator: { height: 2, borderRadius: 999, backgroundColor: palette.brand },
        },
    },

    MuiTab: {
        styleOverrides: {
            root: {
                textTransform: 'none',
                fontWeight: 600,
                fontSize: 14,
                minHeight: 44,
                letterSpacing: '-0.006em',
                color: palette.inkSecondary,
                '&.Mui-selected': { color: palette.brand },
            },
        },
    },

    MuiLinearProgress: {
        styleOverrides: {
            root: { borderRadius: 999, height: 6, backgroundColor: palette.muted },
            bar: { borderRadius: 999, backgroundColor: palette.brand },
        },
    },

    MuiCircularProgress: {
        styleOverrides: { root: { color: palette.brand } },
    },

    MuiSkeleton: {
        defaultProps: { animation: 'wave' },
        styleOverrides: { root: { backgroundColor: palette.muted, borderRadius: 4 } },
    },

    MuiDivider: {
        styleOverrides: { root: { borderColor: palette.border } },
    },

    MuiPopover: {
        styleOverrides: {
            paper: {
                marginTop: 6,
                border: `1px solid ${palette.border}`,
                borderRadius: 6,
                boxShadow: shadows.lg,
            },
        },
    },

    MuiDialog: {
        styleOverrides: {
            paper: {
                borderRadius: 8,
                border: `1px solid ${palette.border}`,
                boxShadow: shadows.lg,
            },
        },
    },

    MuiBackdrop: {
        styleOverrides: {
            root: { backgroundColor: 'rgba(10, 10, 10, 0.5)', backdropFilter: 'blur(2px)' },
        },
    },

    MuiAlert: {
        styleOverrides: {
            root: { borderRadius: 4, fontSize: 14 },
            standardSuccess: { backgroundColor: '#ecfdf5', color: '#065f46' },
            standardError: { backgroundColor: '#fef2f2', color: '#991b1b' },
            standardWarning: { backgroundColor: '#fffbeb', color: '#92400e' },
            standardInfo: { backgroundColor: palette.muted, color: palette.ink },
        },
    },
};

/** Operations console — the authenticated `/app` surface. */
const theme = createTheme({
    palette: muiPalette,
    shape: { borderRadius: 4 },
    typography,
    components,
});

/**
 * Public surface theme — landing, docs and login.
 *
 * Same palette and same components as the console; the marketing pages just
 * run slightly larger default controls so buttons hold their own against
 * display type. Exported under the legacy `cyberTheme` name as well so any
 * remaining import keeps resolving.
 */
export const publicTheme = createTheme(theme, {
    components: {
        MuiButton: {
            defaultProps: { size: 'large' },
            styleOverrides: {
                root: { minHeight: 44, paddingInline: 22, fontSize: 14.5 },
            },
        },
    },
});

export const cyberTheme = publicTheme;

export default theme;
