import React from 'react';
import { Eye, EyeOff } from 'lucide-react';

export function FormField({
  label,
  htmlFor,
  error,
  helper,
  required = false,
  className = '',
  children,
}) {
  return (
    <div className={`space-y-1.5 ${className}`}>
      {label && (
        <label
          htmlFor={htmlFor}
          className="block text-xs font-medium text-slate-300"
        >
          {label}
          {required && <span className="ml-0.5 text-cyan-400">*</span>}
        </label>
      )}
      {children}
      {error ? (
        <p className="text-xs text-rose-400">{error}</p>
      ) : helper ? (
        <p className="text-xs text-slate-400">{helper}</p>
      ) : null}
    </div>
  );
}

const CONTROL_BASE =
  'w-full rounded-xl border bg-slate-950/70 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 transition-colors focus:outline-none focus:ring-2';

export function Input({ error, className = '', ...props }) {
  return (
    <input
      className={`${CONTROL_BASE} ${
        error
          ? 'border-rose-400/60 focus:border-rose-400 focus:ring-rose-400/20'
          : 'border-white/10 focus:border-cyan-400/60 focus:ring-cyan-400/20'
      } disabled:bg-slate-900/40 disabled:text-slate-400 ${className}`}
      {...props}
    />
  );
}

export function PasswordInput({ error, className = '', ...props }) {
  const [visible, setVisible] = React.useState(false);

  return (
    <div className="relative">
      <input
        className={`${CONTROL_BASE} pr-11 ${
          error
            ? 'border-rose-400/60 focus:border-rose-400 focus:ring-rose-400/20'
            : 'border-white/10 focus:border-cyan-400/60 focus:ring-cyan-400/20'
        } disabled:bg-slate-900/40 disabled:text-slate-400 ${className}`}
        type={visible ? 'text' : 'password'}
        {...props}
      />
      <button
        type="button"
        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 transition-colors hover:text-cyan-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70"
        onClick={() => setVisible((current) => !current)}
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-pressed={visible}
      >
        {visible ? (
          <EyeOff className="h-4 w-4" aria-hidden="true" />
        ) : (
          <Eye className="h-4 w-4" aria-hidden="true" />
        )}
      </button>
    </div>
  );
}

export function Select({ error, className = '', children, ...props }) {
  return (
    <select
      className={`${CONTROL_BASE} ${
        error
          ? 'border-rose-400/60 focus:border-rose-400 focus:ring-rose-400/20'
          : 'border-white/10 focus:border-cyan-400/60 focus:ring-cyan-400/20'
      } disabled:bg-slate-900/40 disabled:text-slate-400 ${className}`}
      {...props}
    >
      {children}
    </select>
  );
}

export function Textarea({ error, className = '', rows = 3, ...props }) {
  return (
    <textarea
      rows={rows}
      className={`${CONTROL_BASE} resize-y ${
        error
          ? 'border-rose-400/60 focus:border-rose-400 focus:ring-rose-400/20'
          : 'border-white/10 focus:border-cyan-400/60 focus:ring-cyan-400/20'
      } disabled:bg-slate-900/40 disabled:text-slate-400 ${className}`}
      {...props}
    />
  );
}
