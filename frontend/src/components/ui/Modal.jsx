import React, { useRef, useId } from 'react';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import { X, AlertTriangle } from 'lucide-react';
import { IconButton, Button, SecondaryButton } from './Button';

/*
 * Material dialog behind the project's existing modal API.
 *
 * MUI's Dialog already provides the focus trap, focus return, Escape handling,
 * scroll lock and aria wiring that this component used to hand-roll, so all
 * that remains here is the header/footer composition the pages expect.
 */

const SIZES = { sm: 'xs', md: 'sm', lg: 'md', xl: 'lg' };

export const Modal = ({
    open,
    onClose,
    title,
    description,
    children,
    footer,
    size = 'md',
    initialFocusRef,
    hideClose = false,
}) => {
    const titleId = useId();
    const descId = useId();

    return (
        <Dialog
            open={!!open}
            onClose={onClose}
            maxWidth={SIZES[size] || 'sm'}
            fullWidth
            aria-labelledby={title ? titleId : undefined}
            aria-describedby={description ? descId : undefined}
            // MUI autofocuses the first tabbable node; this hands that role to
            // the caller's element when one is supplied.
            slotProps={{ transition: { onEntered: () => initialFocusRef?.current?.focus?.() } }}
        >
            {title && (
                <DialogTitle
                    component="div"
                    sx={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        justifyContent: 'space-between',
                        gap: 2,
                        borderBottom: '1px solid',
                        borderColor: 'divider',
                        px: 2.5,
                        py: 2,
                    }}
                >
                    <div className="min-w-0">
                        <h2 id={titleId} className="text-base font-semibold text-content">
                            {title}
                        </h2>
                        {description && (
                            <p id={descId} className="mt-1 text-sm font-normal text-content-secondary">
                                {description}
                            </p>
                        )}
                    </div>
                    {/* Suppressed for dialogs that must be acknowledged rather
                        than dismissed — an inert X is worse than no X. */}
                    {!hideClose && (
                        <IconButton
                            label="Close dialog"
                            size="sm"
                            onClick={onClose}
                            className="-mr-1 -mt-1 shrink-0"
                        >
                            <X size={18} />
                        </IconButton>
                    )}
                </DialogTitle>
            )}

            <DialogContent sx={{ px: 2.5, py: 2.5 }}>{children}</DialogContent>

            {footer && (
                <DialogActions
                    sx={{
                        flexWrap: 'wrap',
                        gap: 1,
                        borderTop: '1px solid',
                        borderColor: 'divider',
                        px: 2.5,
                        py: 2,
                    }}
                >
                    {footer}
                </DialogActions>
            )}
        </Dialog>
    );
};

/** Confirmation dialog for destructive / high-impact actions. */
export const ConfirmDialog = ({
    open,
    onClose,
    onConfirm,
    title = 'Are you sure?',
    description,
    confirmLabel = 'Confirm',
    cancelLabel = 'Cancel',
    destructive = false,
    loading = false,
}) => {
    const confirmRef = useRef(null);
    return (
        <Modal
            open={open}
            onClose={loading ? () => {} : onClose}
            size="sm"
            initialFocusRef={confirmRef}
        >
            <div className="flex gap-3">
                {destructive && (
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-danger/10 text-danger">
                        <AlertTriangle size={18} aria-hidden="true" />
                    </span>
                )}
                <div>
                    <h2 className="text-base font-semibold text-content">{title}</h2>
                    {description && (
                        <p className="mt-1 text-sm text-content-secondary">{description}</p>
                    )}
                </div>
            </div>
            <div className="mt-5 flex items-center justify-end gap-2">
                <SecondaryButton onClick={onClose} disabled={loading}>
                    {cancelLabel}
                </SecondaryButton>
                <Button
                    ref={confirmRef}
                    variant={destructive ? 'destructive' : 'primary'}
                    onClick={onConfirm}
                    loading={loading}
                >
                    {confirmLabel}
                </Button>
            </div>
        </Modal>
    );
};

export default Modal;
