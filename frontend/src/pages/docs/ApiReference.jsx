import React, { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
    AlertTriangle, ArrowRight, KeyRound, ShieldCheck, Terminal, Zap,
} from 'lucide-react';
import CodeBlock from '../../components/CodeBlock';
import {
    API_BASE, AUTH, ENDPOINT_GROUPS, LANGUAGES, buildSnippet,
} from '../../lib/apiCatalog';

/*
 * The full API reference, generated from `lib/apiCatalog` so it stays in step
 * with the landing-page explorer. `/docs/api` renders the overview;
 * `/docs/api/:groupId` renders one resource group.
 */

const Anchor = ({ id }) => (
    <a href={`#${id}`} className="ml-2 text-accent opacity-0 transition-opacity group-hover:opacity-100" aria-label="Link to this section">#</a>
);

const AuthBadge = ({ auth }) => (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-muted/70 px-2.5 py-1 font-mono text-[10px] text-content-tertiary">
        <KeyRound size={10} aria-hidden="true" /> {AUTH[auth].label}
    </span>
);

function EndpointCard({ endpoint }) {
    const [language, setLanguage] = useState('curl');
    const snippet = useMemo(() => buildSnippet(endpoint, language), [endpoint, language]);
    const responseCode = useMemo(
        () => (endpoint.response === null ? '// 204 No Content' : JSON.stringify(endpoint.response, null, 2)),
        [endpoint],
    );

    return (
        <section className="border-t border-border py-10 first:border-t-0 first:pt-0">
            <div className="flex flex-wrap items-center gap-2.5">
                <span className={`method method-${endpoint.method.toLowerCase()}`}>{endpoint.method}</span>
                <code className="font-mono text-sm text-content">{endpoint.path}</code>
                <AuthBadge auth={endpoint.auth} />
            </div>

            {/* The id lives on the heading so the docs shell can pick it up for
                the "on this page" table of contents. */}
            <h3 id={endpoint.id} className="group mt-4 scroll-mt-24 text-lg font-semibold text-content">
                {endpoint.summary}<Anchor id={endpoint.id} />
            </h3>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-content-secondary">
                {endpoint.description}
            </p>

            {endpoint.params && (
                <div className="mt-6 overflow-hidden rounded-xl border border-border">
                    <table className="w-full text-left text-sm">
                        <thead>
                            <tr className="border-b border-border bg-surface-muted/60">
                                <th scope="col" className="meta px-4 py-2.5">Field</th>
                                <th scope="col" className="meta px-4 py-2.5">Type</th>
                                <th scope="col" className="meta px-4 py-2.5">Notes</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                            {endpoint.params.map((param) => (
                                <tr key={param.name}>
                                    <td className="whitespace-nowrap px-4 py-3 align-top">
                                        <code className="font-mono text-[12.5px] text-accent">{param.name}</code>
                                        {param.required && (
                                            <span className="ml-2 font-mono text-[9.5px] uppercase tracking-wider text-triggered">required</span>
                                        )}
                                    </td>
                                    <td className="whitespace-nowrap px-4 py-3 align-top font-mono text-[12px] text-content-tertiary">{param.type}</td>
                                    <td className="px-4 py-3 align-top text-[13px] text-content-secondary">{param.note}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            <div className="mt-6 flex items-center gap-1 rounded-full border border-border p-1 w-fit">
                {LANGUAGES.map((lang) => (
                    <button
                        key={lang.id}
                        type="button"
                        onClick={() => setLanguage(lang.id)}
                        aria-pressed={language === lang.id}
                        className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                            language === lang.id ? 'bg-accent/15 text-accent' : 'text-content-tertiary hover:text-content'
                        }`}
                    >
                        {lang.label}
                    </button>
                ))}
            </div>

            <div className="mt-3 grid gap-3">
                <CodeBlock code={snippet} language={language} title="Request" />
                <CodeBlock code={responseCode} language="json" status={endpoint.status} title="Response" />
            </div>

            {endpoint.errors && (
                <div className="mt-5 rounded-xl border border-border p-4">
                    <p className="flex items-center gap-2 text-xs font-semibold text-content">
                        <AlertTriangle size={13} className="text-acknowledged" aria-hidden="true" /> Error responses
                    </p>
                    <ul className="mt-3 grid gap-2">
                        {endpoint.errors.map(([code, message]) => (
                            <li key={`${code}-${message}`} className="flex items-start gap-3 text-[13px]">
                                <code className="mt-px shrink-0 rounded border border-triggered/25 bg-triggered/10 px-1.5 py-0.5 font-mono text-[11px] text-triggered">{code}</code>
                                <span className="text-content-secondary">{message}</span>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </section>
    );
}

export function ApiOverview() {
    return (
        <div className="max-w-none">
            <h1 id="api-reference" className="mb-5 display-mega text-[clamp(2rem,4vw,3rem)]">
                API reference
            </h1>
            <p className="mb-8 text-lg leading-relaxed text-content-secondary">
                IncidentIQ exposes a small, predictable JSON API. One endpoint ingests alerts from your
                monitoring stack; the rest mirror what the console can do, so anything you can click you
                can also automate.
            </p>

            <div className="mb-10 grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-border bg-surface/50 p-5">
                    <p className="flex items-center gap-2 text-sm font-semibold text-content">
                        <Terminal size={15} className="text-accent" aria-hidden="true" /> Base URL
                    </p>
                    <code className="mt-3 block font-mono text-[13px] text-accent">{API_BASE}</code>
                    <p className="mt-3 text-[13px] leading-relaxed text-content-secondary">
                        All requests and responses are JSON. Send <code className="font-mono text-[12px] text-content">Content-Type: application/json</code> on writes.
                    </p>
                </div>
                <div className="rounded-xl border border-border bg-surface/50 p-5">
                    <p className="flex items-center gap-2 text-sm font-semibold text-content">
                        <ShieldCheck size={15} className="text-accent" aria-hidden="true" /> Authentication
                    </p>
                    <p className="mt-3 text-[13px] leading-relaxed text-content-secondary">
                        Every authenticated request carries a bearer token in the
                        {' '}<code className="font-mono text-[12px] text-content">Authorization</code> header.
                        There are two kinds — see below.
                    </p>
                </div>
            </div>

            <h2 id="tokens" className="group mb-4 mt-12 scroll-mt-24 text-2xl font-semibold text-content">
                Two kinds of token<Anchor id="tokens" />
            </h2>
            <div className="mb-8 grid gap-3">
                <div className="rounded-xl border border-accent/25 bg-accent/[0.06] p-5">
                    <p className="text-sm font-semibold text-content">Policy token — for ingesting alerts</p>
                    <p className="mt-2 text-[13px] leading-relaxed text-content-secondary">
                        Issued when you create an escalation policy, and tied to exactly that policy. Give it to
                        Grafana, Prometheus, a scanner or your own service so it can call
                        {' '}<code className="font-mono text-[12px] text-accent">POST /api/incidents</code>.
                        The raw token is shown once at creation; the server stores only a hash.
                    </p>
                </div>
                <div className="rounded-xl border border-border p-5">
                    <p className="text-sm font-semibold text-content">Session token — for the console API</p>
                    <p className="mt-2 text-[13px] leading-relaxed text-content-secondary">
                        Returned by <code className="font-mono text-[12px] text-content">POST /api/auth/login</code> and used
                        for the incident, policy, responder and dashboard endpoints.
                    </p>
                </div>
            </div>

            <CodeBlock
                className="mb-10"
                title="Quickstart — raise your first incident"
                language="curl"
                code={`curl -X POST ${API_BASE}/api/incidents \\
  -H "Authorization: Bearer iq_live_••••4f21" \\
  -H "Content-Type: application/json" \\
  -d '{
  "title": "Checkout API — elevated 5xx rate",
  "description": "Threshold breached for 3 consecutive windows.",
  "severity": "critical",
  "source": "grafana"
}'`}
            />

            <h2 id="resources" className="group mb-4 mt-12 scroll-mt-24 text-2xl font-semibold text-content">
                Resources<Anchor id="resources" />
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
                {ENDPOINT_GROUPS.map((group) => (
                    <Link
                        key={group.id}
                        to={`/docs/api/${group.id}`}
                        className="group rounded-xl border border-border bg-surface/40 p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-accent/45"
                    >
                        <p className="flex items-center justify-between text-sm font-semibold text-content">
                            {group.name}
                            <ArrowRight size={14} className="text-content-tertiary transition-colors group-hover:text-accent" aria-hidden="true" />
                        </p>
                        <p className="mt-2 text-[13px] leading-relaxed text-content-secondary">{group.blurb}</p>
                        <p className="meta mt-3">
                            {group.endpoints.length} endpoint{group.endpoints.length === 1 ? '' : 's'}
                        </p>
                    </Link>
                ))}
            </div>

            <div className="mt-10 flex items-start gap-3 rounded-xl border border-border p-5">
                <Zap size={16} className="mt-0.5 shrink-0 text-accent" aria-hidden="true" />
                <p className="text-[13px] leading-relaxed text-content-secondary">
                    Rate limiting, retries and idempotency follow the same rule: a repeated alert with an
                    identical title joins the existing incident group rather than opening a duplicate page,
                    so it is safe for your monitoring to retry on failure.
                </p>
            </div>
        </div>
    );
}

export function ApiGroupPage() {
    const { groupId } = useParams();
    const group = ENDPOINT_GROUPS.find((item) => item.id === groupId);

    if (!group) {
        return (
            <div className="max-w-none">
                <h1 className="mb-5 display-mega text-[clamp(2rem,4vw,3rem)]">Not found</h1>
                <p className="text-content-secondary">
                    No API resource matches that path.{' '}
                    <Link to="/docs/api" className="text-accent hover:underline">Back to the API reference</Link>.
                </p>
            </div>
        );
    }

    return (
        <div className="max-w-none">
            <p className="kicker">API reference</p>
            <h1 id={group.id} className="mb-4 mt-3 display-mega text-[clamp(2rem,4vw,3rem)]">
                {group.name}
            </h1>
            <p className="mb-10 text-lg leading-relaxed text-content-secondary">{group.blurb}</p>

            {group.endpoints.map((endpoint) => (
                <EndpointCard key={endpoint.id} endpoint={endpoint} />
            ))}
        </div>
    );
}

export default ApiOverview;
