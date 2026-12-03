import { useLayoutEffect } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

const EASE = 'power3.out';

/**
 * Wraps every character of an element in `<span class="split-char">` so GSAP
 * can stagger them. Words stay intact (`display:inline-block` per word) so
 * line-breaking still works, and the original text is preserved for a11y via
 * `aria-label` on the host element.
 */
function splitChars(el) {
    if (el.dataset.split === 'done') return Array.from(el.querySelectorAll('.split-char'));

    const text = el.textContent ?? '';
    el.setAttribute('aria-label', text);
    el.textContent = '';

    text.split(/(\s+)/).forEach((token) => {
        if (/^\s+$/.test(token)) {
            el.appendChild(document.createTextNode(token));
            return;
        }
        const word = document.createElement('span');
        word.style.display = 'inline-block';
        word.style.whiteSpace = 'nowrap';
        Array.from(token).forEach((ch) => {
            const span = document.createElement('span');
            span.className = 'split-char';
            span.setAttribute('aria-hidden', 'true');
            span.textContent = ch;
            word.appendChild(span);
        });
        el.appendChild(word);
    });

    el.dataset.split = 'done';
    return Array.from(el.querySelectorAll('.split-char'));
}

/**
 * The public surface's motion layer. One hook wires every scroll behaviour the
 * landing page and docs rely on:
 *
 *  - `.reveal`            — batched fade/rise on enter
 *  - `[data-speed]`       — scrubbed parallax (speed > 0 rises, < 0 sinks)
 *  - `.split-reveal`      — per-character headline reveal
 *  - `.magnetic`          — pointer-attracted buttons
 *  - `.tilt-3d`           — pointer-driven 3D card tilt (writes --rx/--ry)
 *  - `.holo-spot`         — pointer spotlight (writes --mx/--my)
 *  - `[data-count-to]`    — tabular counters that run once on enter
 *  - `.progress-beam`     — scroll progress bar scaled across the document
 *
 * All motion is gated behind `prefers-reduced-motion` via `gsap.matchMedia`,
 * so reduced-motion visitors get instant, static content (the `.reveal` CSS
 * fallback in index.css keeps everything visible).
 */
export function useReveal() {
    useLayoutEffect(() => {
        const mm = gsap.matchMedia();

        mm.add('(prefers-reduced-motion: no-preference)', () => {
            const ctx = gsap.context(() => {
                /* -------------------------------- reveals ------------------------------- */
                ScrollTrigger.batch('.reveal', {
                    start: 'top 88%',
                    onEnter: (batch) =>
                        gsap.to(batch, {
                            opacity: 1,
                            y: 0,
                            duration: 0.85,
                            ease: EASE,
                            stagger: 0.08,
                            overwrite: true,
                        }),
                });

                /* -------------------------------- parallax ------------------------------ */
                gsap.utils.toArray('[data-speed]').forEach((el) => {
                    const speed = parseFloat(el.dataset.speed) || 0;
                    gsap.to(el, {
                        yPercent: -speed * 100,
                        ease: 'none',
                        scrollTrigger: {
                            trigger: el.dataset.parallaxTrigger
                                ? el.closest(el.dataset.parallaxTrigger) || el
                                : el,
                            start: 'top bottom',
                            end: 'bottom top',
                            scrub: true,
                            invalidateOnRefresh: true,
                        },
                    });
                });

                /* --------------------------- split headlines ---------------------------- */
                gsap.utils.toArray('.split-reveal').forEach((el) => {
                    const chars = splitChars(el);
                    gsap.from(chars, {
                        opacity: 0,
                        yPercent: 115,
                        rotateX: -70,
                        transformOrigin: '50% 100%',
                        duration: 0.9,
                        ease: EASE,
                        stagger: { each: 0.018, from: 'start' },
                        scrollTrigger: { trigger: el, start: 'top 85%', once: true },
                        // Drop the inline transform/opacity once we land, so a
                        // starved ticker can never strand the headline hidden
                        // and the settled text renders without a compositor layer.
                        onComplete: () => gsap.set(chars, { clearProps: 'transform,opacity' }),
                    });
                });

                /* ----------------------------- line reveals ----------------------------- */
                gsap.utils.toArray('.line-rise').forEach((el, index) => {
                    gsap.from(el, {
                        yPercent: 118,
                        opacity: 0,
                        duration: 1.05,
                        ease: EASE,
                        delay: index * 0.06,
                        scrollTrigger: { trigger: el, start: 'top 90%', once: true },
                        onComplete: () => gsap.set(el, { clearProps: 'transform,opacity' }),
                    });
                });

                /* ------------------------------- counters ------------------------------- */
                gsap.utils.toArray('[data-count-to]').forEach((el) => {
                    const target = parseFloat(el.dataset.countTo);
                    const decimals = parseInt(el.dataset.countDecimals || '0', 10);
                    const prefix = el.dataset.countPrefix || '';
                    const suffix = el.dataset.countSuffix || '';
                    const proxy = { value: 0 };

                    gsap.to(proxy, {
                        value: target,
                        duration: 1.9,
                        ease: 'power2.out',
                        scrollTrigger: { trigger: el, start: 'top 88%', once: true },
                        onUpdate: () => {
                            el.textContent = `${prefix}${proxy.value.toFixed(decimals)}${suffix}`;
                        },
                    });
                });

                /* ---------------------------- progress beam ----------------------------- */
                const beam = document.querySelector('.progress-beam');
                if (beam) {
                    gsap.fromTo(
                        beam,
                        { scaleX: 0 },
                        {
                            scaleX: 1,
                            ease: 'none',
                            transformOrigin: 'left center',
                            scrollTrigger: {
                                trigger: document.documentElement,
                                start: 'top top',
                                end: 'bottom bottom',
                                scrub: 0.4,
                            },
                        },
                    );
                }

                // Recalculate once lazy content (3D canvas, webfonts) has settled.
                const timer = setTimeout(() => ScrollTrigger.refresh(), 400);
                if (document.fonts?.ready) {
                    document.fonts.ready.then(() => ScrollTrigger.refresh());
                }
                return () => clearTimeout(timer);
            });

            return () => ctx.revert();
        });

        /* ----------------- pointer enhancements (fine pointers only) ---------------- */
        mm.add('(pointer: fine) and (prefers-reduced-motion: no-preference)', () => {
            const cleanups = [];

            gsap.utils.toArray('.magnetic').forEach((el) => {
                const xTo = gsap.quickTo(el, 'x', { duration: 0.5, ease: 'elastic.out(1, 0.4)' });
                const yTo = gsap.quickTo(el, 'y', { duration: 0.5, ease: 'elastic.out(1, 0.4)' });
                const move = (event) => {
                    const rect = el.getBoundingClientRect();
                    xTo((event.clientX - rect.left - rect.width / 2) * 0.32);
                    yTo((event.clientY - rect.top - rect.height / 2) * 0.42);
                };
                const reset = () => { xTo(0); yTo(0); };
                el.addEventListener('pointermove', move);
                el.addEventListener('pointerleave', reset);
                cleanups.push(() => {
                    el.removeEventListener('pointermove', move);
                    el.removeEventListener('pointerleave', reset);
                });
            });

            gsap.utils.toArray('.tilt-3d').forEach((el) => {
                const max = parseFloat(el.dataset.tilt || '7');
                const move = (event) => {
                    const rect = el.getBoundingClientRect();
                    const px = (event.clientX - rect.left) / rect.width;
                    const py = (event.clientY - rect.top) / rect.height;
                    el.style.setProperty('--ry', `${(px - 0.5) * max * 2}deg`);
                    el.style.setProperty('--rx', `${(0.5 - py) * max * 2}deg`);
                };
                const reset = () => {
                    el.style.setProperty('--ry', '0deg');
                    el.style.setProperty('--rx', '0deg');
                };
                el.addEventListener('pointermove', move);
                el.addEventListener('pointerleave', reset);
                cleanups.push(() => {
                    el.removeEventListener('pointermove', move);
                    el.removeEventListener('pointerleave', reset);
                });
            });

            gsap.utils.toArray('.holo-spot').forEach((el) => {
                const move = (event) => {
                    const rect = el.getBoundingClientRect();
                    el.style.setProperty('--mx', `${event.clientX - rect.left}px`);
                    el.style.setProperty('--my', `${event.clientY - rect.top}px`);
                };
                el.addEventListener('pointermove', move);
                cleanups.push(() => el.removeEventListener('pointermove', move));
            });

            return () => cleanups.forEach((fn) => fn());
        });

        return () => mm.revert();
    }, []);
}

export default useReveal;
