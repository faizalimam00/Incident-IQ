import React, { useLayoutEffect } from 'react';
import { ThemeProvider } from '@mui/material/styles';
import { publicTheme } from '../theme';

/**
 * Scopes the public surface (landing, docs, login) to its own theme.
 *
 * Since the light Slate + Indigo palette is now shared by the whole product,
 * this no longer flips colours — `<html data-theme="public">` only adjusts a
 * few structural variables the marketing pages need (pure-white ground, the
 * softer page backdrop). The nested MUI ThemeProvider bumps default control
 * sizing so buttons hold their own next to display type.
 */
export default function PublicThemeScope({ children }) {
    useLayoutEffect(() => {
        const root = document.documentElement;
        const previous = root.getAttribute('data-theme');
        root.setAttribute('data-theme', 'public');
        return () => {
            if (previous) root.setAttribute('data-theme', previous);
            else root.removeAttribute('data-theme');
        };
    }, []);

    return <ThemeProvider theme={publicTheme}>{children}</ThemeProvider>;
}
