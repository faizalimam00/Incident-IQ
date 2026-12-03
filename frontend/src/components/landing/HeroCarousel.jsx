import React, {
    Suspense, lazy, useCallback, useEffect, useLayoutEffect, useRef, useState,
} from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import {
    ChevronLeft, ChevronRight, Hash, Lock, PhoneOutgoing, Radar, ShieldCheck, Zap,
} from 'lucide-react';

const CyberHeroScene = lazy(() => import('./CyberHeroScene'));

/*
 * The hero. A fixed headline states the product promise once, and the rotating
 * chapter panel beside it walks through the three stages of an escalation.
 *
 * Splitting the two matters: the headline is the thing a first-time visitor
 * must read, so it can't be a word that changes out from under them. The
 * chapter panel is the thing that rewards a second look, so that is what moves.
 *
 * Autoplay is expressed as the fill tween across the active dash, so the bar
 * and the timer can never disagree. Hovering or focusing inside the stage
 * pauses it; arrow keys step through it.
 */

const SLIDE_MS = 7000;

const SLIDES = [
    {
        word: 'Detect',
        eyebrow: 'Signal in',
        copy: 'Monitoring, scanners and your own services POST to one authenticated endpoint. Repeated alerts collapse into a group, and the incident timeline opens on the first one.',
        metric: ['< 1s', 'to classify and open'],
        tags: ['Ingest API', 'Grouping', 'Severity'],
        node: 0,
    },
    {
        word: 'Escalate',
        eyebrow: 'Signal out',
        copy: 'The matched policy calls Level 1 over Twilio voice. If the ring window closes unanswered, it advances to Level 2, then Level 3, with no human in the loop.',
        metric: ['L1 → L3', 'policy-driven routing'],
        tags: ['Voice', 'Auto-escalate', 'Timeouts'],
        node: 1,
    },
    {
        word: 'Resolve',
        eyebrow: 'Owned',
        copy: 'One keypress takes ownership and stops the timer. Every call attempt and digit is written to the timeline, so the post-mortem is already assembled.',
        metric: ['100%', 'actions recorded'],
        tags: ['Keypad ack', 'Timeline', 'Audit'],
        node: 2,
    },
];

const NODES = [
    { icon: Radar, label: 'Detect' },
    { icon: PhoneOutgoing, label: 'Escalate' },
    { icon: Hash, label: 'Resolve' },
];

/** Concrete capabilities under the CTAs — proof, not adjectives. */
const TRUST_SIGNALS = [
    { icon: Lock, label: 'Authenticated ingest' },
    { icon: PhoneOutgoing, label: 'Twilio voice' },
    { icon: ShieldCheck, label: 'DTMF acknowledge' },
];

export default function HeroCarousel({ primaryTo, primaryLabel }) {
    const [slide, setSlide] = useState(0);
    const [paused, setPaused] = useState(false);
    const [enhanced, setEnhanced] = useState(false);

    const stageRef = useRef(null);
    const wordRef = useRef(null);
    const copyRef = useRef(null);
    const fillRef = useRef(null);
    const timerRef = useRef(null);

    const active = SLIDES[slide];

    const go = useCallback((direction) => {
        setSlide((current) => (current + direction + SLIDES.length) % SLIDES.length);
    }, []);

    // WebGL is a progressive enhancement: desktop, precise pointer, motion allowed.
    useEffect(() => {
        const query = window.matchMedia('(min-width: 768px) and (prefers-reduced-motion: no-preference)');
        const sync = () => setEnhanced(query.matches);
        sync();
        query.addEventListener('change', sync);
        return () => query.removeEventListener('change', sync);
    }, []);

    // Autoplay, expressed as the fill tween itself so the bar and the timer can
    // never disagree. Pausing pauses both.
    useLayoutEffect(() => {
        const fill = fillRef.current;
        if (!fill) return undefined;
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;

        timerRef.current?.kill();
        timerRef.current = gsap.fromTo(
            fill,
            { scaleX: 0 },
            {
                scaleX: 1,
                duration: SLIDE_MS / 1000,
                ease: 'none',
                onComplete: () => go(1),
            },
        );
        return () => timerRef.current?.kill();
    }, [slide, go]);

    useEffect(() => {
        const timer = timerRef.current;
        if (!timer) return;
        if (paused) timer.pause();
        else timer.play();
    }, [paused]);

    // Animate the word and copy on every change.
    useLayoutEffect(() => {
        const word = wordRef.current;
        const copy = copyRef.current;
        if (!word || !copy) return undefined;
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;

        const context = gsap.context(() => {
            gsap.fromTo(
                word,
                { yPercent: 105, opacity: 0 },
                { yPercent: 0, opacity: 1, duration: 0.85, ease: 'power3.out' },
            );
            gsap.fromTo(
                copy.children,
                { y: 16, opacity: 0 },
                { y: 0, opacity: 1, duration: 0.6, stagger: 0.07, ease: 'power2.out', delay: 0.12 },
            );
        });
        return () => context.revert();
    }, [slide]);

    // Arrow keys step the carousel while it is on screen.
    useEffect(() => {
        const onKey = (event) => {
            if (event.key === 'ArrowRight') go(1);
            else if (event.key === 'ArrowLeft') go(-1);
        };
        const stage = stageRef.current;
        stage?.addEventListener('keydown', onKey);
        return () => stage?.removeEventListener('keydown', onKey);
    }, [go]);

    return (
        <section
            ref={stageRef}
            className="hero-stage grain"
            aria-roledescription="carousel"
            aria-label="How IncidentIQ moves an alert to a responder"
            tabIndex={-1}
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
            onFocusCapture={() => setPaused(true)}
            onBlurCapture={() => setPaused(false)}
        >
            <div className="pointer-events-none absolute inset-0 mesh-grid" aria-hidden="true" />
            <div className="col-rules hidden md:block" aria-hidden="true" />

            {enhanced && (
                <div className="hero-webgl" aria-hidden="true">
                    <Suspense fallback={<div className="hero-webgl-fallback" />}>
                        <CyberHeroScene slide={slide} />
                    </Suspense>
                </div>
            )}

            {/* Keeps the copy on paper regardless of what the scene is doing. */}
            <div className="hero-scrim" aria-hidden="true" />

            <div className="rule-h bottom-0" aria-hidden="true" />

            <div className="relative z-10 mx-auto grid min-h-[100svh] max-w-shell items-center gap-14 px-4 pb-20 pt-36 sm:px-6 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,480px)] lg:gap-16">
                {/* ---- Promise. Fixed copy: this is what a first read must land. ---- */}
                <div>
                    <span className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-medium text-content-secondary shadow-sm">
                        <span className="status-pulse status-pulse--triggered" aria-hidden="true" />
                        Alerts that reach a human, not a channel
                    </span>

                    <h1 className="display-mega mt-6 text-[clamp(2.6rem,5.4vw,4.4rem)]">
                        On-call escalation that
                        <span className="text-brand"> picks up the phone</span>
                    </h1>

                    <p className="mt-6 max-w-xl text-base leading-relaxed text-content-secondary">
                        IncidentIQ turns every alert into a phone call. It matches the incident to an
                        escalation policy, rings responders in order until someone acknowledges, and
                        records each attempt to the timeline.
                    </p>

                    <div className="mt-9 flex flex-wrap items-center gap-3">
                        <span className="magnetic">
                            <Link to={primaryTo} className="btn-solid" data-cursor-label="Start">
                                <span>{primaryLabel}</span>
                                <Zap size={15} aria-hidden="true" />
                            </Link>
                        </span>
                        <span className="magnetic">
                            <a href="#trigger" className="btn-line" data-cursor-label="Demo">
                                Run a live escalation
                            </a>
                        </span>
                    </div>

                    <ul className="mt-10 flex flex-wrap items-center gap-x-7 gap-y-3 border-t border-border pt-6">
                        {TRUST_SIGNALS.map((signal) => (
                            <li key={signal.label} className="flex items-center gap-2 text-[13px] font-medium text-content-secondary">
                                <signal.icon size={14} className="text-brand" aria-hidden="true" /> {signal.label}
                            </li>
                        ))}
                    </ul>
                </div>

                {/* ---- Chapter panel. This is the part that rotates. ---- */}
                <div className="panel relative overflow-hidden p-6 shadow-lg sm:p-8">
                    <div className="flex items-center justify-between gap-4">
                        <p className="kicker">{active.eyebrow}</p>
                        <span className="meta tabular" aria-hidden="true">
                            {String(slide + 1).padStart(2, '0')} / {String(SLIDES.length).padStart(2, '0')}
                        </span>
                    </div>

                    <div className="line-mask mt-2">
                        <h2 ref={wordRef} className="display-mega text-[clamp(2.4rem,4.4vw,3.4rem)]">
                            {active.word}
                        </h2>
                    </div>

                    <div ref={copyRef} className="mt-7">
                        <div className="node-track mb-6">
                            {NODES.map((node, index) => (
                                <span
                                    key={node.label}
                                    className="icon-node"
                                    data-on={index <= active.node}
                                    title={node.label}
                                >
                                    <node.icon size={15} aria-hidden="true" />
                                </span>
                            ))}
                        </div>

                        <p className="text-[14.5px] leading-relaxed text-content-secondary">
                            {active.copy}
                        </p>

                        <p className="mt-6 flex items-baseline gap-3 border-t border-border pt-5">
                            <span className="display-mega text-2xl text-brand">{active.metric[0]}</span>
                            <span className="meta">{active.metric[1]}</span>
                        </p>

                        <div className="mt-5 flex flex-wrap items-center gap-2">
                            {active.tags.map((tag) => (
                                <span key={tag} className="tag-pill">
                                    <span className="h-1 w-1 rounded-full bg-brand" aria-hidden="true" />
                                    {tag}
                                </span>
                            ))}
                        </div>
                    </div>

                    {/* Chapter controls */}
                    <div className="mt-8 flex items-center justify-between gap-4 border-t border-border pt-6">
                        <div className="dash-nav" role="tablist" aria-label="Chapters">
                            {SLIDES.map((item, index) => (
                                <button
                                    key={item.word}
                                    type="button"
                                    role="tab"
                                    aria-selected={index === slide}
                                    aria-label={item.word}
                                    onClick={() => setSlide(index)}
                                    className="py-3"
                                >
                                    <span className="dash block" data-active={index === slide}>
                                        {index === slide && <span ref={fillRef} className="dash-fill" />}
                                    </span>
                                </button>
                            ))}
                        </div>

                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => go(-1)}
                                className="circle-btn circle-btn--sm"
                                aria-label="Previous chapter"
                            >
                                <ChevronLeft size={16} aria-hidden="true" />
                            </button>
                            <button
                                type="button"
                                onClick={() => go(1)}
                                className="circle-btn circle-btn--sm"
                                aria-label="Next chapter"
                            >
                                <ChevronRight size={16} aria-hidden="true" />
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            {/* Screen readers get the whole story regardless of the active slide. */}
            <div className="sr-only">
                {SLIDES.map((item) => (
                    <p key={item.word}>{item.word}: {item.copy}</p>
                ))}
            </div>
        </section>
    );
}
