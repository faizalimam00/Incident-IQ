import React, { createContext, useContext, useState, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import Alert from '@mui/material/Alert';
import Grow from '@mui/material/Grow';
import { CheckCircle2, AlertTriangle, Info } from 'lucide-react';

const ToastContext = createContext(null);

/*
 * Toasts render as MUI <Alert>s in a fixed stack rather than a <Snackbar>,
 * because Snackbar shows one message at a time and this app can fire several
 * in a row (e.g. bulk acknowledge). The Alert still supplies the Material
 * severity colours, icon slot and dismiss affordance.
 */
const TONES = {
    success: { icon: CheckCircle2, severity: 'success' },
    error: { icon: AlertTriangle, severity: 'error' },
    info: { icon: Info, severity: 'info' },
};

let seq = 0;

export const ToastProvider = ({ children }) => {
    const [toasts, setToasts] = useState([]);
    const timers = useRef({});

    const dismiss = useCallback((id) => {
        setToasts((t) => t.filter((x) => x.id !== id));
        if (timers.current[id]) {
            clearTimeout(timers.current[id]);
            delete timers.current[id];
        }
    }, []);

    const push = useCallback(
        (message, { tone = 'info', duration = 4000 } = {}) => {
            const id = ++seq;
            setToasts((t) => [...t, { id, message, tone }]);
            if (duration) {
                timers.current[id] = setTimeout(() => dismiss(id), duration);
            }
            return id;
        },
        [dismiss]
    );

    const api = {
        toast: push,
        success: (m, o) => push(m, { ...o, tone: 'success' }),
        error: (m, o) => push(m, { ...o, tone: 'error' }),
        info: (m, o) => push(m, { ...o, tone: 'info' }),
        dismiss,
    };

    return (
        <ToastContext.Provider value={api}>
            {children}
            {createPortal(
                <div
                    className="pointer-events-none fixed bottom-4 right-4 z-[200] flex w-full max-w-sm flex-col gap-2"
                    role="region"
                    aria-label="Notifications"
                >
                    {toasts.map((t) => {
                        const { icon: Icon, severity } = TONES[t.tone] || TONES.info;
                        return (
                            <Grow in key={t.id}>
                                <Alert
                                    severity={severity}
                                    role="status"
                                    aria-live="polite"
                                    onClose={() => dismiss(t.id)}
                                    icon={<Icon size={18} aria-hidden="true" />}
                                    variant="standard"
                                    sx={{
                                        pointerEvents: 'auto',
                                        alignItems: 'center',
                                        border: '1px solid',
                                        borderColor: 'divider',
                                        boxShadow: 'var(--shadow-lg)',
                                        '& .MuiAlert-icon': { alignItems: 'center', py: 0 },
                                    }}
                                >
                                    {t.message}
                                </Alert>
                            </Grow>
                        );
                    })}
                </div>,
                document.body
            )}
        </ToastContext.Provider>
    );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useToast = () => {
    const ctx = useContext(ToastContext);
    if (!ctx) throw new Error('useToast must be used within a ToastProvider');
    return ctx;
};
