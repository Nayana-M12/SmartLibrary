import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  ChevronRight,
  Home,
  Menu,
  ShieldCheck,
  UserCircle2,
} from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { ThemeToggle } from '../components/ui/ThemeContext';
import { clearAccessToken } from '../utils/api';

export function Navbar({
  pageTitle,
  portalName,
  portalRootPath,
  portalRole,
  switchPortalPath,
  switchPortalLabel,
  onOpenMobileSidebar,
}) {
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!notifOpen) return undefined;

    const closeNotification = (event) => {
      if (
        event.type === 'keydown' &&
        event.key !== 'Escape'
      ) {
        return;
      }
      if (
        event.type === 'pointerdown' &&
        notifRef.current?.contains(event.target)
      ) {
        return;
      }
      setNotifOpen(false);
    };

    document.addEventListener('pointerdown', closeNotification);
    document.addEventListener('keydown', closeNotification);
    return () => {
      document.removeEventListener('pointerdown', closeNotification);
      document.removeEventListener('keydown', closeNotification);
    };
  }, [notifOpen]);

  return (
    <header className="sticky top-0 z-30 flex min-h-16 items-center justify-between gap-4 border-b border-white/10 bg-slate-950/70 px-4 py-2.5 backdrop-blur-xl sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileSidebar}
          aria-label="Open navigation menu"
          className="rounded-xl border border-white/10 bg-white/5 p-2 text-slate-300 hover:bg-white/10 hover:text-white lg:hidden cursor-pointer"
        >
          <Menu className="h-4 w-4" />
        </button>

        <div className="min-w-0">
          {/* Breadcrumb */}
          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-1.5 text-[11px] text-slate-400"
          >
            <Link
              to="/"
              className="inline-flex items-center gap-1 transition-colors hover:text-cyan-300"
            >
              <Home className="h-3 w-3" />
              <span className="hidden sm:inline">SmartLib</span>
            </Link>
            <ChevronRight className="h-3 w-3 text-slate-600" />
            <Link
              to={portalRootPath}
              className="truncate transition-colors hover:text-cyan-300"
            >
              {portalName}
            </Link>
            <ChevronRight className="h-3 w-3 text-slate-600" />
            <span className="truncate font-medium text-cyan-300">
              {pageTitle}
            </span>
          </nav>

          {/* Page Title */}
          <h1 className="truncate text-base font-semibold tracking-tight text-white sm:text-lg">
            {pageTitle}
          </h1>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2.5 sm:gap-3">
        <ThemeToggle />

        <Badge variant="teal" className="hidden sm:inline-flex">
          <ShieldCheck className="h-3 w-3" />
          API Connected
        </Badge>

        {switchPortalPath && switchPortalLabel && (
          <Link
            to={switchPortalPath}
            className="hidden rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-400/35 hover:bg-white/10 hover:text-white md:inline-flex"
          >
            {switchPortalLabel}
          </Link>
        )}

        {/* Notifications dropdown (empty state) */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => setNotifOpen((prev) => !prev)}
            aria-label="Notifications"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-slate-300 transition-colors hover:border-cyan-400/35 hover:text-white cursor-pointer"
          >
            <Bell className="h-4 w-4" />
          </button>

          {notifOpen && (
            <div className="absolute right-0 z-40 mt-2 w-72 rounded-2xl border border-white/15 bg-slate-900/95 p-4 shadow-[0_16px_48px_rgba(0,0,0,0.75)] backdrop-blur-2xl">
              <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                <span className="text-xs font-semibold text-white">
                  Notifications
                </span>
                <span className="text-[11px] text-slate-400">
                  Awaiting API
                </span>
              </div>
              <p className="py-6 text-center text-xs leading-relaxed text-slate-400">
                No notifications available. Alerts will appear once backend
                events are connected.
              </p>
            </div>
          )}
        </div>

        {/* User role chip */}
        <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-2.5 py-1.5">
          <UserCircle2 className="h-5 w-5 text-cyan-300" />
          <div className="hidden text-left leading-tight sm:block">
            <p className="text-xs font-medium text-slate-100">{portalRole}</p>
            <p className="text-[10px] text-slate-400">{portalRole}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            clearAccessToken();
            navigate('/');
          }}
          className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/10"
        >
          Sign out
        </button>
      </div>
    </header>
  );
}
