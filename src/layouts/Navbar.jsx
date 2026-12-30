import React, { useCallback, useEffect, useRef, useState } from 'react';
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
import { Button } from '../components/ui/Button';
import { ThemeToggle } from '../components/ui/ThemeContext';
import { apiRequest, clearAccessToken } from '../utils/api';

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
  const [notifications, setNotifications] = useState([]);
  const [notificationError, setNotificationError] = useState('');
  const [responseMessages, setResponseMessages] = useState({});
  const [busyNotificationId, setBusyNotificationId] = useState(null);
  const notifRef = useRef(null);
  const navigate = useNavigate();
  const isLibrarian = portalName.toLowerCase().includes('librarian');
  const requestsPath = isLibrarian ? '/librarian/requests' : '/student/requests';
  const unreadCount = notifications.filter((notification) => !notification.read_at).length;

  const loadNotifications = useCallback(async () => {
    try {
      const currentNotifications = await apiRequest('/notifications/');
      setNotifications(currentNotifications);
      setNotificationError('');
    } catch (error) {
      setNotificationError(error.message);
    }
  }, []);

  useEffect(() => {
    const initialRefresh = window.setTimeout(() => {
      void loadNotifications();
    }, 0);
    const refreshTimer = window.setInterval(() => {
      void loadNotifications();
    }, 30000);
    const refreshOnFocus = () => {
      void loadNotifications();
    };
    window.addEventListener('focus', refreshOnFocus);
    return () => {
      window.clearTimeout(initialRefresh);
      window.clearInterval(refreshTimer);
      window.removeEventListener('focus', refreshOnFocus);
    };
  }, [loadNotifications]);

  useEffect(() => {
    if (!notifOpen) return undefined;
    const refreshTimer = window.setTimeout(() => {
      void loadNotifications();
    }, 0);
    return () => window.clearTimeout(refreshTimer);
  }, [notifOpen, loadNotifications]);

  const markNotificationRead = async (notification) => {
    if (notification.read_at) return;
    try {
      const updated = await apiRequest(
        `/notifications/${notification.id}/read`,
        { method: 'PATCH' },
      );
      setNotifications((current) =>
        current.map((item) => item.id === updated.id ? updated : item),
      );
    } catch (error) {
      setNotificationError(error.message);
    }
  };

  const respondToRequest = async (notification, responseStatus) => {
    setBusyNotificationId(notification.id);
    setNotificationError('');
    try {
      await apiRequest(
        `/book-requests/${notification.request_id}/borrower-response`,
        {
          method: 'POST',
          body: JSON.stringify({
            issue_id: notification.issue_id,
            status: responseStatus,
            message: responseMessages[notification.id]?.trim() || null,
          }),
        },
      );
      await markNotificationRead(notification);
      await loadNotifications();
    } catch (error) {
      setNotificationError(error.message);
    } finally {
      setBusyNotificationId(null);
    }
  };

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

        {/* Persistent, account-scoped notifications */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => setNotifOpen((prev) => !prev)}
            aria-label="Notifications"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-slate-300 transition-colors hover:border-cyan-400/35 hover:text-white cursor-pointer"
          >
            <Bell className="h-4 w-4" />
            {unreadCount > 0 && (
              <span className="absolute -right-1 -top-1 flex min-h-4 min-w-4 items-center justify-center rounded-full bg-cyan-400 px-1 text-[9px] font-bold text-slate-950">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 z-40 mt-2 max-h-[min(75vh,40rem)] w-[min(24rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-white/15 bg-slate-900/95 p-4 shadow-[0_16px_48px_rgba(0,0,0,0.75)] backdrop-blur-2xl">
              <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                <span className="text-xs font-semibold text-white">
                  Notifications
                </span>
                <span className="text-[11px] text-slate-400">{unreadCount} unread</span>
              </div>
              {notificationError && (
                <p className="mt-3 rounded-lg border border-amber-400/20 bg-amber-400/10 p-2 text-xs text-amber-200">
                  {notificationError}
                </p>
              )}
              {notifications.length === 0 ? (
                <p className="py-6 text-center text-xs leading-relaxed text-slate-400">
                  No notifications yet.
                </p>
              ) : (
                <div className="mt-3 space-y-3">
                  {notifications.map((notification) => (
                    <article
                      key={notification.id}
                      className={`rounded-xl border p-3 ${
                        notification.read_at
                          ? 'border-white/10 bg-slate-950/40'
                          : 'border-cyan-400/20 bg-cyan-500/[0.06]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-semibold text-white">
                          {notification.title}
                        </p>
                        {!notification.read_at && (
                          <button
                            type="button"
                            onClick={() => markNotificationRead(notification)}
                            className="shrink-0 text-[10px] text-cyan-300 hover:text-cyan-100"
                          >
                            Mark read
                          </button>
                        )}
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-300">
                        {notification.message}
                      </p>
                      <p className="mt-1 text-[10px] text-slate-500">
                        {new Date(notification.created_at).toLocaleString()}
                      </p>
                      {notification.notification_type === 'book_request_received' &&
                        notification.request_id &&
                        notification.issue_id && (
                          <div className="mt-3 space-y-2">
                            <textarea
                              value={responseMessages[notification.id] || ''}
                              onChange={(event) =>
                                setResponseMessages((current) => ({
                                  ...current,
                                  [notification.id]: event.target.value,
                                }))
                              }
                              maxLength={500}
                              rows={2}
                              aria-label="Optional response message"
                              placeholder="Optional message for the librarian"
                              className="w-full rounded-lg border border-white/10 bg-slate-950/80 px-2.5 py-2 text-xs text-white placeholder:text-slate-500"
                            />
                            <div className="flex gap-2">
                              <Button
                                size="sm"
                                variant="teal"
                                disabled={busyNotificationId === notification.id}
                                onClick={() => respondToRequest(notification, 'Accepted')}
                              >
                                Accept Return
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={busyNotificationId === notification.id}
                                onClick={() => respondToRequest(notification, 'Declined')}
                              >
                                Not Ready
                              </Button>
                            </div>
                          </div>
                        )}
                      {notification.request_id && (
                        <Link
                          to={requestsPath}
                          onClick={() => {
                            markNotificationRead(notification);
                            setNotifOpen(false);
                          }}
                          className="mt-2 inline-flex text-[11px] font-medium text-cyan-300 hover:text-cyan-200"
                        >
                          View request
                        </Link>
                      )}
                    </article>
                  ))}
                </div>
              )}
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
