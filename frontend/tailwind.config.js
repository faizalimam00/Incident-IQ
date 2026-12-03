/** @type {import('tailwindcss').Config} */
const withOpacity = (variable) => `rgb(var(--${variable}) / <alpha-value>)`;

const uiStack = [
    'Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto',
    'Helvetica', 'Arial', 'sans-serif',
];

// Space Grotesk is the display voice — a technical grotesque with real
// character. Inter is the fallback so a failed webfont load degrades to a face
// with near-identical metrics.
const displayStack = ['"Space Grotesk"', ...uiStack];

const monoStack = [
    '"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace',
];

const statusTokens = [
    'triggered', 'calling', 'acknowledged', 'resolved', 'failed', 'silenced',
    'critical', 'high', 'medium', 'low', 'brand', 'success', 'warning', 'danger',
    'accent', 'accent-2', 'accent-3', 'brand-soft',
];

export default {
    content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
    // Status/severity colors are applied dynamically (e.g. `text-${token}`), so
    // enumerate the used variants here to keep them in the build.
    safelist: statusTokens.flatMap((t) => [
        `text-${t}`,
        `bg-${t}`,
        `bg-${t}/5`,
        `bg-${t}/10`,
        `bg-${t}/15`,
        `bg-${t}/20`,
        `border-${t}/20`,
        `border-${t}/25`,
        `border-${t}/30`,
        `border-${t}/40`,
        `ring-${t}/30`,
        `shadow-${t}/20`,
        `from-${t}/20`,
        `to-${t}/10`,
    ]),
    theme: {
        extend: {
            fontFamily: {
                sans: uiStack,
                display: displayStack,
                mono: monoStack,
            },
            colors: {
                app: withOpacity('app'),
                surface: {
                    DEFAULT: withOpacity('surface'),
                    muted: withOpacity('surface-muted'),
                    hover: withOpacity('surface-hover'),
                },
                border: {
                    DEFAULT: withOpacity('border'),
                    strong: withOpacity('border-strong'),
                },
                content: {
                    DEFAULT: withOpacity('text-primary'),
                    secondary: withOpacity('text-secondary'),
                    tertiary: withOpacity('text-tertiary'),
                },
                brand: {
                    DEFAULT: withOpacity('brand'),
                    hover: withOpacity('brand-hover'),
                    soft: withOpacity('brand-soft'),
                },
                // Signal accents — red primary, ink secondary.
                accent: {
                    DEFAULT: withOpacity('accent'),
                    soft: withOpacity('accent-soft'),
                },
                'accent-2': withOpacity('accent-2'),
                'accent-3': withOpacity('accent-3'),
                focusring: withOpacity('focus'),
                // Severity
                critical: withOpacity('critical'),
                high: withOpacity('high'),
                medium: withOpacity('medium'),
                low: withOpacity('low'),
                // Incident status
                triggered: withOpacity('triggered'),
                calling: withOpacity('calling'),
                acknowledged: withOpacity('acknowledged'),
                resolved: withOpacity('resolved'),
                failed: withOpacity('failed'),
                silenced: withOpacity('silenced'),
                // Feedback
                success: withOpacity('success'),
                warning: withOpacity('warning'),
                danger: withOpacity('danger'),
            },
            borderRadius: {
                sm: 'var(--radius-sm)',
                DEFAULT: 'var(--radius)',
                md: 'var(--radius)',
                lg: 'var(--radius-lg)',
                xl: 'var(--radius-xl)',
                '2xl': 'var(--radius-2xl)',
            },
            boxShadow: {
                sm: 'var(--shadow-sm)',
                DEFAULT: 'var(--shadow)',
                lg: 'var(--shadow-lg)',
                brand: 'var(--shadow-brand)',
                glow: '0 0 0 1px rgb(var(--brand) / 0.2), 0 18px 48px -20px rgb(var(--brand) / 0.35)',
                'glow-gold': '0 0 0 1px rgb(var(--accent-3) / 0.2), 0 18px 48px -20px rgb(var(--accent-3) / 0.35)',
            },
            spacing: {
                sidebar: 'var(--sidebar-width)',
                'sidebar-collapsed': 'var(--sidebar-width-collapsed)',
                header: 'var(--header-height)',
            },
            maxWidth: {
                content: 'var(--content-max)',
                shell: '1240px',
            },
            letterSpacing: {
                tightest: '-0.045em',
                mega: '0.28em',
                rail: '0.42em',
            },
            keyframes: {
                'fade-in': {
                    from: { opacity: '0' },
                    to: { opacity: '1' },
                },
                'slide-up': {
                    from: { opacity: '0', transform: 'translateY(6px)' },
                    to: { opacity: '1', transform: 'translateY(0)' },
                },
                'scan-line': {
                    '0%': { transform: 'translateY(-100%)' },
                    '100%': { transform: 'translateY(1200%)' },
                },
                'orbit-spin': {
                    to: { transform: 'rotate(360deg)' },
                },
            },
            animation: {
                'fade-in': 'fade-in 0.15s ease-out',
                'slide-up': 'slide-up 0.18s ease-out',
                'scan-line': 'scan-line 7s linear infinite',
                'orbit-spin': 'orbit-spin 24s linear infinite',
            },
        },
    },
    plugins: [],
};
