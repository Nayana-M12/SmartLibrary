import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  BookCheck,
  BookOpenCheck,
  Clock,
  Library,
  PieChart,
  Plus,
} from 'lucide-react';
import { Card, CardContent, CardHeader, StatCard } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import { apiRequest } from '../utils/api';
import { getTodayISO } from '../utils/dueDateUtils';

export function LibrarianDashboard() {
  const [stats, setStats] = useState(null);
  const [statsError, setStatsError] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([
      apiRequest('/books/'),
      apiRequest('/book-copies/'),
      apiRequest('/book-issues/'),
      apiRequest('/book-requests/'),
    ])
      .then(([books, copies, issues, requests]) => {
        if (!active) return;
        const today = getTodayISO();
        setStats({
          books: books.length,
          availableCopies: copies.filter((copy) => copy.status === 'Available')
            .length,
          issued: issues.filter((issue) => issue.status === 'Issued').length,
          overdue: issues.filter(
            (issue) => issue.status === 'Issued' && issue.due_date < today,
          ).length,
          pendingRequests: requests.filter((request) =>
            [
              'Pending',
              'Notified Borrower',
              'Accepted Return',
              'Awaiting Physical Return',
              'Available for Requester',
            ].includes(request.status),
          ).length,
          bookRequests: requests,
        });
      })
      .catch((error) => {
        if (active) setStatsError(error.message);
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-6">
      {/* Glass Welcome Hero */}
      <Card className="relative overflow-hidden border-white/15 bg-gradient-to-br from-slate-900/85 via-slate-900/65 to-violet-950/35">
        <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-violet-500/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 left-1/4 h-48 w-48 rounded-full bg-cyan-500/10 blur-3xl" />

        <div className="relative flex flex-col justify-between gap-5 p-6 sm:p-8 lg:flex-row lg:items-center">
          <div className="space-y-2">
            <Badge variant="violet">Librarian Operations Workspace</Badge>
            <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Library Operations &amp; Inventory Control
            </h2>
            <p className="max-w-2xl text-sm leading-relaxed text-slate-300">
              Manage bibliographic records, physical copy placements,
              circulation queues, and multi-floor rack layouts.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <Link to="/librarian/books">
              <Button variant="cyan" size="lg" icon={Plus}>
                Manage Books
              </Button>
            </Link>
          </div>
        </div>
      </Card>

      {/* 5 Glass Metric Cards (no invented numbers) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <Link to="/librarian/books" className="rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400">
          <StatCard
            label="Total Books"
            value={stats ? stats.books : '—'}
            helper={statsError || (stats ? 'Live catalog records' : 'Loading catalog')}
            icon={Library}
            accent="cyan"
          />
        </Link>
        <Link to="/librarian/copies" className="rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400">
          <StatCard
            label="Available Books"
            value={stats ? stats.availableCopies : '—'}
            helper={statsError || (stats ? 'Available physical copies' : 'Loading copies')}
            icon={BookCheck}
            accent="teal"
          />
        </Link>
        <Link to="/librarian/circulation" className="rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400">
          <StatCard
            label="Issued Books"
            value={stats ? stats.issued : '—'}
            helper={statsError || (stats ? 'Active circulation loans' : 'Loading loans')}
            icon={BookOpenCheck}
            accent="violet"
          />
        </Link>
        <Link to="/librarian/requests" className="rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400">
          <StatCard
            label="Pending Requests"
            value={stats ? stats.pendingRequests : '—'}
            helper={statsError || (stats ? 'Awaiting staff review' : 'Loading requests')}
            icon={Clock}
            accent="amber"
          />
        </Link>
        <Link to="/librarian/circulation" className="rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400">
          <StatCard
            label="Overdue Books"
            value={stats ? stats.overdue : '—'}
            helper={statsError || (stats ? 'Active overdue loans' : 'Loading loans')}
            icon={AlertTriangle}
            accent="rose"
          />
        </Link>
      </div>

      <Card>
        <CardHeader
          title="Book Requests"
          subtitle={
            stats
              ? `${stats.pendingRequests} active request(s), prioritized by the earliest borrower due date.`
              : 'Loading current book requests…'
          }
          icon={Clock}
          action={
            <Link to="/librarian/requests">
              <Button variant="outline" size="sm">
                Open Book Requests
              </Button>
            </Link>
          }
        />
        <CardContent>
          {statsError ? (
            <p className="text-sm text-amber-200">{statsError}</p>
          ) : !stats ? (
            <p className="text-sm text-slate-400">Loading requests…</p>
          ) : stats.bookRequests.length === 0 ? (
            <p className="text-sm text-slate-400">No book requests are currently recorded.</p>
          ) : (
            <div className="space-y-2">
              {stats.bookRequests.slice(0, 5).map((request) => {
                const priorityBorrower = request.borrowers?.[0];
                return (
                  <div
                    key={request.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-slate-950/45 px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-white">
                        {request.book_title}
                      </p>
                      <p className="text-xs text-slate-400">
                        {request.student_name}
                        {priorityBorrower
                          ? ` · Priority borrower ${priorityBorrower.borrower_name} · due ${priorityBorrower.due_date}`
                          : ' · No current borrower'}
                      </p>
                    </div>
                    <Badge
                      variant={
                        request.status === 'Available for Requester'
                          ? 'teal'
                          : request.status === 'Declined'
                            ? 'rose'
                            : 'amber'
                      }
                    >
                      {request.status}
                    </Badge>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Analytics Section with Subtle Empty Chart States */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Link to="/librarian/circulation" className="rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400">
        <Card className="h-full transition-colors hover:border-cyan-400/30">
          <CardHeader
            title="Circulation Trends"
            subtitle="Daily issue and return volume across semesters"
            icon={BarChart3}
          />
          <CardContent>
            <div className="relative flex h-64 flex-col items-center justify-center overflow-hidden rounded-xl border border-dashed border-white/10 bg-slate-950/55 p-6">
              {/* Subtle empty grid axes */}
              <svg
                viewBox="0 0 400 180"
                className="pointer-events-none absolute inset-0 h-full w-full opacity-25"
                preserveAspectRatio="none"
              >
                <line x1="28" y1="36" x2="372" y2="36" stroke="#94a3b8" strokeWidth="0.6" />
                <line x1="28" y1="74" x2="372" y2="74" stroke="#94a3b8" strokeWidth="0.6" />
                <line x1="28" y1="112" x2="372" y2="112" stroke="#94a3b8" strokeWidth="0.6" />
                <line x1="28" y1="150" x2="372" y2="150" stroke="#cbd5e1" strokeWidth="0.8" />
                <path
                  d="M28 150 L372 150"
                  stroke="#22d3ee"
                  strokeWidth="1.5"
                  strokeDasharray="5 5"
                />
              </svg>
              <EmptyState
                compact
                icon={BarChart3}
                title="No circulation analytics yet"
                description="Time-series issue and return charts will render once circulation endpoints are connected."
              />
            </div>
          </CardContent>
        </Card>
        </Link>

        <Link to="/librarian/books" className="rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400">
        <Card className="h-full transition-colors hover:border-cyan-400/30">
          <CardHeader
            title="Catalog Distribution by Category"
            subtitle="Holdings breakdown across academic departments"
            icon={PieChart}
          />
          <CardContent>
            <div className="relative flex h-64 flex-col items-center justify-center overflow-hidden rounded-xl border border-dashed border-white/10 bg-slate-950/55 p-6">
              <svg
                viewBox="0 0 200 200"
                className="pointer-events-none absolute h-44 w-44 opacity-20"
              >
                <circle
                  cx="100"
                  cy="100"
                  r="72"
                  fill="none"
                  stroke="#94a3b8"
                  strokeWidth="14"
                  strokeDasharray="6 6"
                />
              </svg>
              <EmptyState
                compact
                icon={PieChart}
                title="No category metrics available"
                description="Department and subject distribution charts will populate once catalog records are synchronized."
              />
            </div>
          </CardContent>
        </Card>
        </Link>
      </div>

      {/* Recent Activity Section (Empty State) */}
      <Card>
        <CardHeader
          title="Recent Library Activity"
          subtitle="Real-time log of book issues, returns, copy updates, and student requests"
          icon={Activity}
          action={
            <Link to="/librarian/circulation">
              <Button variant="outline" size="sm">
                Open Issue &amp; Return
              </Button>
            </Link>
          }
        />
        <CardContent className="p-0">
          <EmptyState
            icon={Activity}
            title="No recent activity recorded"
            description="Activity logs are not mocked. Live circulation and catalog events will appear here once backend event logging is active."
          />
        </CardContent>
      </Card>
    </div>
  );
}
