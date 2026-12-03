import React, { useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import {
    Mail, Lock, User, Eye, EyeOff, AlertCircle, ArrowRight, Loader2,
    ShieldCheck, CheckCircle2,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { Brand } from '../components/Brand';
import PublicThemeScope from '../components/PublicThemeScope';

const API_BASE = (import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000').replace(/\/$/, '');
const emailValid = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

/* --------------------------- small building blocks ------------------------ */

function AuthField({ id, label, icon: Icon, error, trailing, className = '', ...props }) {
    return (
        <div className={className}>
            <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-content">{label}</label>
            <div className="relative">
                {Icon && <Icon size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-content-tertiary" aria-hidden="true" />}
                <input
                    id={id}
                    className={`h-11 w-full rounded border bg-surface pl-10 ${trailing ? 'pr-11' : 'pr-3'} text-sm text-content placeholder:text-content-tertiary transition-colors focus:outline-none focus:border-accent focus:ring-2 focus:ring-focusring/40 ${error ? 'border-danger' : 'border-border'}`}
                    aria-invalid={!!error || undefined}
                    {...props}
                />
                {trailing}
            </div>
            {error && (
                <p role="alert" className="mt-1 flex items-center gap-1 text-xs text-danger">
                    <AlertCircle size={12} aria-hidden="true" /> {error}
                </p>
            )}
        </div>
    );
}

function PasswordToggle({ show, onToggle }) {
    return (
        <button
            type="button"
            onClick={onToggle}
            aria-label={show ? 'Hide password' : 'Show password'}
            aria-pressed={show}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1.5 text-content-tertiary hover:text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focusring"
        >
            {show ? <EyeOff size={17} /> : <Eye size={17} />}
        </button>
    );
}

function passwordScore(pw) {
    let s = 0;
    if (pw.length >= 8) s++;
    if (pw.length >= 12) s++;
    if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) s++;
    if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) s++;
    return Math.min(s, 4);
}
const STRENGTH = [
    { label: '', token: 'silenced' },
    { label: 'Weak', token: 'critical' },
    { label: 'Fair', token: 'high' },
    { label: 'Good', token: 'medium' },
    { label: 'Strong', token: 'resolved' },
];

function StrengthMeter({ value }) {
    const score = passwordScore(value);
    if (!value) return null;
    const cfg = STRENGTH[score];
    return (
        <div className="mt-2" aria-live="polite">
            <div className="flex gap-1">
                {[1, 2, 3, 4].map((i) => (
                    <span
                        key={i}
                        className={`h-1 flex-1 rounded-full ${i <= score ? `bg-${cfg.token}` : 'bg-surface-hover'}`}
                    />
                ))}
            </div>
            <p className="mt-1 text-xs text-content-tertiary">
                Password strength: <span className={`font-medium text-${cfg.token}`}>{cfg.label || '—'}</span>
            </p>
        </div>
    );
}

function SubmitButton({ loading, children }) {
    return (
        <button
            type="submit"
            disabled={loading}
            className="btn-solid mt-1 w-full disabled:opacity-60"
        >
            <span className="relative z-[1] inline-flex items-center gap-2">
                {loading ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : null}
                {children}
                {!loading && <ArrowRight size={16} aria-hidden="true" />}
            </span>
        </button>
    );
}

/* --------------------------------- page ----------------------------------- */

const Login = () => {
    const navigate = useNavigate();
    const { login } = useAuth();
    const [params] = useSearchParams();
    const sessionExpired = params.get('expired') === '1';
    const from = params.get('from');
    const redirect = () => navigate(from && from.startsWith('/app') ? from : '/app', { replace: true });

    const [mode, setMode] = useState(params.get('mode') === 'signup' ? 'signup' : 'signin');

    // sign in
    const [si, setSi] = useState({ email: '', password: '', remember: true });
    const [siShow, setSiShow] = useState(false);
    const [siErr, setSiErr] = useState('');
    const [siLoading, setSiLoading] = useState(false);

    // sign up
    const [su, setSu] = useState({ name: '', email: '', password: '' });
    const [suShow, setSuShow] = useState(false);
    const [suFieldErr, setSuFieldErr] = useState({});
    const [suErr, setSuErr] = useState('');
    const [suLoading, setSuLoading] = useState(false);

    const handleSignIn = async (e) => {
        e.preventDefault();
        setSiErr('');
        if (!si.email || !si.password) return setSiErr('Please enter your email and password.');
        if (!emailValid(si.email)) return setSiErr('Please enter a valid email address.');
        setSiLoading(true);
        try {
            const res = await fetch(`${API_BASE}/api/auth/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: si.email, password: si.password }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.detail || 'Sign in failed. Please try again.');
            login(data.user, data.access_token);
            redirect();
        } catch (err) {
            setSiErr(err.message);
            setSiLoading(false);
        }
    };

    const handleSignUp = async (e) => {
        e.preventDefault();
        setSuErr('');
        const errs = {};
        if (su.name.trim().length < 2) errs.name = 'Enter your full name';
        if (!emailValid(su.email)) errs.email = 'Enter a valid email address';
        if (su.password.length < 8) errs.password = 'At least 8 characters';
        setSuFieldErr(errs);
        if (Object.keys(errs).length) return;
        setSuLoading(true);
        try {
            const res = await fetch(`${API_BASE}/api/auth/register`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name: su.name.trim(), email: su.email.trim(), password: su.password }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.detail || 'Could not create your account.');
            login(data.user, data.access_token);
            redirect();
        } catch (err) {
            setSuErr(err.message);
            setSuLoading(false);
        }
    };

    const isSignup = mode === 'signup';

    return (
        <PublicThemeScope>
        <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-app px-4 py-10 text-content">
            {/* ambient backdrop */}
            <div className="pointer-events-none absolute inset-0 mesh-grid" aria-hidden="true" />
            <div className="col-rules hidden md:block" aria-hidden="true" />

            <div className={`auth-shell panel ticked ${isSignup ? 'mode-signup' : ''}`}>
                {/* ---------------- Sign in form ---------------- */}
                <div className="auth-form-panel auth-signin" inert={isSignup} aria-hidden={isSignup}>
                    <form onSubmit={handleSignIn} noValidate className="w-full max-w-sm">
                        <div className="auth-mobile-anim">
                            <div className="mb-6 md:hidden"><Brand /></div>
                            <h1 className="display-mega text-3xl">Sign in</h1>
                            <p className="mt-1 text-sm text-content-secondary">Welcome back to IncidentIQ.</p>

                            {sessionExpired && (
                                <div className="mt-4 flex items-start gap-2 rounded-lg border border-warning/25 bg-warning/10 px-3 py-2 text-sm" role="status">
                                    <AlertCircle size={15} className="mt-0.5 shrink-0 text-warning" aria-hidden="true" />
                                    Your session expired. Please sign in again.
                                </div>
                            )}

                            <div className="mt-6 space-y-4">
                                <AuthField
                                    id="si-email" label="Email" icon={Mail} type="email" autoComplete="email"
                                    placeholder="you@company.com" value={si.email}
                                    onChange={(e) => setSi({ ...si, email: e.target.value })}
                                />
                                <AuthField
                                    id="si-password" label="Password" icon={Lock}
                                    type={siShow ? 'text' : 'password'} autoComplete="current-password"
                                    placeholder="Enter your password" value={si.password}
                                    onChange={(e) => setSi({ ...si, password: e.target.value })}
                                    trailing={<PasswordToggle show={siShow} onToggle={() => setSiShow((s) => !s)} />}
                                />
                                <div className="flex items-center justify-between">
                                    <label className="flex cursor-pointer items-center gap-2 text-sm text-content-secondary">
                                        <input
                                            type="checkbox" checked={si.remember}
                                            onChange={(e) => setSi({ ...si, remember: e.target.checked })}
                                            className="h-4 w-4 rounded border-border bg-app text-accent focus-visible:ring-2 focus-visible:ring-focusring"
                                        />
                                        Remember me
                                    </label>
                                    <button type="button" className="text-sm font-medium text-accent hover:underline">Forgot password?</button>
                                </div>

                                {siErr && (
                                    <p role="alert" className="flex items-center gap-1.5 text-sm text-danger">
                                        <AlertCircle size={15} aria-hidden="true" /> {siErr}
                                    </p>
                                )}

                                <SubmitButton loading={siLoading}>Sign in</SubmitButton>
                            </div>

                            <p className="mt-6 text-center text-sm text-content-secondary md:hidden">
                                New to IncidentIQ?{' '}
                                <button type="button" onClick={() => setMode('signup')} className="font-semibold text-accent hover:underline">Create an account</button>
                            </p>
                        </div>
                    </form>
                </div>

                {/* ---------------- Sign up form ---------------- */}
                <div className="auth-form-panel auth-signup" inert={!isSignup} aria-hidden={!isSignup}>
                    <form onSubmit={handleSignUp} noValidate className="w-full max-w-sm">
                        <div className="auth-mobile-anim">
                            <div className="mb-6 md:hidden"><Brand /></div>
                            <h1 className="display-mega text-3xl">Create your account</h1>
                            <p className="mt-1 text-sm text-content-secondary">Start routing incidents to real responders.</p>

                            <div className="mt-6 space-y-4">
                                <AuthField
                                    id="su-name" label="Full name" icon={User} type="text" autoComplete="name"
                                    placeholder="Ada Lovelace" value={su.name} error={suFieldErr.name}
                                    onChange={(e) => { setSu({ ...su, name: e.target.value }); setSuFieldErr({ ...suFieldErr, name: '' }); }}
                                />
                                <AuthField
                                    id="su-email" label="Email" icon={Mail} type="email" autoComplete="email"
                                    placeholder="you@company.com" value={su.email} error={suFieldErr.email}
                                    onChange={(e) => { setSu({ ...su, email: e.target.value }); setSuFieldErr({ ...suFieldErr, email: '' }); }}
                                />
                                <div>
                                    <AuthField
                                        id="su-password" label="Password" icon={Lock}
                                        type={suShow ? 'text' : 'password'} autoComplete="new-password"
                                        placeholder="Create a strong password" value={su.password} error={suFieldErr.password}
                                        onChange={(e) => { setSu({ ...su, password: e.target.value }); setSuFieldErr({ ...suFieldErr, password: '' }); }}
                                        trailing={<PasswordToggle show={suShow} onToggle={() => setSuShow((s) => !s)} />}
                                    />
                                    <StrengthMeter value={su.password} />
                                </div>

                                {suErr && (
                                    <p role="alert" className="flex items-center gap-1.5 text-sm text-danger">
                                        <AlertCircle size={15} aria-hidden="true" /> {suErr}
                                    </p>
                                )}

                                <SubmitButton loading={suLoading}>Create account</SubmitButton>
                                <p className="text-center text-xs text-content-tertiary">
                                    By continuing you agree to our terms and privacy policy.
                                </p>
                            </div>

                            <p className="mt-6 text-center text-sm text-content-secondary md:hidden">
                                Already have an account?{' '}
                                <button type="button" onClick={() => setMode('signin')} className="font-semibold text-accent hover:underline">Sign in</button>
                            </p>
                        </div>
                    </form>
                </div>

                {/* ---------------- Sliding overlay (desktop) ---------------- */}
                <div className="auth-overlay-wrap" aria-hidden="true">
                    <div className="auth-overlay">
                        {/* Left panel — visible in sign-up mode, prompts back to sign-in */}
                        <div className="auth-overlay-panel auth-overlay-left text-white">
                            <Brand className="[&_span]:text-white" />
                            <ShieldCheck size={40} className="mt-8 text-white animate-float-slow" aria-hidden="true" />
                            <h2 className="mt-5 text-2xl font-semibold tracking-tight text-white">Welcome back</h2>
                            <p className="mt-2 max-w-xs text-sm text-white/70">
                                Already have an account? Sign in to jump straight back into your incidents.
                            </p>
                            <button
                                type="button" onClick={() => setMode('signin')}
                                className="mt-7 inline-flex h-10 items-center gap-2 rounded-lg border border-white/30 px-6 text-sm font-semibold text-white transition-colors hover:bg-white/10"
                            >
                                Sign in
                            </button>
                        </div>

                        {/* Right panel — visible in sign-in mode, prompts to sign-up */}
                        <div className="auth-overlay-panel auth-overlay-right text-white">
                            <Brand className="[&_span]:text-white" />
                            <ShieldCheck size={40} className="mt-8 text-white animate-float-slow" aria-hidden="true" />
                            <h2 className="mt-5 text-2xl font-semibold tracking-tight text-white">New here?</h2>
                            <p className="mt-2 max-w-xs text-sm text-white/70">
                                Create your workspace and get responders on-call in minutes.
                            </p>
                            <ul className="mt-5 space-y-1.5 text-left text-sm text-white/75">
                                {['Ordered L1 → L2 → L3 escalation', 'Voice paging with keypad ack', 'Silence noisy grouped alerts'].map((t) => (
                                    <li key={t} className="flex items-center gap-2">
                                        <CheckCircle2 size={15} className="text-white" aria-hidden="true" /> {t}
                                    </li>
                                ))}
                            </ul>
                            <button
                                type="button" onClick={() => setMode('signup')}
                                className="mt-7 inline-flex h-10 items-center gap-2 rounded-lg border border-white/30 px-6 text-sm font-semibold text-white transition-colors hover:bg-white/10"
                            >
                                Create account
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            <Link to="/" className="absolute left-6 top-6 z-10 hidden meta transition-colors hover:text-accent sm:block">
                ← Back to home
            </Link>
        </div>
        </PublicThemeScope>
    );
};

export default Login;
