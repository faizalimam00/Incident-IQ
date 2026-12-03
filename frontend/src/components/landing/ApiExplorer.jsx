import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, KeyRound, Sparkles, Zap } from 'lucide-react';
import CodeBlock from '../CodeBlock';
import {
    ALL_ENDPOINTS, AUTH, LANGUAGES, buildSnippet,
} from '../../lib/apiCatalog';

/*
 * Landing-page API explorer. Pick an endpoint on the left, get a runnable
 * snippet and the response shape on the right — the same catalog that powers
 * the full reference under /docs/api, so the two can never disagree.
 */

const FEATURED = [
    'create-incident',
    'list-incidents',
    'ack-incident',
    'silence-incident',
    'create-policy',
    'list-contacts',
];

export default function ApiExplorer() {
    const endpoints = useMemo(
        () => FEATURED.map((id) => ALL_ENDPOINTS.find((e) => e.id === id)).filter(Boolean),
        [],
    );
    const [selectedId, setSelectedId] = useState(FEATURED[0]);
    const [language, setLanguage] = useState('curl');

    const endpoint = endpoints.find((e) => e.id === selectedId) ?? endpoints[0];
    const snippet = useMemo(() => buildSnippet(endpoint, language), [endpoint, language]);
    const responseCode = useMemo(
        () => (endpoint.response === null ? '// 204 No Content' : JSON.stringify(endpoint.response, null, 2)),
        [endpoint],
    );

    return (
        <section id="api" className="relative scroll-mt-24 py-20 sm:py-28">
            <div className="relative mx-auto max-w-shell px-4 sm:px-6">
                <div className="reveal flex flex-col gap-6 border-b border-border pb-8 md:flex-row md:items-end md:justify-between">
                    <div>
                        <p className="kicker">Developer surface</p>
                        <h2 className="display-mega mt-5 text-[clamp(2.2rem,5.5vw,4.2rem)]">
                            Wire it up<br />in an afternoon
                        </h2>
                    </div>
                    <div className="max-w-sm">
                        <p className="text-sm leading-relaxed text-content-secondary">
                            One authenticated endpoint ingests alerts from anything that can send JSON.
                            Everything the console does is available to your own tooling too.
                        </p>
                        <Link to="/docs/api" className="btn-line mt-6" data-cursor-label="Docs">
                            <BookOpen size={14} aria-hidden="true" /> Full reference
                        </Link>
                    </div>
                </div>

                <div className="reveal mt-10 grid gap-px bg-border lg:grid-cols-[minmax(0,280px)_minmax(0,1fr)]">
                    {/* ------------------------- endpoint picker ------------------------- */}
                    <nav className="relative overflow-hidden bg-app p-3" aria-label="API endpoints">
                        <p className="meta px-2 pb-3 pt-1">Endpoints</p>
                        <ul className="relative z-[2] grid gap-1">
                            {endpoints.map((item) => {
                                const active = item.id === endpoint.id;
                                return (
                                    <li key={item.id} className="min-w-0">
                                        <button
                                            type="button"
                                            onClick={() => setSelectedId(item.id)}
                                            aria-current={active ? 'true' : undefined}
                                            className={`flex w-full min-w-0 items-center gap-2.5 border px-2.5 py-2 text-left transition-colors duration-200 ${
                                                active
                                                    ? 'border-accent/60 bg-accent/8'
                                                    : 'border-transparent hover:border-border-strong'
                                            }`}
                                        >
                                            <span className={`method method-${item.method.toLowerCase()} shrink-0`}>{item.method}</span>
                                            <span className={`min-w-0 flex-1 truncate font-mono text-[11px] ${active ? 'text-content' : 'text-content-secondary'}`}>
                                                {item.path}
                                            </span>
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>

                        <div className="relative z-[2] mt-4 border border-border p-3.5">
                            <p className="flex items-center gap-2 text-xs font-semibold text-content">
                                <KeyRound size={13} className="text-accent" aria-hidden="true" /> Two token types
                            </p>
                            <p className="mt-2 text-[11.5px] leading-relaxed text-content-tertiary">
                                Per-policy tokens ingest alerts. Session tokens drive the console API.
                                Tokens are shown once at creation and stored only as a hash.
                            </p>
                        </div>
                    </nav>

                    {/* --------------------------- request pane -------------------------- */}
                    <div className="grid gap-px bg-border">
                        <div className="overflow-hidden bg-app">
                            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
                                <div className="flex min-w-0 items-center gap-2.5">
                                    <span className={`method method-${endpoint.method.toLowerCase()}`}>{endpoint.method}</span>
                                    <span className="truncate font-mono text-xs text-content">{endpoint.path}</span>
                                </div>
                                <div className="flex items-center border border-border">
                                    {LANGUAGES.map((lang) => (
                                        <button
                                            key={lang.id}
                                            type="button"
                                            onClick={() => setLanguage(lang.id)}
                                            aria-pressed={language === lang.id}
                                            className={`px-3 py-1.5 font-mono text-[10px] uppercase tracking-widest transition-colors ${
                                                language === lang.id
                                                    ? 'bg-accent text-white'
                                                    : 'text-content-tertiary hover:text-content'
                                            }`}
                                        >
                                            {lang.label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="px-4 py-4">
                                <p className="text-sm font-semibold text-content">{endpoint.summary}</p>
                                <p className="mt-1.5 text-[13px] leading-relaxed text-content-secondary">
                                    {endpoint.description}
                                </p>
                                <p className="mt-3 inline-flex items-center gap-2 border border-border px-2.5 py-1 font-mono text-[10px] text-content-tertiary">
                                    <KeyRound size={10} aria-hidden="true" /> {AUTH[endpoint.auth].hint}
                                </p>
                            </div>

                            <div className="px-4 pb-4">
                                <CodeBlock code={snippet} language={language} title={`request.${language === 'curl' ? 'sh' : language === 'python' ? 'py' : 'js'}`} />
                            </div>
                        </div>

                        <div className="grid gap-px bg-border sm:grid-cols-2">
                            <CodeBlock
                                code={responseCode}
                                language="json"
                                status={endpoint.status}
                                title="response"
                            />
                            <div className="holo-spot relative overflow-hidden bg-app p-5">
                                <p className="relative z-[2] flex items-center gap-2 text-sm font-semibold text-content">
                                    <Sparkles size={14} className="text-accent" aria-hidden="true" /> What happens next
                                </p>
                                <ul className="relative z-[2] mt-4 grid gap-3">
                                    {[
                                        'The token resolves to exactly one escalation policy.',
                                        'The incident joins a group keyed on its title, so repeats stay together.',
                                        'Level 1 is called immediately — no queue, no batching window.',
                                        'Every attempt, keypress and state change lands on the timeline.',
                                    ].map((line) => (
                                        <li key={line} className="flex gap-2.5 text-[12.5px] leading-relaxed text-content-secondary">
                                            <Zap size={13} className="mt-0.5 shrink-0 text-accent" aria-hidden="true" />
                                            {line}
                                        </li>
                                    ))}
                                </ul>
                                <Link
                                    to="/docs/api"
                                    className="relative z-[2] mt-5 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-accent transition-colors hover:text-content"
                                >
                                    Browse every endpoint <ArrowRight size={13} aria-hidden="true" />
                                </Link>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
}
