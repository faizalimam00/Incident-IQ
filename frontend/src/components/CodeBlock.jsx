import React, { useCallback, useMemo, useState } from 'react';
import { Check, Copy } from 'lucide-react';

const escapeHtml = (value) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const wrap = (cls, text) => `<span class="${cls}">${text}</span>`;

/*
 * Per-language token patterns. Each is matched in a SINGLE pass with a
 * replacer, which matters: chained `.replace()` calls would re-scan the
 * `<span class="tok-…">` markup they just inserted and mangle it (a quoted
 * class name looks exactly like a string literal to the next rule).
 *
 * Deliberately not a full parser — it colours the handful of shapes we render
 * rather than pulling a syntax-highlighting dependency into the bundle.
 */
const GRAMMARS = {
    json: {
        // 1: string (2: trailing colon => it was a key), 3: number, 4: literal
        pattern: /("(?:[^"\\]|\\.)*")(\s*:)?|(-?\d+(?:\.\d+)?)|\b(true|false|null)\b/g,
        replace: (match, str, colon, num, literal) => {
            if (str) return colon ? wrap('tok-key', str) + colon : wrap('tok-str', str);
            if (num) return wrap('tok-num', num);
            return wrap('tok-num', literal);
        },
    },
    curl: {
        // 1: quoted string, 2: the curl command, 3+4: whitespace + flag,
        // 5: line continuation. The leading whitespace is captured rather than
        // matched with a lookbehind, which older Safari does not support.
        pattern: /("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')|(\bcurl\b)|(\s)(-{1,2}[A-Za-z][\w-]*)|(\\$)/gm,
        replace: (match, str, cmd, space, flag, cont) => {
            if (str) return wrap('tok-str', str);
            if (cmd) return wrap('tok-fn', cmd);
            if (flag) return space + wrap('tok-num', flag);
            return wrap('tok-dim', cont);
        },
    },
    javascript: {
        pattern: /("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')|\b(const|let|await|async|function|return|new|if|else)\b|\b(fetch|JSON|stringify|json|console|log)\b/g,
        replace: (match, str, keyword, builtin) => {
            if (str) return wrap('tok-str', str);
            if (keyword) return wrap('tok-num', keyword);
            return wrap('tok-fn', builtin);
        },
    },
    python: {
        pattern: /("(?:[^"\\]|\\.)*")|\b(import|from|print|def|return|None|True|False)\b|\b(requests|post|get|put|delete|json)\b/g,
        replace: (match, str, keyword, builtin) => {
            if (str) return wrap('tok-str', str);
            if (keyword) return wrap('tok-num', keyword);
            return wrap('tok-fn', builtin);
        },
    },
};
GRAMMARS.bash = GRAMMARS.curl;

function highlight(code, language) {
    const html = escapeHtml(code);
    const grammar = GRAMMARS[language];
    if (!grammar) return html;
    return html.replace(grammar.pattern, grammar.replace);
}

/**
 * Terminal-styled code surface with an optional title bar and copy button.
 * Used by the landing API explorer, the alert console and the docs reference.
 */
export default function CodeBlock({
    code,
    language = 'json',
    title,
    method,
    status,
    className = '',
    copyable = true,
}) {
    const [copied, setCopied] = useState(false);
    const html = useMemo(() => highlight(code, language), [code, language]);

    const copy = useCallback(async () => {
        try {
            await navigator.clipboard.writeText(code);
            setCopied(true);
            setTimeout(() => setCopied(false), 1600);
        } catch {
            // Clipboard permission denied — the code stays selectable by hand.
        }
    }, [code]);

    return (
        <div className={`terminal ${className}`}>
            {(title || method || status !== undefined || copyable) && (
                <div className="terminal-bar">
                    {method && <span className={`method method-${method.toLowerCase()}`}>{method}</span>}
                    {status !== undefined && (
                        <span className="method method-post">{status}</span>
                    )}
                    {title && (
                        <span className="truncate font-mono text-[11px] text-content-tertiary">{title}</span>
                    )}
                    {!title && !method && status === undefined && (
                        <>
                            <span className="terminal-dot bg-triggered" />
                            <span className="terminal-dot bg-acknowledged" />
                            <span className="terminal-dot bg-resolved" />
                        </>
                    )}
                    {copyable && (
                        <button
                            type="button"
                            onClick={copy}
                            className="ml-auto inline-flex items-center gap-1.5 rounded-md border border-border px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-content-tertiary transition-colors hover:border-accent/50 hover:text-accent"
                            aria-label={copied ? 'Copied' : 'Copy code'}
                        >
                            {copied ? <Check size={11} aria-hidden="true" /> : <Copy size={11} aria-hidden="true" />}
                            {copied ? 'Copied' : 'Copy'}
                        </button>
                    )}
                </div>
            )}
            <pre className="code-block">
                {/* Safe: highlight() HTML-escapes the input before adding any markup. */}
                <code dangerouslySetInnerHTML={{ __html: html }} />
            </pre>
        </div>
    );
}
