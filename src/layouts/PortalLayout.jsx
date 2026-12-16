import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Info } from 'lucide-react';
import { Sidebar } from './Sidebar';
import { Navbar } from './Navbar';
import {
  apiRequest,
  clearAccessToken,
  getAccessToken,
} from '../utils/api';

export function PortalLayout({
  portalName,
  portalBadge,
  portalRole,
  navItems,
  switchPortalPath,
  switchPortalLabel,
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [account, setAccount] = useState(null);
  const [authError, setAuthError] = useState('');
  const [checkingAuth, setCheckingAuth] = useState(true);
  const { pathname } = useLocation();
  const requiredRole = portalName.toLowerCase().startsWith('librarian')
    ? 'librarian'
    : 'student';

  const validateSession = useCallback(async () => {
    setCheckingAuth(true);
    setAuthError('');
    if (!getAccessToken()) {
      setCheckingAuth(false);
      return;
    }

    try {
      const currentAccount = await apiRequest('/auth/me');
      if (currentAccount.role !== requiredRole) {
        clearAccessToken();
        return;
      }
      setAccount(currentAccount);
    } catch (error) {
      if (error.status === 401) {
        clearAccessToken();
      } else {
        setAuthError(error.message);
      }
    } finally {
      setCheckingAuth(false);
    }
  }, [requiredRole]);

  useEffect(() => {
    validateSession();
  }, [validateSession]);

  const pageTitle = useMemo(() => {
    const matched = navItems.find(
      (item) => pathname === item.path || pathname.startsWith(`${item.path}/`),
    );
    if (matched) return matched.title;
    if (pathname.startsWith('/student/books/')) return 'Book Details';
    return portalName;
  }, [navItems, pathname, portalName]);

  const portalRootPath = navItems[0]?.path || '/';

  if (checkingAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-slate-300">
        Checking your library account…
      </div>
    );
  }
  if (!getAccessToken()) {
    return <Navigate to={requiredRole === 'librarian' ? '/login/librarian' : '/login/student'} replace />;
  }
  if (authError) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center">
        <p className="text-sm text-amber-200">Unable to verify your account: {authError}</p>
        <button
          type="button"
          onClick={validateSession}
          className="rounded-xl border border-white/15 px-4 py-2 text-sm text-white hover:bg-white/10"
        >
          Retry
        </button>
      </div>
    );
  }
  if (!account || account.role !== requiredRole) {
    return <Navigate to={requiredRole === 'librarian' ? '/login/librarian' : '/login/student'} replace />;
  }

  return (
    <div className="bg-glass-canvas flex min-h-screen text-slate-100">
      <Sidebar
        portalName={portalName}
        portalBadge={portalBadge}
        navItems={navItems}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((prev) => !prev)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Navbar
          pageTitle={pageTitle}
          portalName={portalName}
          portalRootPath={portalRootPath}
          portalRole={account.name || portalRole}
          switchPortalPath={switchPortalPath}
          switchPortalLabel={switchPortalLabel}
          onOpenMobileSidebar={() => setMobileOpen(true)}
        />

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl space-y-6">
            {/* Subtle backend-integration status bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-cyan-400/20 bg-cyan-500/[0.07] px-4 py-2.5 text-xs text-cyan-100 backdrop-blur-md">
              <div className="flex items-center gap-2">
                <Info className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
                <span>
                  Connected to the library API. Catalog and circulation data
                  shown in supported screens is loaded from the backend.
                </span>
              </div>
            </div>

            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
