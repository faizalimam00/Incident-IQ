import React from 'react';
import clsx from 'clsx';
import Paper from '@mui/material/Paper';
import { motion, useReducedMotion } from 'framer-motion';
import AnimatedNumber from './AnimatedNumber';

/**
 * Compact operational metric card. A thin semantic accent bar + tinted icon
 * make the metric scannable; the value is the emphasis. No fabricated deltas.
 */
export const StatCard = ({ label, value, icon: Icon, token = 'brand', hint, loading = false }) => {
    const reduceMotion = useReducedMotion();

    const handlePointerMove = (event) => {
        if (reduceMotion || event.pointerType === 'touch') return;
        const rect = event.currentTarget.getBoundingClientRect();
        event.currentTarget.style.setProperty('--spot-x', `${event.clientX - rect.left}px`);
        event.currentTarget.style.setProperty('--spot-y', `${event.clientY - rect.top}px`);
    };

    return (
        <Paper
            component={motion.article}
            elevation={0}
            onPointerMove={handlePointerMove}
            whileHover={reduceMotion ? undefined : { y: -4, rotateX: 1.2, rotateY: -1.2 }}
            whileTap={reduceMotion ? undefined : { scale: 0.99 }}
            transition={{ type: 'spring', stiffness: 330, damping: 26 }}
            className="dashboard-card premium-card group relative overflow-hidden p-5"
        >
            <span className="card-spotlight" aria-hidden="true" />
            <div className="relative z-10 flex items-start justify-between gap-3">
                <p className="text-xs font-medium text-content-secondary">{label}</p>
                {Icon && (
                    <motion.span
                        className={clsx('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset', `text-${token} bg-${token}/10 ring-${token}/30`)}
                        aria-hidden="true"
                        whileHover={reduceMotion ? undefined : { rotate: 5, scale: 1.06 }}
                    >
                        <Icon size={18} />
                    </motion.span>
                )}
            </div>
            {loading ? (
                <div className="relative z-10 mt-2 h-9 w-16 rounded bg-surface-hover animate-pulse" />
            ) : (
                <p className="relative z-10 mt-2 text-[32px] font-semibold leading-none tabular tracking-tight text-content">
                    <AnimatedNumber value={value} />
                </p>
            )}
            {hint && !loading && <p className="relative z-10 mt-2 truncate text-xs text-content-secondary">{hint}</p>}
        </Paper>
    );
};

export default StatCard;
