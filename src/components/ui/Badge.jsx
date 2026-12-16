import React from 'react';

const BADGE_VARIANTS = {
  neutral: 'border-white/15 bg-white/5 text-slate-300',
  cyan: 'border-cyan-400/30 bg-cyan-500/15 text-cyan-200',
  navy: 'border-blue-400/30 bg-blue-500/15 text-blue-200',
  teal: 'border-teal-400/30 bg-teal-500/15 text-teal-200',
  violet: 'border-violet-400/30 bg-violet-500/15 text-violet-200',
  amber: 'border-amber-400/30 bg-amber-500/15 text-amber-200',
  rose: 'border-rose-400/30 bg-rose-500/15 text-rose-200',
};

export function Badge({ children, variant = 'neutral', className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium backdrop-blur-md ${
        BADGE_VARIANTS[variant] || BADGE_VARIANTS.neutral
      } ${className}`}
    >
      {children}
    </span>
  );
}
