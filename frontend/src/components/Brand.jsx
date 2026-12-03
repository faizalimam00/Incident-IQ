import React from 'react';
import clsx from 'clsx';

/**
 * IncidentIQ brand mark. `showWordmark` toggles the text lockup.
 *
 * A hard-edged ink square with a single red signal dot: the square is the
 * product, the dot is the alert. It is deliberately geometric rather than
 * illustrative — a pictogram of a shield or a bell would put a second idea on
 * screen, and the four-colour system only has room for one.
 */
export const Brand = ({ showWordmark = true, className }) => (
    <div className={clsx('flex items-center gap-2.5', className)}>
        <span
            className="relative grid h-8 w-8 shrink-0 place-items-center rounded-[3px] bg-content"
            aria-hidden="true"
        >
            <span className="font-display text-[13px] font-bold leading-none tracking-tight text-white">
                IQ
            </span>
            {/* The live signal. Offset so it reads as a status, not a badge. */}
            <span className="absolute -right-[3px] -top-[3px] h-2 w-2 rounded-full bg-brand ring-2 ring-surface" />
        </span>

        {showWordmark && (
            <span className="font-display text-[15px] font-bold leading-none tracking-[-0.03em] text-content">
                Incident<span className="text-content-tertiary">IQ</span>
            </span>
        )}
    </div>
);

export default Brand;
