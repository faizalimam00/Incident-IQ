import React, { useState, useEffect, useMemo, useRef } from 'react';
import { NavLink, useLocation, useNavigate, Routes, Route, Link } from 'react-router-dom';
import {
    Menu, X, ArrowLeft, Activity, AlertCircle, Clock, CheckCircle2, Search, Terminal,
} from 'lucide-react';
import { Brand } from '../components/Brand';
import PublicThemeScope from '../components/PublicThemeScope';
import {
    ContentKeyConcepts, ContentCreatingIncidents, ContentLifecycle, ContentTimeline,
    ContentGrouping, ContentCreatePolicy, ContentEscalation, ContentTimeouts,
    ContentAutofill, ContentUserDirectory, ContentRoles, ContentLogic,
} from './DocsContent';
import { ApiOverview, ApiGroupPage } from './docs/ApiReference';
import { ENDPOINT_GROUPS } from '../lib/apiCatalog';
import { DocsFooter } from '../components/DocsFooter';

const Anchor = ({ id }) => (
    <a href={`#${id}`} className="ml-2 text-accent opacity-0 transition-opacity group-hover:opacity-100" aria-label="Link to this section">#</a>
);

const ContentIntroduction = () => (
    <div className="max-w-none">
        <h1 id="introduction" className="mb-5 display-mega text-[clamp(2rem,4vw,3rem)]">
            Introduction
        </h1>
        <p className="mb-8 text-lg leading-relaxed text-content-secondary">
            IncidentIQ is an incident-response and on-call escalation platform. It receives alerts,
            matches them to escalation policies, and calls your responders by phone until someone
            acknowledges — then tracks the incident through to resolution.
        </p>

        <h2 id="what-is-incidentiq" className="group mb-4 mt-12 scroll-mt-24 text-2xl font-semibold text-content">
            What is IncidentIQ?<Anchor id="what-is-incidentiq" />
        </h2>
        <p className="mb-4 text-content-secondary">
            IncidentIQ connects alerts to the people who can act on them. It ingests triggers from your
            monitoring stack through an authenticated API (or manual creation), groups repeated alerts by
            title, and drives an ordered escalation policy that reaches responders over voice.
        </p>
        <p className="mb-6 text-content-secondary">
            Instead of hoping someone sees a message, IncidentIQ places a phone call and lets the responder
            acknowledge or escalate directly from the keypad.
        </p>

        <div className="my-8 overflow-hidden rounded-xl border border-accent/25 bg-accent/[0.06] p-6">
            <h3 className="mb-3 flex items-center gap-2 text-base font-semibold text-content">
                <Activity size={17} className="text-accent" aria-hidden="true" /> Key capabilities
            </h3>
            <ul className="space-y-2.5 text-sm text-content-secondary">
                {[
                    ['Ordered escalation', 'Level 1 → 2 → 3 policies with ring, keypad and delay timing.'],
                    ['Voice escalation', 'Responders are reached by phone; no answer escalates automatically.'],
                    ['Noise reduction', 'Repeated alerts are grouped by title and can be silenced together.'],
                ].map(([t, d]) => (
                    <li key={t} className="flex items-start gap-2.5">
                        <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-resolved" aria-hidden="true" />
                        <span><strong className="text-content">{t}:</strong> {d}</span>
                    </li>
                ))}
            </ul>
        </div>

        <h2 id="core-workflow" className="group mb-4 mt-12 scroll-mt-24 text-2xl font-semibold text-content">
            The core workflow<Anchor id="core-workflow" />
        </h2>
        <p className="mb-6 text-content-secondary">
            Every incident moves through three states. Escalation runs until a responder acknowledges.
        </p>

        <div className="mb-8 space-y-3">
            {[
                { icon: AlertCircle, token: 'triggered', title: 'Triggered', body: 'An issue is detected and the escalation policy begins calling responders in order.' },
                { icon: Clock, token: 'acknowledged', title: 'Acknowledged', body: 'A responder takes ownership from the keypad. This stops the escalation timer.' },
                { icon: CheckCircle2, token: 'resolved', title: 'Resolved', body: 'The issue is fixed and the incident is closed. A new occurrence starts a fresh incident in the group.' },
            ].map((s) => (
                <div key={s.title} className="flex items-start gap-4 rounded-xl border border-border bg-surface/40 p-4">
                    <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-${s.token}/12 text-${s.token}`}>
                        <s.icon size={16} aria-hidden="true" />
                    </span>
                    <div>
                        <h4 className="mb-1 text-base font-semibold text-content">{s.title}</h4>
                        <p className="text-sm text-content-secondary">{s.body}</p>
                    </div>
                </div>
            ))}
        </div>

        <h2 id="policies-and-users" className="group mb-4 mt-12 scroll-mt-24 text-2xl font-semibold text-content">
            Policies &amp; responders<Anchor id="policies-and-users" />
        </h2>
        <p className="mb-4 text-content-secondary">
            Escalation policies connect people to problems. Rather than hard-coding a phone number, you pick a
            responder from the directory and IncidentIQ fills in their contact details for that level.
        </p>
        <div className="terminal my-6">
            <div className="terminal-bar">
                <span className="terminal-dot bg-triggered" />
                <span className="terminal-dot bg-acknowledged" />
                <span className="terminal-dot bg-resolved" />
                <span className="ml-2 font-mono text-[11px] text-content-tertiary">Example configuration</span>
            </div>
            <div className="code-block">
                <span className="tok-key">Policy:</span> Production DB critical<br />
                <span className="tok-key">Level 1:</span> On-call engineer <span className="tok-str">→ +1 415 555 0192</span><br />
                <span className="tok-key">Ring / keypad:</span> 20s / 8s &nbsp; <span className="tok-key">Delay:</span> 60s<br />
                <span className="tok-key">Level 2:</span> Engineering lead
            </div>
        </div>

        <div className="mt-10 flex flex-wrap items-center gap-3 rounded-xl border border-border p-5">
            <Terminal size={16} className="text-accent" aria-hidden="true" />
            <p className="flex-1 text-sm text-content-secondary">
                Ready to wire up your monitoring stack?
            </p>
            <Link
                to="/docs/api"
                className="rounded-full border border-accent/40 bg-accent/10 px-4 py-1.5 text-[13px] font-semibold text-accent transition-colors hover:bg-accent/20"
            >
                API reference
            </Link>
        </div>
    </div>
);

const ContentPlaceholder = ({ title }) => (
    <div className="max-w-none">
        <h1 className="mb-5 display-mega text-[clamp(2rem,4vw,3rem)]">{title}</h1>
        <p className="text-content-secondary">This page could not be found. Choose a topic from the sidebar to continue.</p>
    </div>
);

const SIDEBAR_ITEMS = [
    { section: 'Getting started', items: [
        { title: 'Introduction', path: '/docs/introduction' },
        { title: 'Key concepts', path: '/docs/key-concepts' },
    ] },
    { section: 'Incidents', items: [
        { title: 'Creating an incident', path: '/docs/creating-incidents' },
        { title: 'Incident lifecycle', path: '/docs/lifecycle' },
        { title: 'Timeline events', path: '/docs/timeline' },
        { title: 'Incident grouping', path: '/docs/grouping' },
    ] },
    { section: 'Policies', items: [
        { title: 'Create a policy', path: '/docs/create-policy' },
        { title: 'Escalation levels', path: '/docs/escalation' },
        { title: 'Timeouts', path: '/docs/timeouts' },
        { title: 'Responder autofill', path: '/docs/autofill' },
    ] },
    { section: 'Responders', items: [
        { title: 'Responder directory', path: '/docs/users-directory' },
        { title: 'Defining roles', path: '/docs/roles' },
    ] },
    { section: 'Alert grouping', items: [
        { title: 'Grouping logic', path: '/docs/logic' },
    ] },
    { section: 'API reference', items: [
        { title: 'Overview & auth', path: '/docs/api' },
        ...ENDPOINT_GROUPS.map((group) => ({ title: group.name, path: `/docs/api/${group.id}` })),
    ] },
];

const SidebarNav = ({ onNavigate, query }) => {
    const sections = useMemo(() => {
        const needle = query.trim().toLowerCase();
        if (!needle) return SIDEBAR_ITEMS;
        return SIDEBAR_ITEMS
            .map((section) => ({
                ...section,
                items: section.items.filter(
                    (item) =>
                        item.title.toLowerCase().includes(needle)
                        || section.section.toLowerCase().includes(needle),
                ),
            }))
            .filter((section) => section.items.length > 0);
    }, [query]);

    if (sections.length === 0) {
        return <p className="px-2 py-4 text-sm text-content-tertiary">No pages match “{query}”.</p>;
    }

    return (
        <nav aria-label="Documentation">
            {sections.map((section) => (
                <div key={section.section} className="pb-6">
                    <h4 className="meta mb-2.5 block px-2">
                        {section.section}
                    </h4>
                    <div className="grid gap-0.5 text-sm">
                        {section.items.map((item) => (
                            <NavLink
                                key={item.path}
                                to={item.path}
                                end={item.path === '/docs/api'}
                                onClick={onNavigate}
                                className={({ isActive }) =>
                                    `relative rounded-lg px-2.5 py-1.5 font-medium transition-all duration-200 ${
                                        isActive
                                            ? 'bg-accent/10 text-accent shadow-[inset_0_0_0_1px_rgb(var(--accent)/0.3)]'
                                            : 'text-content-secondary hover:bg-surface-hover hover:text-content'
                                    }`
                                }
                            >
                                {item.title}
                            </NavLink>
                        ))}
                    </div>
                </div>
            ))}
        </nav>
    );
};

const Docs = () => {
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [query, setQuery] = useState('');
    const [activeSection, setActiveSection] = useState('');
    const [toc, setToc] = useState([]);
    const mainRef = useRef(null);
    const location = useLocation();
    const navigate = useNavigate();

    useEffect(() => {
        if (location.pathname === '/docs' || location.pathname === '/docs/') {
            navigate('/docs/introduction', { replace: true });
        }
    }, [location.pathname, navigate]);

    // Build the "on this page" list from whatever the routed content rendered,
    // rather than maintaining a hand-written table per page.
    useEffect(() => {
        const root = mainRef.current;
        if (!root) return undefined;

        const headings = Array.from(root.querySelectorAll('h1[id], h2[id], h3[id]'));
        setToc(headings.map((h) => ({
            id: h.id,
            label: h.textContent.replace(/#$/, '').trim(),
            level: Number(h.tagName[1]),
        })));
        setActiveSection(headings[0]?.id ?? '');

        const observer = new IntersectionObserver(
            (entries) => entries.forEach((e) => e.isIntersecting && setActiveSection(e.target.id)),
            { rootMargin: '-15% 0px -70% 0px' },
        );
        headings.forEach((h) => observer.observe(h));
        return () => observer.disconnect();
    }, [location.pathname]);

    useEffect(() => {
        window.scrollTo({ top: 0, behavior: 'auto' });
    }, [location.pathname]);

    return (
        <PublicThemeScope>
            <div className="flex min-h-screen flex-col bg-app text-content">
                                <header className="sticky top-0 z-40 border-b border-border bg-app/80 backdrop-blur-xl">
                    <div className="nav-beam" aria-hidden="true" />
                    <div className="mx-auto flex h-16 max-w-[1440px] items-center gap-3 px-4 md:px-8">
                        <button
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border text-content-secondary hover:text-content md:hidden"
                            onClick={() => setSidebarOpen(true)}
                            aria-label="Open documentation menu"
                        >
                            <Menu size={18} />
                        </button>

                        <Link to="/" className="flex items-center gap-2.5" aria-label="IncidentIQ home">
                            <Brand />
                            <span className="meta hidden border-l border-border pl-2.5 sm:inline">
                                Docs
                            </span>
                        </Link>

                        <div className="relative ml-auto hidden w-64 md:block">
                            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-content-tertiary" aria-hidden="true" />
                            <input
                                type="search"
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                                placeholder="Filter pages…"
                                aria-label="Filter documentation pages"
                                className="h-9 w-full rounded-full border border-border bg-surface/60 pl-9 pr-3 text-sm text-content placeholder:text-content-tertiary focus:border-accent/50 focus:outline-none"
                            />
                        </div>

                        <Link
                            to="/app"
                            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-surface/60 px-4 text-[13px] font-medium text-content transition-colors hover:border-accent/50 hover:text-accent"
                        >
                            <ArrowLeft size={14} aria-hidden="true" /> Back to app
                        </Link>
                    </div>
                </header>

                <div className="relative z-10 mx-auto flex w-full max-w-[1440px] flex-1 items-start gap-10 px-4 md:px-8">
                    {/* Desktop sidebar */}
                    <aside className="sticky top-16 hidden h-[calc(100vh-4rem)] w-[240px] shrink-0 overflow-y-auto py-8 md:block lg:w-[264px]">
                        <SidebarNav query={query} />
                    </aside>

                    {/* Mobile drawer */}
                    {sidebarOpen && (
                        <div className="fixed inset-0 z-50 md:hidden">
                            <div className="modal-backdrop absolute inset-0 bg-content/50 backdrop-blur-[2px]" onClick={() => setSidebarOpen(false)} aria-hidden="true" />
                            <div className="nav-drawer absolute inset-y-0 left-0 w-72 max-w-[85%] overflow-y-auto border-r border-border bg-surface p-5" role="dialog" aria-modal="true" aria-label="Documentation menu">
                                <div className="mb-5 flex items-center justify-between">
                                    <Brand />
                                    <button onClick={() => setSidebarOpen(false)} aria-label="Close menu" className="text-content-secondary hover:text-content">
                                        <X size={20} />
                                    </button>
                                </div>
                                <div className="relative mb-5">
                                    <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-content-tertiary" aria-hidden="true" />
                                    <input
                                        type="search"
                                        value={query}
                                        onChange={(e) => setQuery(e.target.value)}
                                        placeholder="Filter pages…"
                                        aria-label="Filter documentation pages"
                                        className="h-9 w-full rounded-full border border-border bg-app/60 pl-9 pr-3 text-sm text-content placeholder:text-content-tertiary focus:border-accent/50 focus:outline-none"
                                    />
                                </div>
                                <SidebarNav query={query} onNavigate={() => setSidebarOpen(false)} />
                            </div>
                        </div>
                    )}

                    {/* Content */}
                    <main ref={mainRef} className="min-w-0 flex-1 py-10 lg:grid lg:grid-cols-[minmax(0,1fr)_212px] lg:gap-10">
                        <div className="min-w-0 max-w-3xl">
                            <Routes>
                                <Route path="/introduction" element={<ContentIntroduction />} />
                                <Route path="/key-concepts" element={<ContentKeyConcepts />} />
                                <Route path="/creating-incidents" element={<ContentCreatingIncidents />} />
                                <Route path="/lifecycle" element={<ContentLifecycle />} />
                                <Route path="/timeline" element={<ContentTimeline />} />
                                <Route path="/grouping" element={<ContentGrouping />} />
                                <Route path="/create-policy" element={<ContentCreatePolicy />} />
                                <Route path="/escalation" element={<ContentEscalation />} />
                                <Route path="/timeouts" element={<ContentTimeouts />} />
                                <Route path="/autofill" element={<ContentAutofill />} />
                                <Route path="/users-directory" element={<ContentUserDirectory />} />
                                <Route path="/roles" element={<ContentRoles />} />
                                <Route path="/logic" element={<ContentLogic />} />
                                <Route path="/api" element={<ApiOverview />} />
                                <Route path="/api/:groupId" element={<ApiGroupPage />} />
                                <Route path="*" element={<ContentPlaceholder title="Page not found" />} />
                            </Routes>
                            <DocsFooter sidebarItems={SIDEBAR_ITEMS} />
                        </div>

                        {/* Right TOC */}
                        <div className="hidden text-sm lg:block">
                            <div className="sticky top-24">
                                <h4 className="meta mb-3 block pl-3">
                                    On this page
                                </h4>
                                <ul className="space-y-2 border-l border-border">
                                    {toc.map((t) => (
                                        <li key={t.id}>
                                            <a
                                                href={`#${t.id}`}
                                                className={`-ml-px block border-l-2 py-0.5 transition-colors ${
                                                    activeSection === t.id
                                                        ? 'border-accent font-medium text-accent'
                                                        : 'border-transparent text-content-tertiary hover:text-content'
                                                } ${t.level >= 3 ? 'pl-6 text-[13px]' : 'pl-3'}`}
                                            >
                                                {t.label}
                                            </a>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        </div>
                    </main>
                </div>
            </div>
        </PublicThemeScope>
    );
};

export default Docs;
