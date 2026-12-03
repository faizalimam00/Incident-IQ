import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
    Activity, BellRing, CheckCircle2, ChevronRight, Loader2, Lock, PhoneOutgoing,
    RotateCcw, Send, Shield, Terminal, Zap,
} from 'lucide-react';
import CodeBlock from '../CodeBlock';

gsap.registerPlugin(ScrollTrigger);

/*
 * A faithful, fully simulated walkthrough of what happens when a monitoring
 * tool POSTs an alert to IncidentIQ. Nothing here touches the network: the
 * payload, timings and responses mirror the real `POST /api/incidents`
 * contract so the demo always runs, on any deployment, without placing a
 * single Twilio call.
 */

const SEVERITIES = [
    { id: 'critical', label: 'Critical', token: 'critical', hint: 'Pages L1 → L2 → L3' },
    { id: 'high', label: 'High', token: 'high', hint: 'Pages L1 → L2' },
    { id: 'medium', label: 'Medium', token: 'medium', hint: 'Pages L1 only' },
    { id: 'low', label: 'Low', token: 'low', hint: 'Records, no page' },
];

const SOURCES = [
    { id: 'grafana', label: 'Grafana', title: 'Checkout API — elevated 5xx rate' },
    { id: 'prometheus', label: 'Prometheus', title: 'PostgreSQL replica lag > 90s' },
    { id: 'scanner', label: 'Security scan', title: 'Critical CVE on payments-edge' },
    { id: 'webhook', label: 'Custom webhook', title: 'Nightly ETL job failed' },
];

/** Builds the escalation script for the chosen severity. */
function buildSteps(severity) {
    const base = [
        {
            id: 'ingest',
            icon: Send,
            label: 'POST /api/incidents',
            detail: 'Bearer token verified against the escalation policy',
            duration: 1.1,
            log: '→ POST /api/incidents  ·  Authorization: Bearer iq_live_••••4f21',
        },
        {
            id: 'created',
            icon: CheckCircle2,
            label: '201 Created',
            detail: 'Incident opened and added to the group timeline',
            duration: 0.9,
            log: '← 201 Created  {"id":"inc_8f31c2","status":"triggered"}',
        },
        {
            id: 'matched',
            icon: Shield,
            label: 'Policy matched',
            detail: 'Production Critical · ring 20s · keypad 8s · delay 60s',
            duration: 1,
            log: '· policy=Production Critical  levels=L1,L2,L3',
        },
    ];

    if (severity === 'low') {
        return [
            ...base,
            {
                id: 'recorded',
                icon: Activity,
                label: 'Recorded without paging',
                detail: 'Low severity is logged to the timeline for review',
                duration: 1.1,
                log: '· severity=low  → no call placed, timeline entry written',
            },
            {
                id: 'closed',
                icon: CheckCircle2,
                label: 'Awaiting review',
                detail: 'Visible in the incidents queue, nobody woken up',
                duration: 0.9,
                tone: 'resolved',
                log: '✓ incident queued for business-hours review',
            },
        ];
    }

    const steps = [
        ...base,
        {
            id: 'call-l1',
            icon: PhoneOutgoing,
            label: 'Calling Level 1',
            detail: '+1 415 ••• 0192 · on-call engineer · ringing',
            duration: 2.2,
            tone: 'calling',
            ringing: true,
            log: '· calling L1 +1 415 ••• 0192  (ring_timeout=20s)',
        },
    ];

    if (severity === 'critical' || severity === 'high') {
        steps.push(
            {
                id: 'no-answer',
                icon: Zap,
                label: 'No answer — escalating',
                detail: 'Ring window elapsed, advancing to Level 2 automatically',
                duration: 1.2,
                tone: 'triggered',
                log: '! L1 no-answer after 20s  → escalating to L2',
            },
            {
                id: 'call-l2',
                icon: PhoneOutgoing,
                label: 'Calling Level 2',
                detail: '+1 415 ••• 0455 · platform lead · ringing',
                duration: 2,
                tone: 'calling',
                ringing: true,
                log: '· calling L2 +1 415 ••• 0455  (ring_timeout=20s)',
            },
        );
    }

    steps.push(
        {
            id: 'ack',
            icon: BellRing,
            label: 'Keypad acknowledge — 8',
            detail: 'Responder takes ownership; escalation timer stops',
            duration: 1.4,
            tone: 'resolved',
            keypad: true,
            log: '← DTMF digit=8  · acknowledged_by=platform lead',
        },
        {
            id: 'owned',
            icon: CheckCircle2,
            label: 'Owned & tracked',
            detail: 'Every call attempt and keypress written to the timeline',
            duration: 1,
            tone: 'resolved',
            log: '✓ status=acknowledged  ack_method=dtmf  elapsed=41s',
        },
    );

    return steps;
}

const Waveform = () => (
    <span className="waveform" aria-hidden="true">
        {[0, 1, 2, 3, 4, 5, 6].map((i) => (
            <span key={i} style={{ animationDelay: `${i * 0.09}s` }} />
        ))}
    </span>
);

export default function AlertTriggerConsole() {
    const [severity, setSeverity] = useState('critical');
    const [source, setSource] = useState('grafana');
    const [stepIndex, setStepIndex] = useState(-1);
    const [running, setRunning] = useState(false);
    const [logs, setLogs] = useState([]);

    const rootRef = useRef(null);
    const logRef = useRef(null);
    const timelineRef = useRef(null);
    const autoPlayed = useRef(false);

    const steps = useMemo(() => buildSteps(severity), [severity]);
    const activeSource = SOURCES.find((s) => s.id === source) ?? SOURCES[0];
    const finished = stepIndex >= steps.length;

    const payload = useMemo(() => ({
        title: activeSource.title,
        description: 'Threshold breached for 3 windows.',
        severity,
        source: activeSource.id,
        metadata: { service: 'checkout-api', region: 'ap-south-1' },
    }), [activeSource, severity]);

    const response = useMemo(() => {
        if (!finished) return null;
        return {
            id: 'inc_8f31c2',
            status: severity === 'low' ? 'triggered' : 'acknowledged',
            severity,
            policy: 'Production Critical',
            acknowledged_by: severity === 'low' ? null : 'platform lead',
            ack_method: severity === 'low' ? null : 'dtmf',
            escalated_to_level: severity === 'critical' || severity === 'high' ? 2 : 1,
        };
    }, [finished, severity]);

    const stop = useCallback(() => {
        timelineRef.current?.kill();
        timelineRef.current = null;
    }, []);

    const run = useCallback(() => {
        stop();
        setLogs([]);
        setStepIndex(-1);
        setRunning(true);

        const script = buildSteps(severity);
        const timeline = gsap.timeline({
            onComplete: () => {
                setStepIndex(script.length);
                setRunning(false);
            },
        });

        script.forEach((step, index) => {
            timeline.call(() => {
                setStepIndex(index);
                setLogs((previous) => [...previous, step.log]);
            });
            timeline.to({}, { duration: step.duration });
        });

        timelineRef.current = timeline;
    }, [severity, stop]);

    const reset = useCallback(() => {
        stop();
        setRunning(false);
        setStepIndex(-1);
        setLogs([]);
    }, [stop]);

    // Play once, automatically, the first time the console scrolls into view.
    useEffect(() => {
        const element = rootRef.current;
        if (!element) return undefined;
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;

        const trigger = ScrollTrigger.create({
            trigger: element,
            start: 'top 68%',
            once: true,
            onEnter: () => {
                if (autoPlayed.current) return;
                autoPlayed.current = true;
                run();
            },
        });
        return () => trigger.kill();
    }, [run]);

    useEffect(() => stop, [stop]);

    // Keep the streaming log pinned to the newest line.
    useEffect(() => {
        if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
    }, [logs]);

    const stateOf = (index) => {
        if (stepIndex < 0) return 'idle';
        if (index < stepIndex) return 'done';
        if (index === stepIndex) return 'active';
        return 'idle';
    };

    return (
        <section
            id="trigger"
            ref={rootRef}
            className="relative scroll-mt-24 border-t border-border py-20 sm:py-28"
        >
            <div className="relative mx-auto max-w-shell px-4 sm:px-6">
                <div className="reveal flex flex-col gap-6 border-b border-border pb-8 md:flex-row md:items-end md:justify-between">
                    <div>
                        <p className="kicker">Live simulation</p>
                        <h2 className="display-mega mt-5 text-[clamp(2.2rem,5.5vw,4.2rem)]">
                            Trigger an alert
                        </h2>
                    </div>
                    <p className="max-w-sm text-sm leading-relaxed text-content-secondary">
                        Pick a source and a severity, then fire the request. This runs the exact escalation
                        path IncidentIQ executes in production — entirely in your browser, with no real
                        calls placed.
                    </p>
                </div>

                <div className="mt-10 grid gap-px bg-border lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
                    {/* ---------------------------- request side ---------------------------- */}
                    <div className="reveal holo-spot relative overflow-hidden bg-app p-5 sm:p-7">
                        <div className="relative z-[2]">
                            <div className="flex items-center justify-between gap-4">
                                <span className="chip">
                                    <Terminal size={13} className="text-accent" aria-hidden="true" /> Request builder
                                </span>
                                <span className="meta flex items-center gap-1.5">
                                    <Lock size={11} aria-hidden="true" /> Token auth
                                </span>
                            </div>

                            <fieldset className="mt-7">
                                <legend className="meta">
                                    Alert source
                                </legend>
                                <div className="mt-3 flex flex-wrap gap-2">
                                    {SOURCES.map((item) => (
                                        <button
                                            key={item.id}
                                            type="button"
                                            onClick={() => { setSource(item.id); reset(); }}
                                            aria-pressed={source === item.id}
                                            className={`border px-3.5 py-2 font-mono text-[10px] uppercase tracking-widest transition-colors duration-200 ${
                                                source === item.id
                                                    ? 'border-accent bg-accent/10 text-accent'
                                                    : 'border-border text-content-secondary hover:border-border-strong hover:text-content'
                                            }`}
                                        >
                                            {item.label}
                                        </button>
                                    ))}
                                </div>
                            </fieldset>

                            <fieldset className="mt-6">
                                <legend className="meta">
                                    Severity
                                </legend>
                                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                                    {SEVERITIES.map((item) => (
                                        <button
                                            key={item.id}
                                            type="button"
                                            onClick={() => { setSeverity(item.id); reset(); }}
                                            aria-pressed={severity === item.id}
                                            className={`border p-3 text-left transition-colors duration-200 ${
                                                severity === item.id
                                                    ? `border-${item.token}/60 bg-${item.token}/10`
                                                    : 'border-border hover:border-border-strong'
                                            }`}
                                        >
                                            <span className="flex items-center gap-2">
                                                <span className={`h-2 w-2 rounded-full bg-${item.token}`} aria-hidden="true" />
                                                <span className={`text-xs font-semibold ${severity === item.id ? `text-${item.token}` : 'text-content-secondary'}`}>
                                                    {item.label}
                                                </span>
                                            </span>
                                            <span className="mt-1.5 block text-[10.5px] leading-snug text-content-tertiary">
                                                {item.hint}
                                            </span>
                                        </button>
                                    ))}
                                </div>
                            </fieldset>

                            <CodeBlock
                                className="mt-6"
                                code={JSON.stringify(payload, null, 2)}
                                language="json"
                                method="POST"
                                title="/api/incidents"
                            />

                            <div className="mt-6 flex flex-wrap items-center gap-3">
                                <button
                                    type="button"
                                    onClick={run}
                                    disabled={running}
                                    className="btn-solid disabled:cursor-not-allowed disabled:opacity-60"
                                    data-cursor-label="Fire"
                                >
                                    {running ? (
                                        <>
                                            <Loader2 size={15} className="animate-spin" aria-hidden="true" /> Escalating…
                                        </>
                                    ) : (
                                        <>
                                            <Zap size={15} aria-hidden="true" /> Send alert
                                        </>
                                    )}
                                </button>
                                <button type="button" onClick={reset} className="btn-line">
                                    <RotateCcw size={15} aria-hidden="true" /> Reset
                                </button>
                                <span className="font-mono text-[10.5px] text-content-tertiary">
                                    Simulated · no real calls placed
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* --------------------------- escalation side -------------------------- */}
                    <div className="reveal relative overflow-hidden bg-surface/50 p-5 sm:p-7">
                        <div className="flex items-center justify-between gap-4">
                            <span className="chip">
                                <Activity size={13} className="text-accent" aria-hidden="true" /> Escalation pipeline
                            </span>
                            <span className="meta flex items-center gap-2">
                                <span className={`status-pulse ${running ? 'status-pulse--calling' : ''}`} />
                                {running ? 'running' : finished ? 'complete' : 'idle'}
                            </span>
                        </div>

                        <ol className="mt-6 grid gap-2.5" aria-live="polite">
                            {steps.map((step, index) => {
                                const state = stateOf(index);
                                const Icon = step.icon;
                                return (
                                    <li key={step.id} className="pipeline-step" data-state={state}>
                                        <span
                                            className={`flex h-9 w-9 shrink-0 items-center justify-center border ${
                                                state === 'active'
                                                    ? `border-${step.tone || 'accent'}/50 bg-${step.tone || 'accent'}/15 text-${step.tone || 'accent'}`
                                                    : state === 'done'
                                                        ? 'border-resolved/35 bg-resolved/10 text-resolved'
                                                        : 'border-border text-content-tertiary'
                                            }`}
                                        >
                                            <Icon size={16} aria-hidden="true" />
                                        </span>
                                        <span className="min-w-0 flex-1">
                                            <span className="block text-[13px] font-semibold text-content">{step.label}</span>
                                            <span className="mt-0.5 block truncate text-[11.5px] text-content-tertiary">
                                                {step.detail}
                                            </span>
                                        </span>
                                        {state === 'active' && step.ringing && <Waveform />}
                                        {state === 'active' && step.keypad && (
                                            <span className="keypad-key" data-hot="true">8</span>
                                        )}
                                        {state === 'done' && (
                                            <CheckCircle2 size={15} className="shrink-0 text-resolved" aria-hidden="true" />
                                        )}
                                        {state === 'idle' && (
                                            <ChevronRight size={15} className="shrink-0 text-content-tertiary" aria-hidden="true" />
                                        )}
                                    </li>
                                );
                            })}
                        </ol>

                        {/* `terminal` re-declares the ink tokens locally, so the
                            token-based utilities below resolve to the dark scale. */}
                        <div
                            ref={logRef}
                            className="terminal no-scrollbar mt-6 h-[124px] overflow-y-auto p-3.5 font-mono text-[11px] leading-relaxed text-content-secondary"
                        >
                            {logs.length === 0 ? (
                                <p className="text-content-tertiary">$ waiting for an alert…</p>
                            ) : (
                                logs.map((line, index) => (
                                    <p key={index} className="animate-fade-in whitespace-pre-wrap">
                                        <span className="text-content-tertiary">{String(index + 1).padStart(2, '0')} </span>
                                        {line}
                                    </p>
                                ))
                            )}
                        </div>

                        {response && (
                            <CodeBlock
                                className="mt-4 animate-slide-up"
                                code={JSON.stringify(response, null, 2)}
                                language="json"
                                status={200}
                                title="GET /api/ui/incidents/inc_8f31c2"
                                copyable={false}
                            />
                        )}
                    </div>
                </div>
            </div>
        </section>
    );
}
