import React, { useLayoutEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
    Activity, BellRing, CheckCircle2, PhoneCall, ShieldCheck,
} from 'lucide-react';

gsap.registerPlugin(ScrollTrigger);

/*
 * The pinned narrative. On desktop the stage pins and the three chapters are
 * scrubbed through with the scroll wheel while glass nodes drift in parallax
 * behind them. On touch and reduced-motion it degrades to a plain stacked
 * list — no pin, no scrub, same content.
 */

const CHAPTERS = [
    {
        number: '01',
        eyebrow: 'Detect',
        title: 'A critical signal breaks through the noise.',
        description:
            'Monitoring and security tools POST a finding to the ingest API. Duplicates group by title so a flapping check stays one thread, and the incident timeline opens immediately.',
        metric: '< 1s',
        metricLabel: 'to classify and open',
        icon: BellRing,
        accent: 'accent',
    },
    {
        number: '02',
        eyebrow: 'Escalate',
        title: 'The right responder gets a call — not another message.',
        description:
            'The matched policy dials Level 1 over Twilio voice. If the ring window closes without an answer, it advances to Level 2, then Level 3, with no human in the loop.',
        metric: 'L1 → L3',
        metricLabel: 'policy-driven routing',
        icon: PhoneCall,
        accent: 'calling',
    },
    {
        number: '03',
        eyebrow: 'Own',
        title: 'One human takes ownership with a single keypress.',
        description:
            'Pressing 8 on the keypad stops escalation, records the owner and gives the whole team an auditable path from the first alert through to resolution.',
        metric: '100%',
        metricLabel: 'actions on the timeline',
        icon: CheckCircle2,
        accent: 'resolved',
    },
];

const ChapterContent = ({ chapter, compact = false }) => {
    const Icon = chapter.icon;
    return (
        <article className={compact ? 'story-mobile-card' : 'story-panel'}>
            <div className="flex items-start justify-between gap-4">
                <span className="story-icon">
                    <Icon size={compact ? 20 : 24} strokeWidth={1.8} aria-hidden="true" />
                </span>
                <span className="story-number tabular" aria-hidden="true">{chapter.number}</span>
            </div>

            <p className="kicker mt-7">{chapter.eyebrow}</p>
            <h3 className="display-mega mt-4 max-w-3xl text-[clamp(2rem,5vw,4rem)]">
                {chapter.title}
            </h3>
            <p className="mt-5 max-w-2xl text-sm leading-relaxed text-content-secondary sm:text-base">
                {chapter.description}
            </p>

            <div className="mt-8 flex items-baseline gap-3 border-t border-border pt-5">
                <span className={`display-mega text-2xl tabular text-${chapter.accent}`}>{chapter.metric}</span>
                <span className="meta">{chapter.metricLabel}</span>
            </div>
        </article>
    );
};

const ScrollStory = () => {
    const rootRef = useRef(null);
    const stageRef = useRef(null);

    useLayoutEffect(() => {
        const root = rootRef.current;
        const stage = stageRef.current;
        if (!root || !stage) return undefined;

        const media = gsap.matchMedia();

        media.add('(min-width: 768px) and (prefers-reduced-motion: no-preference)', () => {
            const panels = gsap.utils.toArray('.story-panel', stage);
            const dots = gsap.utils.toArray('.story-progress-dot', stage);
            const nodes = gsap.utils.toArray('.story-node', stage);
            const progress = stage.querySelector('.story-progress-fill');

            gsap.set(panels.slice(1), { autoAlpha: 0, y: 64, scale: 0.98 });
            gsap.set(dots.slice(1), { opacity: 0.3, scale: 0.8 });
            gsap.set(progress, { scaleY: 0, transformOrigin: 'top center' });

            const timeline = gsap.timeline({
                defaults: { ease: 'power2.inOut' },
                scrollTrigger: {
                    trigger: root,
                    start: 'top top',
                    end: `+=${CHAPTERS.length * 110}%`,
                    pin: stage,
                    scrub: 0.8,
                    anticipatePin: 1,
                    invalidateOnRefresh: true,
                },
            });

            timeline.to(progress, { scaleY: 1, duration: CHAPTERS.length - 1, ease: 'none' }, 0);

            // Background glass shapes drift the whole way through — the parallax
            // that sells the depth behind the pinned panels.
            timeline.to(nodes, {
                yPercent: (index) => (index % 2 === 0 ? -42 : 38),
                xPercent: (index) => (index % 2 === 0 ? 26 : -22),
                rotation: (index) => (index % 2 === 0 ? 28 : -24),
                duration: CHAPTERS.length - 1,
                ease: 'none',
                stagger: 0.04,
            }, 0);

            for (let index = 1; index < panels.length; index += 1) {
                const at = index - 0.12;
                timeline
                    .to(panels[index - 1], { autoAlpha: 0, y: -56, scale: 0.98, duration: 0.34 }, at)
                    .fromTo(
                        panels[index],
                        { autoAlpha: 0, y: 64, scale: 0.98 },
                        { autoAlpha: 1, y: 0, scale: 1, duration: 0.42 },
                        at + 0.2,
                    )
                    .to(dots[index - 1], { opacity: 0.3, scale: 0.8, duration: 0.2 }, at)
                    .to(dots[index], { opacity: 1, scale: 1, duration: 0.24 }, at + 0.12);
            }

            return () => {
                timeline.scrollTrigger?.kill();
                timeline.kill();
            };
        });

        return () => media.revert();
    }, []);

    return (
        <section id="response-story" ref={rootRef} className="scroll-story scroll-mt-16">
            <h2 className="sr-only">How IncidentIQ moves an alert from detection to ownership</h2>

            <div ref={stageRef} className="story-desktop story-stage grain">
                <div className="pointer-events-none absolute inset-0 mesh-grid" aria-hidden="true" />
                <div className="col-rules" aria-hidden="true" />

                <div className="story-node story-node-a" aria-hidden="true"><Activity size={26} /></div>
                <div className="story-node story-node-b" aria-hidden="true"><ShieldCheck size={30} /></div>
                <div className="story-node story-node-c" aria-hidden="true"><PhoneCall size={24} /></div>

                <div className="relative z-10 mx-auto grid min-h-[100svh] max-w-shell grid-cols-[64px_1fr] items-center gap-10 px-6">
                    <div className="relative flex h-64 justify-center" aria-hidden="true">
                        <div className="relative h-full w-px bg-border-strong">
                            <span className="story-progress-fill absolute inset-x-0 top-0 h-full bg-accent" />
                        </div>
                        <div className="absolute inset-y-0 flex flex-col justify-between">
                            {CHAPTERS.map((chapter) => (
                                <span key={chapter.number} className="story-progress-dot h-2 w-2 rounded-full bg-accent" />
                            ))}
                        </div>
                    </div>

                    <div className="relative min-h-[520px]">
                        <div className="mb-8 flex items-center gap-3">
                            <span className="h-px w-10 bg-accent/70" aria-hidden="true" />
                            <span className="kicker">From signal to ownership</span>
                        </div>
                        {CHAPTERS.map((chapter) => (
                            <ChapterContent key={chapter.number} chapter={chapter} />
                        ))}
                    </div>
                </div>
            </div>

            <div className="story-mobile story-stage">
                <div className="mx-auto max-w-xl px-4 py-20 sm:px-6">
                    <p className="kicker">From signal to ownership</p>
                    <h2 className="display-mega mt-4 text-[clamp(2rem,9vw,3rem)]">
                        One continuous<br />response path
                    </h2>
                    <div className="mt-10 grid gap-4">
                        {CHAPTERS.map((chapter) => (
                            <ChapterContent key={chapter.number} chapter={chapter} compact />
                        ))}
                    </div>
                </div>
            </div>

            <ol className="sr-only">
                {CHAPTERS.map((chapter) => (
                    <li key={chapter.number}>{chapter.eyebrow}: {chapter.title} {chapter.description}</li>
                ))}
            </ol>
        </section>
    );
};

export default ScrollStory;
