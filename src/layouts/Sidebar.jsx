import React from 'react';
import { NavLink, Link } from 'react-router-dom';
import {
  BookMarked,
  ChevronLeft,
  ChevronRight,
  LogOut,
  X,
} from 'lucide-react';

export function Sidebar({
  portalName,
  portalBadge,
  navItems = [],
  mobileOpen,
  onCloseMobile,
  collapsed = false,
  onToggleCollapse,
}) {
  const renderSidebarBody = (isCollapsed) => (
    <div className="flex h-full flex-col border-r border-white/10 bg-slate-950/75 text-slate-200 backdrop-blur-2xl shadow-[inset_-1px_0_0_rgba(255,255,255,0.04)]">
      {/* Brand header */}
      <div className="flex h-16 items-center justify-between border-b border-white/10 px-4">
        <Link
          to="/"
          className={`flex items-center gap-2.5 text-white ${
            isCollapsed ? 'mx-auto' : ''
          }`}
          onClick={onCloseMobile}
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-cyan-400/35 bg-cyan-500/15 text-cyan-300 shadow-[0_0_18px_rgba(6,182,212,0.2)]">
            <BookMarked className="h-4 w-4" />
          </div>
          {!isCollapsed && (
            <div className="leading-tight">
              <span className="block text-sm font-semibold tracking-tight text-white">
                SmartLib
              </span>
              <span className="block text-[11px] font-medium text-cyan-400">
                {portalName}
              </span>
            </div>
          )}
        </Link>

        {/* Mobile close */}
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close sidebar"
          className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white lg:hidden cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Desktop collapse toggle */}
        {!isCollapsed && onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Collapse sidebar"
            title="Collapse sidebar"
            className="hidden h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-400 transition-colors hover:border-cyan-400/30 hover:text-white lg:inline-flex cursor-pointer"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Expand button when collapsed */}
      {isCollapsed && onToggleCollapse && (
        <div className="hidden justify-center border-b border-white/10 py-2.5 lg:flex">
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Expand sidebar"
            title="Expand sidebar"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-400 transition-colors hover:border-cyan-400/30 hover:text-white cursor-pointer"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Role indicator */}
      {!isCollapsed && (
        <div className="px-4 pt-4 pb-2">
          <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
            <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">
              Active Interface
            </p>
            <p className="mt-0.5 text-xs font-semibold text-white">
              {portalBadge}
            </p>
          </div>
        </div>
      )}

      {/* Navigation links */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-3">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.path}
              to={item.path}
              onClick={onCloseMobile}
              title={isCollapsed ? item.label : undefined}
              className={({ isActive }) =>
                `group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-150 ${
                  isCollapsed ? 'justify-center px-2' : ''
                } ${
                  isActive
                    ? 'border border-cyan-400/30 bg-cyan-500/15 text-cyan-300 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                    : 'border border-transparent text-slate-400 hover:bg-white/[0.05] hover:text-white'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && !isCollapsed && (
                    <span className="absolute left-0 top-2 bottom-2 w-0.5 rounded-r bg-cyan-400" />
                  )}
                  <Icon
                    className={`h-4 w-4 shrink-0 transition-colors ${
                      isActive
                        ? 'text-cyan-300'
                        : 'text-slate-400 group-hover:text-cyan-300'
                    }`}
                  />
                  {!isCollapsed && (
                    <span className="truncate">{item.label}</span>
                  )}
                </>
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* Bottom section */}
      <div className="border-t border-white/10 p-3">
        <Link
          to="/"
          onClick={onCloseMobile}
          title={isCollapsed ? 'Switch Portal / Exit' : undefined}
          className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-white ${
            isCollapsed ? 'justify-center px-2' : ''
          }`}
        >
          <LogOut className="h-4 w-4 shrink-0" />
          {!isCollapsed && <span>Switch Portal / Exit</span>}
        </Link>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop collapsible sidebar */}
      <aside
        className={`hidden shrink-0 transition-all duration-200 lg:block ${
          collapsed ? 'w-[76px]' : 'w-64'
        }`}
      >
        {renderSidebarBody(collapsed)}
      </aside>

      {/* Mobile slide-over sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 w-64 max-w-[82vw] shadow-2xl">
            {renderSidebarBody(false)}
          </aside>
        </div>
      )}
    </>
  );
}
