import React from 'react';

const VARIANTS = {
  primary:
    'bg-cyan-500 text-slate-950 font-semibold hover:bg-cyan-400 focus-visible:ring-cyan-400 shadow-[0_4px_16px_rgba(6,182,212,0.28),inset_0_1px_0_rgba(255,255,255,0.35)]',
  cyan:
    'bg-cyan-500 text-slate-950 font-semibold hover:bg-cyan-400 focus-visible:ring-cyan-400 shadow-[0_4px_16px_rgba(6,182,212,0.28),inset_0_1px_0_rgba(255,255,255,0.35)]',
  teal:
    'bg-teal-500 text-slate-950 font-semibold hover:bg-teal-400 focus-visible:ring-teal-400 shadow-[0_4px_16px_rgba(20,184,166,0.25),inset_0_1px_0_rgba(255,255,255,0.3)]',
  navy:
    'border border-blue-400/30 bg-blue-600/25 text-blue-100 hover:bg-blue-600/40 focus-visible:ring-blue-400 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]',
  violet:
    'border border-violet-400/30 bg-violet-600/25 text-violet-100 hover:bg-violet-600/40 focus-visible:ring-violet-400 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]',
  outline:
    'border border-white/15 bg-slate-900/60 text-slate-200 hover:border-cyan-400/35 hover:bg-slate-800/80 hover:text-white focus-visible:ring-cyan-400 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]',
  ghost:
    'bg-transparent text-slate-300 hover:bg-white/5 hover:text-white focus-visible:ring-slate-400',
  danger:
    'border border-rose-400/35 bg-rose-500/20 text-rose-100 hover:bg-rose-500/35 focus-visible:ring-rose-400',
};

const SIZES = {
  sm: 'h-8 px-3 text-xs gap-1.5',
  md: 'h-9 px-4 text-sm gap-2',
  lg: 'h-11 px-5 text-sm gap-2',
};

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  className = '',
  icon: Icon,
  iconPosition = 'left',
  type = 'button',
  disabled = false,
  ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled}
      className={`inline-flex items-center justify-center rounded-xl font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950 disabled:pointer-events-none disabled:opacity-45 cursor-pointer ${
        VARIANTS[variant] || VARIANTS.primary
      } ${SIZES[size] || SIZES.md} ${className}`}
      {...props}
    >
      {Icon && iconPosition === 'left' && <Icon className="h-4 w-4 shrink-0" />}
      {children}
      {Icon && iconPosition === 'right' && <Icon className="h-4 w-4 shrink-0" />}
    </button>
  );
}
