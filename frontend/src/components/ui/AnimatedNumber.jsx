import React, { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';

const AnimatedNumber = ({ value, className = '' }) => {
    const numeric = typeof value === 'number' ? value : Number(value);
    const isNumeric = Number.isFinite(numeric);
    const reduceMotion = typeof window !== 'undefined'
        && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const [display, setDisplay] = useState(isNumeric ? 0 : value);
    const previous = useRef(0);

    useEffect(() => {
        if (!isNumeric || reduceMotion) return undefined;

        const counter = { value: previous.current };
        const tween = gsap.to(counter, {
            value: numeric,
            duration: 0.7,
            ease: 'power2.out',
            onUpdate: () => setDisplay(Math.round(counter.value)),
            onComplete: () => {
                previous.current = numeric;
                setDisplay(numeric);
            },
        });

        return () => tween.kill();
    }, [isNumeric, numeric, reduceMotion]);

    return <span className={className}>{isNumeric && !reduceMotion ? display : value}</span>;
};

export default AnimatedNumber;
