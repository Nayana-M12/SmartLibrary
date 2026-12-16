import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, BookMarked } from 'lucide-react';
import { ThemeToggle } from '../components/ui/ThemeContext';

export function AuthLayout({ title, subtitle, badge, children }) {
  return (
    <div className="bg-glass-canvas flex min-h-screen flex-col text-slate-100">
      <header className="border-b border-white/10 bg-slate-950/70 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-cyan-400/35 bg-cyan-500/15 text-cyan-300">
              <BookMarked className="h-4 w-4" />
            </div>
            <span className="text-sm font-semibold text-white">
              Smart Library System
            </span>
          </Link>
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 transition-colors hover:text-cyan-300"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Back to Welcome</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-md">
          <div className="glass-panel rounded-2xl p-6 sm:p-8">
            {badge && (
              <span className="inline-flex items-center rounded-full border border-cyan-400/30 bg-cyan-500/15 px-2.5 py-0.5 text-xs font-medium text-cyan-200">
                {badge}
              </span>
            )}
            <h1 className="mt-3 text-xl font-semibold tracking-tight text-white">
              {title}
            </h1>
            {subtitle && (
              <p className="mt-1 text-sm text-slate-400">{subtitle}</p>
            )}
            <div className="mt-6">{children}</div>
          </div>
        </div>
      </main>
    </div>
  );
}
