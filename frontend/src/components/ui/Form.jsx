import React, { useId } from 'react';
import clsx from 'clsx';
import OutlinedInput from '@mui/material/OutlinedInput';
import MuiSelect from '@mui/material/Select';
import FormHelperText from '@mui/material/FormHelperText';
import { AlertCircle } from 'lucide-react';

/*
 * Material inputs behind the project's existing form API.
 *
 * `Field` still owns the label, hint and error copy so labels stay above the
 * control (denser and easier to scan in a data-heavy console than MUI's
 * floating labels), while the controls themselves are real MUI components and
 * inherit every focus ring, state layer and disabled treatment from the theme.
 */

/** Shared sizing so inputs, textareas and selects line up on a grid. */
const controlSx = {
    width: '100%',
    fontSize: 14,
    '& .MuiOutlinedInput-input': { paddingBlock: '10.5px' },
};

/**
 * MUI's InputBase spreads unrecognised props onto its root <div>, which would
 * strand `aria-invalid` on a wrapper instead of the focusable control. Split it
 * out and route it through `inputProps` so it lands on the real input.
 */
const splitAria = ({ 'aria-invalid': ariaInvalid, inputProps, ...rest }) => ({
    rest,
    inputProps: ariaInvalid ? { ...inputProps, 'aria-invalid': ariaInvalid } : inputProps,
});

/** Label + control wrapper with help text and error message wiring. */
export const Field = ({ label, htmlFor, required, optional, hint, error, children, className }) => {
    const errId = `${htmlFor}-error`;
    const hintId = `${htmlFor}-hint`;
    return (
        <div className={clsx('space-y-1.5', className)}>
            {label && (
                <label htmlFor={htmlFor} className="block text-sm font-medium text-content">
                    {label}
                    {required && <span className="ml-0.5 text-danger" aria-hidden="true">*</span>}
                    {optional && <span className="ml-1.5 text-xs font-normal text-content-tertiary">(optional)</span>}
                </label>
            )}
            {React.isValidElement(children)
                ? React.cloneElement(children, {
                      'aria-invalid': !!error || undefined,
                      'aria-describedby': clsx(hint && hintId, error && errId) || undefined,
                  })
                : children}
            {hint && !error && (
                <FormHelperText id={hintId} sx={{ mt: 0.75, ml: 0 }}>{hint}</FormHelperText>
            )}
            {error && (
                <p id={errId} className="flex items-center gap-1 text-xs text-danger" role="alert">
                    <AlertCircle size={13} aria-hidden="true" /> {error}
                </p>
            )}
        </div>
    );
};

export const TextInput = React.forwardRef(function TextInput(
    { invalid, className, sx, type = 'text', ...props },
    ref
) {
    const { rest, inputProps } = splitAria(props);
    return (
        <OutlinedInput
            inputRef={ref}
            type={type}
            error={!!invalid}
            className={className}
            inputProps={inputProps}
            sx={{ ...controlSx, ...sx }}
            {...rest}
        />
    );
});

export const Textarea = React.forwardRef(function Textarea(
    { invalid, className, rows = 3, sx, ...props },
    ref
) {
    const { rest, inputProps } = splitAria(props);
    return (
        <OutlinedInput
            inputRef={ref}
            multiline
            minRows={rows}
            error={!!invalid}
            className={className}
            inputProps={inputProps}
            sx={{
                width: '100%',
                fontSize: 14,
                padding: '10px 12px',
                '& .MuiOutlinedInput-input': { padding: 0 },
                ...sx,
            }}
            {...rest}
        />
    );
});

/**
 * Select. Kept on `native` so the existing `<option>` children in every page
 * keep working unchanged — MUI still supplies the outline, focus ring and
 * disabled states, and the native list is the better control on mobile.
 */
export const Select = React.forwardRef(function Select(
    { invalid, className, children, sx, ...props },
    ref
) {
    const { rest, inputProps } = splitAria(props);
    return (
        <MuiSelect
            native
            inputRef={ref}
            error={!!invalid}
            className={className}
            inputProps={inputProps}
            input={<OutlinedInput sx={{ ...controlSx, ...sx }} />}
            {...rest}
        >
            {children}
        </MuiSelect>
    );
});

/** Convenience field bundling a labelled text input. */
export const FormField = ({ label, name, required, optional, hint, error, ...inputProps }) => {
    const id = useId();
    return (
        <Field label={label} htmlFor={id} required={required} optional={optional} hint={hint} error={error}>
            <TextInput id={id} name={name} invalid={!!error} {...inputProps} />
        </Field>
    );
};

/** Text field constrained to phone characters; value is passed through as-is. */
export const PhoneField = ({ label, name, required, optional, hint, error, ...inputProps }) => {
    const id = useId();
    return (
        <Field
            label={label}
            htmlFor={id}
            required={required}
            optional={optional}
            hint={hint || 'Include the country code, e.g. +1 415 555 0198'}
            error={error}
        >
            <TextInput id={id} name={name} type="tel" inputMode="tel" invalid={!!error} {...inputProps} />
        </Field>
    );
};

export const SelectField = ({ label, name, required, optional, hint, error, children, ...props }) => {
    const id = useId();
    return (
        <Field label={label} htmlFor={id} required={required} optional={optional} hint={hint} error={error}>
            <Select id={id} name={name} invalid={!!error} {...props}>
                {children}
            </Select>
        </Field>
    );
};
