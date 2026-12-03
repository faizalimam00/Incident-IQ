import { useEffect, useRef } from 'react';
import gsap from 'gsap';

const INTERACTIVE_SELECTOR = [
    'a',
    'button',
    'input',
    'select',
    'textarea',
    '[role="button"]',
    '[data-cursor]',
].join(',');

export default function CursorInteraction() {
    const dotRef = useRef(null);
    const haloRef = useRef(null);
    const labelRef = useRef(null);

    useEffect(() => {
        const finePointer = window.matchMedia('(pointer: fine)');
        const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
        if (!finePointer.matches || reducedMotion.matches) return undefined;

        const dot = dotRef.current;
        const halo = haloRef.current;
        const label = labelRef.current;
        if (!dot || !halo || !label) return undefined;

        document.documentElement.classList.add('has-custom-cursor');
        gsap.set([dot, halo], { xPercent: -50, yPercent: -50 });

        const dotX = gsap.quickTo(dot, 'x', { duration: 0.12, ease: 'power3.out' });
        const dotY = gsap.quickTo(dot, 'y', { duration: 0.12, ease: 'power3.out' });
        const haloX = gsap.quickTo(halo, 'x', { duration: 0.42, ease: 'power3.out' });
        const haloY = gsap.quickTo(halo, 'y', { duration: 0.42, ease: 'power3.out' });

        const setActive = (target) => {
            const interactive = target?.closest?.(INTERACTIVE_SELECTOR);
            const cursorLabel = interactive?.dataset?.cursorLabel || '';
            label.textContent = cursorLabel;
            gsap.to(halo, {
                scale: interactive ? (cursorLabel ? 2.6 : 1.7) : 1,
                opacity: interactive ? 0.92 : 0.62,
                duration: 0.24,
                ease: 'power2.out',
            });
            gsap.to(dot, {
                scale: interactive ? 0.42 : 1,
                opacity: interactive ? 0.35 : 1,
                duration: 0.2,
            });
            gsap.to(label, {
                opacity: cursorLabel ? 1 : 0,
                scale: cursorLabel ? 1 : 0.8,
                duration: 0.2,
            });
        };

        const handleMove = (event) => {
            dotX(event.clientX);
            dotY(event.clientY);
            haloX(event.clientX);
            haloY(event.clientY);
            if (!dot.dataset.visible) {
                dot.dataset.visible = 'true';
                gsap.to([dot, halo], { opacity: 1, duration: 0.22 });
            }
        };
        const handleOver = (event) => setActive(event.target);
        const handleOut = (event) => {
            if (!event.relatedTarget) {
                gsap.to([dot, halo], { opacity: 0, duration: 0.2 });
                return;
            }
            setActive(event.relatedTarget);
        };

        window.addEventListener('pointermove', handleMove, { passive: true });
        document.addEventListener('pointerover', handleOver, { passive: true });
        document.addEventListener('pointerout', handleOut, { passive: true });

        return () => {
            document.documentElement.classList.remove('has-custom-cursor');
            window.removeEventListener('pointermove', handleMove);
            document.removeEventListener('pointerover', handleOver);
            document.removeEventListener('pointerout', handleOut);
            gsap.killTweensOf([dot, halo, label]);
        };
    }, []);

    return (
        <div className="cursor-system" aria-hidden="true">
            <span ref={haloRef} className="cursor-halo">
                <span ref={labelRef} className="cursor-label" />
            </span>
            <span ref={dotRef} className="cursor-dot" />
        </div>
    );
}
