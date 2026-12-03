import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Physics2DPlugin } from 'gsap/Physics2DPlugin';
import {
    Activity, ArrowRight, ArrowUpRight, Check, ChevronDown, Cloud, Database,
    Menu, Server, Shield, Webhook, X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { Brand } from '../components/Brand';
import { useReveal } from '../hooks/useReveal';
import PublicThemeScope from '../components/PublicThemeScope';
import HeroCarousel from '../components/landing/HeroCarousel';
import CapabilityRows from '../components/landing/CapabilityRows';
import ScrollStory from '../components/landing/ScrollStory';
import AlertTriggerConsole from '../components/landing/AlertTriggerConsole';
import ApiExplorer from '../components/landing/ApiExplorer';

gsap.registerPlugin(ScrollTrigger, Physics2DPlugin);

/* --------------------------------- data ---------------------------------- */

/* Numbered like an index — the Swiss editorial tell, and it makes the nav
   read as a table of contents for the page rather than a row of buttons. */
const NAV = [
    { index: '01', label: 'Product', href: '#features' },
    { index: '02', label: 'Demo', href: '#trigger' },
    { index: '03', label: 'API', href: '#api' },
    { index: '04', label: 'Pricing', href: '#pricing' },
    { index: '05', label: 'Docs', to: '/docs' },
];

const LOGOS = ['Northwind', 'Helios', 'Quanta', 'Aeon', 'Vertex', 'Lumen', 'Cobalt', 'Meridian'];

const METRICS = [
    { to: 30, prefix: '<', suffix: 's', label: 'Time to first call' },
    { to: 99.99, decimals: 2, suffix: '%', label: 'Workflow availability' },
    { to: 100, suffix: '%', label: 'Actions recorded' },
    { to: 24, suffix: '/7', label: 'Responder coverage' },
];

const INTEGRATIONS = [
    { name: 'Monitoring', detail: 'Forward alerts from your observability stack.', icon: Activity },
    { name: 'Cloud platforms', detail: 'Route infrastructure and service events.', icon: Cloud },
    { name: 'Security scanners', detail: 'Escalate high-priority findings immediately.', icon: Shield },
    { name: 'Custom webhooks', detail: 'Connect internal systems through the API.', icon: Webhook },
    { name: 'Databases', detail: 'Page on replication and availability failures.', icon: Database },
    { name: 'Infrastructure', detail: 'Cover hosts, queues, jobs and deployments.', icon: Server },
];

const TESTIMONIALS = [
    { quote: 'We stopped losing pages in a noisy Slack channel. A real phone call gets picked up — escalation just works.', role: 'VP Platform Engineering', org: 'fintech platform' },
    { quote: 'Setting up Level 1 → 2 → 3 with keypad acknowledgement took an afternoon. Our MTTA dropped noticeably.', role: 'SRE Lead', org: 'e-commerce' },
    { quote: 'Grouped silencing means a flapping check no longer wakes the whole rotation at 3am. That alone paid for itself.', role: 'Head of Security Operations', org: 'SaaS' },
];

const PRICING = [
    { name: 'Starter', price: '$0', cadence: '/mo', blurb: 'For a single team getting started with on-call.', features: ['1 escalation policy', 'Up to 5 responders', 'Voice escalation', 'Incident timeline'], cta: 'Get started', to: '/login', highlight: false },
    { name: 'Team', price: '$49', cadence: '/mo', blurb: 'For growing teams that live and die by uptime.', features: ['Unlimited policies', 'Unlimited responders', 'Grouped silencing', 'Call history & audit', 'API alert ingestion'], cta: 'Get started', to: '/login', highlight: true },
    { name: 'Enterprise', price: 'Custom', cadence: '', blurb: 'For orgs with strict security & scale needs.', features: ['Everything in Team', 'SSO & role controls', 'Priority support', 'Dedicated onboarding'], cta: 'Contact sales', to: 'mailto:hello@incidentiq.example', highlight: false },
];

const FAQ = [
    { q: 'How does escalation actually reach someone?', a: 'IncidentIQ places a phone call to the Level 1 responder over Twilio. If they do not answer or acknowledge within the ring and keypad window, it automatically escalates to Level 2, then Level 3.' },
    { q: 'How do responders acknowledge an incident?', a: 'During the call, the responder presses a key on their phone keypad (DTMF) to acknowledge and take ownership. Acknowledging stops the escalation timer immediately.' },
    { q: 'Can I send alerts from my existing tools?', a: 'Yes. POST to the authenticated incidents API from your scanners or monitoring, and IncidentIQ matches each alert to a policy and starts escalating. You can also raise incidents manually from the console.' },
    { q: 'What stops a flapping alert from paging everyone?', a: 'Repeated alerts with the same title are grouped. You can silence an entire group for a fixed window or indefinitely, and new matching alerts inherit the active silence.' },
    { q: 'Does IncidentIQ scan my systems for vulnerabilities?', a: 'No. IncidentIQ is an incident-response and escalation platform — it ingests findings from your existing tools and gets a human on the phone, rather than scanning systems itself.' },
    { q: 'Can I see the full incident history?', a: 'Every incident has a timeline with each call attempt, keypad response, acknowledgement, silence and resolution, plus a per-responder call history.' },
];

/* ------------------------------ small parts ------------------------------ */

const SectionHead = ({ eyebrow, title, aside, id }) => (
    <div id={id} className="reveal flex flex-col gap-6 border-b border-border pb-8 md:flex-row md:items-end md:justify-between">
        <div>
            <p className="kicker">{eyebrow}</p>
            <h2 className="display-mega mt-5 text-[clamp(2.2rem,5.5vw,4.2rem)]">{title}</h2>
        </div>
        {aside && <p className="max-w-sm text-sm leading-relaxed text-content-secondary">{aside}</p>}
    </div>
);

/* -------------------------------- sections ------------------------------- */

/** Fixed strip down the right edge — page identity and social, always present. */
function MetaRail() {
    return (
        <aside className="meta-rail" aria-label="Site meta">
            <span className="rail-text">Incident response</span>
            <span className="flex flex-col items-center gap-3" aria-hidden="true">
                <span className="h-10 w-px bg-border" />
                <span className="h-1 w-1 rounded-full bg-accent" />
                <span className="h-10 w-px bg-border" />
            </span>
            <span className="rail-text">est. 2026</span>
        </aside>
    );
}

/**
 * The masthead.
 *
 * Three stacked bands, each separated by a hairline: a mono status ticker, the
 * navigation itself, and the scroll-progress beam. The ticker collapses to
 * nothing once you start reading, which is what lets the bar compress on
 * scroll instead of just sliding away — the header earns its space back rather
 * than hiding.
 *
 * The nav zones are divided by vertical rules and the items are numbered, so
 * the whole thing reads as a printed index. That structure is doing the work
 * here; there is no glassmorphism and no gradient anywhere in it.
 */
function Navbar({ primaryTo, primaryLabel }) {
    const [open, setOpen] = useState(false);
    const [condensed, setCondensed] = useState(false);
    const headerRef = useRef(null);

    useLayoutEffect(() => {
        const header = headerRef.current;
        if (!header) return undefined;

        const media = gsap.matchMedia();
        media.add('(min-width: 768px) and (prefers-reduced-motion: no-preference)', () => {
            const context = gsap.context(() => {
                gsap.fromTo(
                    '.nav-entrance',
                    { opacity: 0, y: -10 },
                    {
                        opacity: 1,
                        y: 0,
                        duration: 0.55,
                        stagger: 0.04,
                        ease: 'power3.out',
                        delay: 0.1,
                        clearProps: 'opacity,transform',
                    },
                );

            }, header);
            return () => context.revert();
        });

        return () => media.revert();
    }, []);

    /*
     * Condense on scroll. A plain listener rather than a ScrollTrigger: this is
     * a single boolean threshold, and a ScrollTrigger range bounded at `max`
     * flips back off when you hit the very bottom of the document, which made
     * the ticker reappear in the footer.
     */
    useEffect(() => {
        const onScroll = () => setCondensed(window.scrollY > 80);
        onScroll();
        window.addEventListener('scroll', onScroll, { passive: true });
        return () => window.removeEventListener('scroll', onScroll);
    }, []);

    // Lock the page while the full-screen mobile menu is open.
    useEffect(() => {
        if (!open) return undefined;
        const { overflow } = document.body.style;
        document.body.style.overflow = 'hidden';
        return () => { document.body.style.overflow = overflow; };
    }, [open]);

    // A short burst of signal particles — one deliberate flourish, on one control.
    const emitSignalBurst = (event) => {
        if (
            window.matchMedia('(pointer: coarse)').matches
            || window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ) return;

        const rect = event.currentTarget.getBoundingClientRect();
        Array.from({ length: 8 }).forEach((_, index) => {
            const particle = document.createElement('span');
            particle.className = 'signal-particle';
            document.body.appendChild(particle);
            gsap.set(particle, {
                x: rect.left + rect.width / 2,
                y: rect.top + rect.height / 2,
            });
            gsap.to(particle, {
                duration: gsap.utils.random(0.5, 0.8),
                physics2D: {
                    velocity: gsap.utils.random(40, 80),
                    angle: -168 + index * 22,
                    gravity: 120,
                },
                opacity: 0,
                ease: 'power1.out',
                onComplete: () => particle.remove(),
            });
        });
    };

    return (
        <>
            <header ref={headerRef} className="fixed inset-x-0 top-0 z-50 has-rail" data-condensed={condensed}>
                {/* ---- Band 1: status ticker. Collapses on scroll. ---- */}
                <div className="nav-ticker" aria-hidden={condensed}>
                    <div className="flex h-8 items-center justify-between gap-6 px-5 sm:px-8">
                        <span className="flex items-center gap-2.5">
                            <span className="status-pulse status-pulse--triggered" />
                            <span className="meta !text-content">Escalation engine operational</span>
                        </span>
                        <span className="hidden items-center gap-7 md:flex">
                            <span className="meta">Median ack 41s</span>
                            <span className="meta">v2.4</span>
                            <span className="meta">Est. 2026</span>
                        </span>
                    </div>
                </div>

                {/* ---- Band 2: navigation ---- */}
                <div className="nav-shell">
                    <div className="flex items-stretch">
                        <Link
                            className="nav-entrance flex shrink-0 items-center px-5 sm:px-8"
                            to="/"
                            aria-label="IncidentIQ home"
                            data-cursor="link"
                        >
                            <Brand />
                        </Link>

                        <nav className="hidden flex-1 items-stretch border-l border-border md:flex" aria-label="Primary">
                            {NAV.map((l) => {
                                const inner = (
                                    <>
                                        <span className="nav-num">{l.index}</span>
                                        <span className="nav-word">{l.label}</span>
                                    </>
                                );
                                return l.to ? (
                                    <Link key={l.label} to={l.to} data-cursor="link" className="nav-entrance nav-cell">{inner}</Link>
                                ) : (
                                    <a key={l.label} href={l.href} data-cursor="link" className="nav-entrance nav-cell">{inner}</a>
                                );
                            })}
                        </nav>

                        <div className="ml-auto hidden items-stretch border-l border-border md:flex">
                            <Link to="/login" data-cursor="link" className="nav-entrance nav-cell nav-cell--plain">
                                <span className="nav-word">Sign in</span>
                            </Link>
                            <Link
                                to={primaryTo}
                                onPointerEnter={emitSignalBurst}
                                data-cursor-label="Open"
                                className="nav-entrance nav-cta"
                            >
                                <span>{primaryLabel}</span>
                                <ArrowRight size={15} aria-hidden="true" />
                            </Link>
                        </div>

                        <button
                            className="nav-burger md:hidden"
                            onClick={() => setOpen(true)}
                            aria-label="Open menu"
                            aria-expanded={open}
                        >
                            <Menu size={18} aria-hidden="true" />
                            <span className="meta !text-content">Menu</span>
                        </button>
                    </div>
                </div>

                {/* ---- Band 3: scroll progress ---- */}
                <div className="progress-beam origin-left scale-x-0" aria-hidden="true" />
            </header>

            {/* ---- Full-screen mobile menu ---- */}
            {open && (
                <div className="nav-overlay md:hidden" role="dialog" aria-modal="true" aria-label="Menu">
                    <div className="flex h-16 items-center justify-between border-b border-border px-5">
                        <Brand />
                        <button
                            className="nav-burger !border-l-0 !px-0"
                            onClick={() => setOpen(false)}
                            aria-label="Close menu"
                        >
                            <X size={18} aria-hidden="true" />
                            <span className="meta !text-content">Close</span>
                        </button>
                    </div>

                    <nav className="flex flex-col" aria-label="Mobile">
                        {NAV.map((l, i) => {
                            const inner = (
                                <>
                                    <span className="meta w-8 shrink-0 pt-2">{l.index}</span>
                                    <span className="display-mega text-[clamp(2rem,10vw,3rem)]">{l.label}</span>
                                    <ArrowUpRight size={20} className="ml-auto mt-2 shrink-0 text-content-tertiary" aria-hidden="true" />
                                </>
                            );
                            const props = {
                                onClick: () => setOpen(false),
                                className: 'nav-overlay-item',
                                style: { animationDelay: `${60 + i * 45}ms` },
                            };
                            return l.to
                                ? <Link key={l.label} to={l.to} {...props}>{inner}</Link>
                                : <a key={l.label} href={l.href} {...props}>{inner}</a>;
                        })}
                    </nav>

                    <div className="mt-auto grid gap-3 border-t border-border p-5">
                        <Link to={primaryTo} onClick={() => setOpen(false)} className="btn-solid w-full">
                            <span>{primaryLabel}</span>
                            <ArrowRight size={15} aria-hidden="true" />
                        </Link>
                        <Link to="/login" onClick={() => setOpen(false)} className="btn-line w-full">
                            Sign in
                        </Link>
                    </div>
                </div>
            )}
        </>
    );
}

function Ticker() {
    const row = [...LOGOS, ...LOGOS];
    return (
        <section className="panel-flush py-6">
            <div className="mx-auto flex max-w-shell items-center gap-8 px-4 sm:px-6">
                <span className="meta hidden shrink-0 sm:block">Trusted by</span>
                <div className="marquee-mask min-w-0 flex-1 overflow-hidden">
                    <div className="marquee-track">
                        {row.map((name, i) => (
                            <span key={i} className="mx-8 shrink-0 font-display text-base uppercase tracking-wide text-content/25">
                                {name}
                            </span>
                        ))}
                    </div>
                </div>
            </div>
        </section>
    );
}

function Metrics() {
    return (
        <section className="relative border-b border-border">
            <div className="relative mx-auto max-w-shell px-4 sm:px-6">
                <div className="col-rules hidden md:block" aria-hidden="true" />
                <div className="relative grid grid-cols-2 md:grid-cols-4">
                    {METRICS.map((metric) => (
                        <div key={metric.label} className="reveal border-b border-border px-2 py-10 md:border-b-0 md:px-6">
                            <p
                                className="display-mega text-[clamp(2rem,4vw,3.2rem)] tabular"
                                data-count-to={metric.to}
                                data-count-decimals={metric.decimals ?? 0}
                                data-count-prefix={metric.prefix ?? ''}
                                data-count-suffix={metric.suffix ?? ''}
                            >
                                {`${metric.prefix ?? ''}0${metric.suffix ?? ''}`}
                            </p>
                            <p className="meta mt-3">{metric.label}</p>
                        </div>
                    ))}
                </div>
            </div>
        </section>
    );
}

function Integrations() {
    return (
        <section id="integrations" className="scroll-mt-24 py-20 sm:py-28">
            <div className="mx-auto max-w-shell px-4 sm:px-6">
                <SectionHead
                    eyebrow="Open by design"
                    title="Connect what you already run"
                    aside="A focused API and authenticated webhooks let IncidentIQ sit between detection and response without rebuilding your monitoring stack."
                />

                <div className="reveal relative mt-0">
                    <div className="col-rules col-rules-3 hidden md:block" aria-hidden="true" />
                    <div className="relative grid md:grid-cols-3">
                        {INTEGRATIONS.map((item) => (
                            <article
                                key={item.name}
                                className="holo-spot group relative overflow-hidden border-b border-border px-0 py-8 md:px-7"
                            >
                                <div className="relative z-[1]">
                                    <item.icon size={18} className="text-accent" aria-hidden="true" />
                                    <h3 className="mt-5 font-display text-xl uppercase tracking-wide text-content">
                                        {item.name}
                                    </h3>
                                    <p className="mt-2 max-w-xs text-[13px] leading-relaxed text-content-secondary">
                                        {item.detail}
                                    </p>
                                    <ArrowUpRight
                                        size={15}
                                        aria-hidden="true"
                                        className="mt-5 text-content-tertiary transition-all duration-300 group-hover:translate-x-1 group-hover:text-accent"
                                    />
                                </div>
                            </article>
                        ))}
                    </div>
                </div>
            </div>
        </section>
    );
}

function Testimonials() {
    return (
        <section id="testimonials" className="scroll-mt-24 py-20 sm:py-28">
            <div className="mx-auto max-w-shell px-4 sm:px-6">
                <SectionHead eyebrow="Field reports" title="From the people carrying the pager" />

                <div className="reveal relative">
                    <div className="col-rules col-rules-3 hidden md:block" aria-hidden="true" />
                    <div className="relative grid md:grid-cols-3">
                        {TESTIMONIALS.map((t, index) => (
                            <figure key={t.role} className="flex flex-col border-b border-border px-0 py-9 md:px-7">
                                <span className="meta text-accent">{String(index + 1).padStart(2, '0')}</span>
                                <blockquote className="mt-5 flex-1 text-[15px] leading-relaxed text-content">
                                    “{t.quote}”
                                </blockquote>
                                <figcaption className="meta mt-6">{t.role} · {t.org}</figcaption>
                            </figure>
                        ))}
                    </div>
                </div>
            </div>
        </section>
    );
}

function Pricing() {
    return (
        <section id="pricing" className="scroll-mt-24 py-20 sm:py-28">
            <div className="mx-auto max-w-shell px-4 sm:px-6">
                <SectionHead
                    eyebrow="Pricing"
                    title="Plans that scale with the rotation"
                    aside="Start free. Upgrade when the team depends on it. Illustrative pricing — every plan starts by signing in."
                />

                <div className="reveal relative">
                    <div className="col-rules col-rules-3 hidden md:block" aria-hidden="true" />
                    <div className="relative grid md:grid-cols-3">
                        {PRICING.map((p) => (
                            <div
                                key={p.name}
                                className={`relative flex flex-col border-b border-border px-0 py-9 md:px-7 ${
                                    p.highlight ? 'bg-brand-soft/60' : ''
                                }`}
                            >
                                {/* A solid red cap, not a tinted card — the recommended
                                    plan should be marked by the grid, not by a glow. */}
                                {p.highlight && (
                                    <span className="absolute inset-x-0 top-0 h-[3px] bg-brand" aria-hidden="true" />
                                )}

                                <div className="flex items-center justify-between gap-3">
                                    <span className="meta">{p.name}</span>
                                    {p.highlight && (
                                        <span className="inline-flex items-center rounded-full bg-brand px-2.5 py-1 font-mono text-[9.5px] font-semibold uppercase tracking-[0.12em] text-white">
                                            Most popular
                                        </span>
                                    )}
                                </div>

                                <p className="mt-6 flex items-baseline gap-2">
                                    <span className="display-mega text-5xl">{p.price}</span>
                                    {p.cadence && <span className="meta">{p.cadence}</span>}
                                </p>
                                <p className="mt-3 text-[13px] text-content-secondary">{p.blurb}</p>

                                <ul className="mt-7 flex-1 space-y-3 border-t border-border pt-6">
                                    {p.features.map((f) => (
                                        <li key={f} className="flex items-start gap-2.5 text-[13px] text-content-secondary">
                                            {/* Green means "you get this". Red is reserved
                                                for live incidents and must not leak into
                                                ordinary affirmative UI. */}
                                            <Check size={14} className="mt-0.5 shrink-0 text-resolved" aria-hidden="true" /> {f}
                                        </li>
                                    ))}
                                </ul>

                                {p.to.startsWith('mailto:') ? (
                                    <a href={p.to} className="btn-line mt-8">{p.cta}</a>
                                ) : (
                                    <Link to={p.to} className={`${p.highlight ? 'btn-solid' : 'btn-line'} mt-8`}>
                                        <span>{p.cta}</span>
                                    </Link>
                                )}
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </section>
    );
}

function Faq() {
    const [open, setOpen] = useState(0);
    return (
        <section id="faq" className="scroll-mt-24 py-20 sm:py-28">
            <div className="mx-auto max-w-shell px-4 sm:px-6">
                <SectionHead eyebrow="FAQ" title="Questions, answered" />

                <div className="reveal">
                    {FAQ.map((item, i) => {
                        const isOpen = open === i;
                        return (
                            <div key={item.q} className="border-b border-border">
                                <button
                                    className="flex w-full items-center justify-between gap-6 py-6 text-left"
                                    onClick={() => setOpen(isOpen ? -1 : i)}
                                    aria-expanded={isOpen}
                                    aria-controls={`faq-${i}`}
                                >
                                    <span className="flex items-baseline gap-5">
                                        <span className="meta text-accent">{String(i + 1).padStart(2, '0')}</span>
                                        <span className="text-[15px] font-medium text-content">{item.q}</span>
                                    </span>
                                    <ChevronDown
                                        size={17}
                                        className={`shrink-0 text-content-tertiary transition-transform duration-300 ${isOpen ? 'rotate-180 text-accent' : ''}`}
                                        aria-hidden="true"
                                    />
                                </button>
                                <div
                                    id={`faq-${i}`}
                                    className="grid transition-all duration-500"
                                    style={{ gridTemplateRows: isOpen ? '1fr' : '0fr' }}
                                >
                                    <div className="overflow-hidden">
                                        <p className="max-w-2xl pb-7 pl-[3.1rem] text-[14px] leading-relaxed text-content-secondary">
                                            {item.a}
                                        </p>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
        </section>
    );
}

function FinalCta({ primaryTo, primaryLabel }) {
    return (
        <section className="relative overflow-hidden border-t border-border py-24 sm:py-32">
            <div className="pointer-events-none absolute inset-0 mesh-grid" aria-hidden="true" />
            <div className="col-rules hidden md:block" aria-hidden="true" />

            <div className="relative mx-auto max-w-shell px-4 text-center sm:px-6">
                <p className="reveal kicker">Get started</p>
                <h2 className="reveal display-mega mx-auto mt-6 max-w-4xl text-[clamp(2.6rem,8vw,6rem)]">
                    Reach someone<br />when it counts
                </h2>
                <p className="reveal mx-auto mt-7 max-w-lg text-[15px] leading-relaxed text-content-secondary">
                    Configure escalation policies, add responders, and start routing incidents to real phones.
                </p>
                <div className="reveal mt-10 flex flex-wrap justify-center gap-3">
                    <span className="magnetic">
                        <Link to={primaryTo} className="btn-solid" data-cursor-label="Start">
                            <span>{primaryLabel}</span>
                            <ArrowRight size={14} aria-hidden="true" />
                        </Link>
                    </span>
                    <span className="magnetic">
                        <Link to="/docs/api" className="btn-line">API reference</Link>
                    </span>
                </div>
            </div>
        </section>
    );
}

function Footer({ primaryTo, primaryLabel }) {
    const cols = [
        { title: 'Product', links: [{ label: 'Capabilities', href: '#features' }, { label: 'Live demo', href: '#trigger' }, { label: 'Pricing', href: '#pricing' }] },
        { title: 'Developers', links: [{ label: 'API reference', to: '/docs/api' }, { label: 'Documentation', to: '/docs' }, { label: 'FAQ', href: '#faq' }] },
        { title: 'Access', links: [{ label: 'Sign in', to: '/login' }, { label: primaryLabel, to: primaryTo }] },
    ];

    return (
        <footer className="border-t border-border">
            <div className="mx-auto max-w-shell px-4 py-16 sm:px-6">
                <div className="grid gap-12 md:grid-cols-[1.6fr_repeat(3,1fr)]">
                    <div>
                        <Brand />
                        <p className="mt-6 max-w-xs text-[13px] leading-relaxed text-content-secondary">
                            Incident response and on-call escalation that reaches a human by phone.
                        </p>
                        <p className="meta mt-6 flex items-center gap-2">
                            <span className="status-pulse" /> All systems operational
                        </p>
                    </div>
                    {cols.map((c) => (
                        <div key={c.title}>
                            <h3 className="meta">{c.title}</h3>
                            <ul className="mt-6 space-y-3.5">
                                {c.links.map((l) => (
                                    <li key={l.label}>
                                        {l.to ? (
                                            <Link to={l.to} className="text-[13px] text-content-secondary transition-colors hover:text-accent">{l.label}</Link>
                                        ) : (
                                            <a href={l.href} className="text-[13px] text-content-secondary transition-colors hover:text-accent">{l.label}</a>
                                        )}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    ))}
                </div>

                <div className="mt-16 flex flex-col items-start justify-between gap-3 border-t border-border pt-7 sm:flex-row sm:items-center">
                    <p className="meta">© {new Date().getFullYear()} IncidentIQ</p>
                    <p className="meta">Built for on-call teams</p>
                </div>
            </div>
        </footer>
    );
}

/* --------------------------------- page ---------------------------------- */

const Home = () => {
    const { isAuthenticated } = useAuth();
    const authed = isAuthenticated();
    const primaryTo = authed ? '/app' : '/login';
    const primaryLabel = authed ? 'Console' : 'Get started';

    useReveal();

    useEffect(() => {
        document.title = 'IncidentIQ — Incident response & on-call escalation';
        const meta = document.querySelector('meta[name="description"]') || (() => {
            const m = document.createElement('meta');
            m.name = 'description';
            document.head.appendChild(m);
            return m;
        })();
        meta.setAttribute(
            'content',
            'IncidentIQ turns alerts into phone calls — matching incidents to escalation policies, calling responders in order, and tracking every call to resolution.',
        );
    }, []);

    return (
        <PublicThemeScope>
            <div className="relative min-h-screen overflow-x-clip bg-app text-content">
                <MetaRail />
                <Navbar primaryTo={primaryTo} primaryLabel={primaryLabel} />

                <main className="relative z-10 has-rail">
                    <HeroCarousel primaryTo={primaryTo} primaryLabel={primaryLabel} />
                    <Ticker />
                    <Metrics />
                    <AlertTriggerConsole />
                    <CapabilityRows />
                    <ScrollStory />
                    <ApiExplorer />
                    <Integrations />
                    <Testimonials />
                    <Pricing />
                    <Faq />
                    <FinalCta primaryTo={primaryTo} primaryLabel={primaryLabel} />
                </main>

                <div className="has-rail">
                    <Footer primaryTo={primaryTo} primaryLabel={primaryLabel} />
                </div>
            </div>
        </PublicThemeScope>
    );
};

export default Home;
