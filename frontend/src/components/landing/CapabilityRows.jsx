import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
    Activity, ArrowUpRight, BellOff, Hash, PhoneCall, Shield, Users,
} from 'lucide-react';

/*
 * Full-bleed numbered rows. One row is open at a time; opening it grows a teal
 * marker down its left edge and reveals the detail panel. Rows are buttons, so
 * the whole thing is keyboard-operable and screen-reader legible without extra
 * ARIA scaffolding beyond `aria-expanded`/`aria-controls`.
 */

const ROWS = [
    {
        id: 'policies',
        title: 'Escalation',
        icon: Shield,
        tags: ['Ordered', 'L1 → L3'],
        summary: 'Ordered responder levels with their own ring, keypad and delay windows.',
        detail:
            'Each level names a responder and a phone number. When a level goes unanswered inside its ring window, IncidentIQ advances to the next one on its own — no dispatcher, no rota spreadsheet, no one deciding whether this is worth waking someone for.',
        stat: ['3', 'levels per policy'],
        lines: [
            ['L1', 'On-call engineer', '+1 415 ••• 0192'],
            ['L2', 'Platform lead', '+1 415 ••• 0455'],
            ['L3', 'Head of engineering', '+1 415 ••• 0777'],
        ],
    },
    {
        id: 'voice',
        title: 'Voice',
        icon: PhoneCall,
        tags: ['Twilio', 'Ring 20s'],
        summary: 'Responders are reached by phone — the channel people answer at 3am.',
        detail:
            'A chat message competes with every other notification on the device. A ringing phone does not. IncidentIQ places a real call through Twilio, reads the incident, and holds the line open for a keypad response.',
        stat: ['< 30s', 'to first ring'],
        lines: [
            ['01', 'Call placed to Level 1', 'ringing'],
            ['02', 'Ring window elapsed', 'no answer'],
            ['03', 'Escalated to Level 2', 'ringing'],
        ],
    },
    {
        id: 'keypad',
        title: 'Keypad',
        icon: Hash,
        tags: ['DTMF', 'Press 8'],
        summary: 'Acknowledge or push it on from the phone keypad. No app, no link.',
        detail:
            'Pressing 8 takes ownership and stops the escalation timer immediately. Pressing 6 pushes the incident to the next level. Both are recorded against the responder, so ownership is never ambiguous afterwards.',
        stat: ['2', 'keys to resolve ownership'],
        lines: [
            ['8', 'Acknowledge and own', 'stops escalation'],
            ['6', 'Escalate now', 'advances a level'],
        ],
    },
    {
        id: 'timeline',
        title: 'Timeline',
        icon: Activity,
        tags: ['Audit', 'Call history'],
        summary: 'Every call attempt, keypress and state change on one command view.',
        detail:
            'The timeline is written as things happen, not reconstructed afterwards. Each incident carries its full call history — who was dialled, what the carrier returned, which digit came back and when the state changed.',
        stat: ['100%', 'actions recorded'],
        lines: [
            ['04:12:09', 'incident.opened', 'severity=critical'],
            ['04:12:30', 'call.no_answer', 'level=1'],
            ['04:12:50', 'dtmf.received', 'digit=8'],
        ],
    },
    {
        id: 'silence',
        title: 'Silence',
        icon: BellOff,
        tags: ['Grouping', 'Windows'],
        summary: 'Repeated alerts group by title, so a flapping check pages once.',
        detail:
            'Alerts sharing a title collapse into one group. Silence the group for a window and every new matching alert inherits that silence until it expires — the incident is still recorded, nobody is woken for it.',
        stat: ['1', 'page per group'],
        lines: [
            ['GROUP', 'Checkout API — 5xx spike', '14 occurrences'],
            ['STATE', 'Silenced for 2h', 'known flapping check'],
        ],
    },
    {
        id: 'directory',
        title: 'Responders',
        icon: Users,
        tags: ['Directory', 'Autofill'],
        summary: 'One contact directory that every escalation level draws from.',
        detail:
            'Numbers live in one place. Attach a responder to a level and their details fill in automatically; update a number once and every policy pointing at that person follows it.',
        stat: ['1', 'source of truth'],
        lines: [
            ['SRE', 'Priya Nair', '+1 415 ••• 0192'],
            ['LEAD', 'Marco Silva', '+1 415 ••• 0455'],
        ],
    },
];

export default function CapabilityRows() {
    const [openId, setOpenId] = useState(ROWS[0].id);

    return (
        <section id="features" className="relative scroll-mt-24 py-20 sm:py-28">
            <div className="mx-auto max-w-shell px-4 sm:px-6">
                <div className="reveal flex flex-col gap-6 border-b border-border pb-8 md:flex-row md:items-end md:justify-between">
                    <div>
                        <p className="kicker">Capabilities</p>
                        <h2 className="display-mega mt-5 text-[clamp(2.4rem,6vw,4.6rem)]">
                            What the rotation<br />actually needs
                        </h2>
                    </div>
                    <p className="max-w-sm text-sm leading-relaxed text-content-secondary">
                        Six things, each aimed at one moment: getting a real person onto the incident
                        before it becomes an outage.
                    </p>
                </div>

                <div className="reveal mt-2">
                    {ROWS.map((row, index) => {
                        const open = openId === row.id;
                        const Icon = row.icon;
                        return (
                            <div key={row.id}>
                                <button
                                    type="button"
                                    className="row-item"
                                    data-open={open}
                                    aria-expanded={open}
                                    aria-controls={`row-${row.id}`}
                                    onClick={() => setOpenId(open ? '' : row.id)}
                                    data-cursor-label={open ? 'Close' : 'Open'}
                                >
                                    <span className="row-index tabular pl-4 sm:pl-6">
                                        {String(index + 1).padStart(2, '0')}
                                        <span className="mt-2 block h-px w-4 bg-current opacity-50" aria-hidden="true" />
                                    </span>

                                    <span className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-center lg:gap-8">
                                        <span className="row-title block shrink-0 lg:w-[280px]">{row.title}</span>
                                        <span className="min-w-0 flex-1 text-[13px] leading-relaxed text-content-tertiary">
                                            {row.summary}
                                        </span>
                                        <span className="hidden shrink-0 gap-2 xl:flex">
                                            {row.tags.map((tag) => (
                                                <span key={tag} className="tag-pill">
                                                    <span className="h-1 w-1 rounded-full bg-accent" aria-hidden="true" />
                                                    {tag}
                                                </span>
                                            ))}
                                        </span>
                                    </span>

                                    <span className="circle-btn mr-4 sm:mr-6" data-active={open}>
                                        <ArrowUpRight
                                            size={17}
                                            aria-hidden="true"
                                            className={`transition-transform duration-300 ${open ? 'rotate-90' : ''}`}
                                        />
                                    </span>
                                </button>

                                <div id={`row-${row.id}`} className="row-body" data-open={open}>
                                    <div>
                                        <div className="grid gap-8 px-4 pb-10 pt-2 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)] lg:pl-[102px]">
                                            <div>
                                                <p className="max-w-xl text-[15px] leading-relaxed text-content-secondary">
                                                    {row.detail}
                                                </p>
                                                <p className="mt-7 flex items-baseline gap-3">
                                                    <span className="display-mega text-3xl text-accent">{row.stat[0]}</span>
                                                    <span className="meta">{row.stat[1]}</span>
                                                </p>
                                            </div>

                                            <div className="panel">
                                                <div className="flex items-center gap-2.5 border-b border-border px-4 py-2.5">
                                                    <Icon size={13} className="text-accent" aria-hidden="true" />
                                                    <span className="meta">{row.title}</span>
                                                </div>
                                                <div className="divide-y divide-border">
                                                    {row.lines.map(([a, b, c]) => (
                                                        <div key={a + b} className="flex items-center gap-3 px-4 py-2.5">
                                                            <span className="w-14 shrink-0 font-mono text-[10px] uppercase tracking-wider text-accent">
                                                                {a}
                                                            </span>
                                                            <span className="min-w-0 flex-1 truncate text-[12.5px] text-content">{b}</span>
                                                            <span className="shrink-0 font-mono text-[10.5px] text-content-tertiary">{c}</span>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>

                <div className="reveal mt-10 flex flex-wrap items-center justify-between gap-4">
                    <p className="meta">All six ship on every plan</p>
                    <Link to="/docs" className="btn-line" data-cursor-label="Docs">
                        Read the documentation
                    </Link>
                </div>
            </div>
        </section>
    );
}
