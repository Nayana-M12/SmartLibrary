import React from 'react';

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
