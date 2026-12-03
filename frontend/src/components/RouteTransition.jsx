import React, { useLayoutEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import gsap from 'gsap';

/**
 * A short GSAP route entrance that preserves routing semantics and never
 * blocks interaction. Reduced-motion users receive an instant transition.
 *
 * This deliberately animates opacity ONLY. This element wraps the entire app,
 * and any transform on it — even a 1px translate mid-tween — makes it a
 * containing block, which silently breaks `position: fixed` for every
 * descendant (the masthead, the meta rail) and throws off ScrollTrigger's
 * pinned sections. A tween that is killed on route change or by StrictMode's
 * double-invoke leaves exactly that residue behind, so the safe design is to
 * never put a transform here in the first place.
 */
const RouteTransition = ({ children }) => {
    const location = useLocation();
    const rootRef = useRef(null);

    useLayoutEffect(() => {
        const root = rootRef.current;
        if (!root) return undefined;

        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            gsap.set(root, { clearProps: 'all' });
            return undefined;
        }

        const animation = gsap.fromTo(
            root,
            { opacity: 0.85 },
            { opacity: 1, duration: 0.3, ease: 'power2.out', clearProps: 'opacity' },
        );

        return () => {
            animation.kill();
            // An interrupted tween must not strand the app at partial opacity.
            gsap.set(root, { clearProps: 'opacity' });
        };
    }, [location.pathname]);

    return <div ref={rootRef}>{children}</div>;
};

export default RouteTransition;
