import React from 'react';

export function Card({ children, className = '', ...props }) {
  return (
    <div
      className={`rounded-2xl border border-white/10 bg-slate-900/60 backdrop-blur-xl shadow-[0_12px_36px_-8px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.06)] ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({
  title,
  subtitle,
  action,
  icon: Icon,
  className = '',
}) {
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-4 ${className}`}
    >
      <div className="flex items-center gap-3">
        {Icon && (
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-slate-950/60 text-cyan-300 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
            <Icon className="h-4 w-4" />
          </div>
        )}
        <div>
          <h3 className="text-sm font-semibold tracking-tight text-white">
            {title}
          </h3>
          {subtitle && (
            <p className="mt-0.5 text-xs text-slate-400">{subtitle}</p>
          )}
        </div>
      </div>
      {action && <div className="flex items-center gap-2">{action}</div>}
    </div>
  );
}

export function CardContent({ children, className = '' }) {
  return <div className={`p-5 ${className}`}>{children}</div>;
}

const ACCENT_MAP = {
  cyan: 'border-cyan-400/25 bg-cyan-500/15 text-cyan-300',
  navy: 'border-blue-400/25 bg-blue-500/15 text-blue-300',
  teal: 'border-teal-400/25 bg-teal-500/15 text-teal-300',
  violet: 'border-violet-400/25 bg-violet-500/15 text-violet-300',
  slate: 'border-white/15 bg-white/5 text-slate-300',
  amber: 'border-amber-400/25 bg-amber-500/15 text-amber-300',
  rose: 'border-rose-400/25 bg-rose-500/15 text-rose-300',
};

export function StatCard({
  label,
  value = '—',
  helper = 'Awaiting backend data',
  icon: Icon,
  accent = 'cyan',
}) {
  return (
    <Card className="p-5 transition-colors hover:border-white/20">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            {label}
          </p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-white">
            {value}
          </p>
          <p className="mt-1.5 text-xs text-slate-400">{helper}</p>
        </div>
        {Icon && (
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
              ACCENT_MAP[accent] || ACCENT_MAP.cyan
            }`}
          >
            <Icon className="h-5 w-5" />
          </div>
        )}
      </div>
    </Card>
  );
}
