import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  BookCheck,
  BookOpen,
  BookOpenCheck,
  CalendarClock,
  Compass,
  Library,
  MapPin,
  Navigation,
  Search,
} from 'lucide-react';
import { Card, CardContent, CardHeader, StatCard } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { SearchBar } from '../components/ui/SearchBar';
import { Badge } from '../components/ui/Badge';
import { useSelectedBook } from '../navigation/useSelectedBook';
import { useToast } from '../components/ui/useToast';
import { getDueStatus } from '../utils/dueDateUtils';
import { apiRequest } from '../utils/api';

export function StudentDashboard() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { books, catalogLoading, catalogError, selectBook } = useSelectedBook();
  const [quickQuery, setQuickQuery] = useState('');
  const [activeLoans, setActiveLoans] = useState([]);
  const [loansError, setLoansError] = useState('');
  const [loansLoading, setLoansLoading] = useState(true);

  const loadLoans = useCallback(async () => {
    setLoansError('');
    try {
      const [issues, copies, catalog] = await Promise.all([
        apiRequest('/book-issues/my'),
        apiRequest('/book-copies/'),
        apiRequest('/books/'),
      ]);
      const copyById = new Map(copies.map((copy) => [copy.id, copy]));
      const bookById = new Map(catalog.map((book) => [book.id, book]));
      setActiveLoans(
        issues
          .filter((issue) => issue.status === 'Issued')
          .map((issue) => {
            const copy = copyById.get(issue.book_copy_id);
            return {
              ...issue,
              title: bookById.get(copy?.book_id)?.title || 'Unknown book',
              dueStatus: getDueStatus(issue.due_date),
            };
          }),
      );
    } catch (error) {
      setLoansError(error.message);
    } finally {
      setLoansLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLoans();
  }, [loadLoans]);

  const overdueCount = useMemo(
    () => activeLoans.filter((loan) => loan.dueStatus?.isOverdue).length,
    [activeLoans],
  );
  const availableCount = books.filter(
    (book) => book.availability === 'Available',
  ).length;

  const handleQuickSearch = (value) => {
    const trimmed = (value || '').trim();
    navigate(
      trimmed
        ? `/student/search?q=${encodeURIComponent(trimmed)}`
        : '/student/search',
    );
  };

  const openNavigation = (book) => {
    if (!book.floor || !book.rack) {
      showToast({
        title: 'Location unavailable',
        description: 'This book has no registered floor and rack location.',
        tone: 'warning',
      });
      return;
    }
    selectBook(book);
    navigate('/student/navigation', { state: { book } });
  };

  return (
    <div className="space-y-6">
      <Card className="relative overflow-hidden border-white/15 bg-gradient-to-br from-slate-900/80 via-slate-900/65 to-cyan-950/35">
        <div className="relative flex flex-col justify-between gap-6 p-6 sm:p-8 lg:flex-row lg:items-center">
          <div className="space-y-2.5">
            <Badge variant="cyan">University Student Workspace</Badge>
            <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Welcome to Smart Library
            </h2>
            <p className="max-w-2xl text-sm leading-relaxed text-slate-300">
              Search the live catalog, borrow available copies, manage your
              loans, and navigate to registered shelves.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link to="/student/search">
              <Button variant="cyan" size="lg" icon={Search}>
                Search Catalog
              </Button>
            </Link>
            <Link to="/student/navigation">
              <Button variant="outline" size="lg" icon={Compass}>
                Indoor Map
              </Button>
            </Link>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Catalog Titles"
          value={catalogLoading ? '—' : books.length}
          helper={catalogError || 'Live catalog records'}
          icon={Library}
          accent="cyan"
        />
        <StatCard
          label="Available Titles"
          value={catalogLoading ? '—' : availableCount}
          helper="At least one copy is available"
          icon={BookCheck}
          accent="teal"
        />
        <StatCard
          label="My Active Loans"
          value={loansLoading ? '—' : activeLoans.length}
          helper={loansError || 'Current borrowing records'}
          icon={BookOpenCheck}
          accent="violet"
        />
        <StatCard
          label="Overdue Loans"
          value={loansLoading ? '—' : overdueCount}
          helper="Based on your active loan due dates"
          icon={CalendarClock}
          accent="rose"
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader
            title="Quick Catalog Search"
            subtitle="Find a book by title, author, ISBN, or category"
            icon={Search}
          />
          <CardContent className="space-y-4">
            <SearchBar
              value={quickQuery}
              onChange={setQuickQuery}
              onSearch={handleQuickSearch}
              onClear={() => setQuickQuery('')}
              placeholder="Enter title, author, ISBN, or category..."
            />
            <p className="text-xs text-slate-400">
              Search results include live availability and registered shelf
              coordinates.
            </p>
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader
            title="My Active Loans"
            subtitle="Live issue records and due dates"
            icon={BookOpenCheck}
            action={
              <Link to="/student/issued">
                <Button variant="outline" size="sm">
                  View Loans
                </Button>
              </Link>
            }
          />
          <CardContent className="space-y-2.5">
            {loansError ? (
              <EmptyState
                compact
                icon={BookOpenCheck}
                title="Could not load loans"
                description={loansError}
                action={
                  <Button variant="outline" size="sm" onClick={loadLoans}>
                    Retry
                  </Button>
                }
              />
            ) : activeLoans.length === 0 ? (
              <EmptyState
                compact
                icon={BookOpenCheck}
                title={loansLoading ? 'Loading loans…' : 'No active loans'}
                description="Books you borrow from the live catalog will appear here."
              />
            ) : (
              activeLoans.slice(0, 4).map((loan) => (
                <div
                  key={loan.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-slate-950/55 px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-white">
                      {loan.title}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      Due {loan.due_date}
                    </p>
                  </div>
                  {loan.dueStatus && (
                    <Badge variant={loan.dueStatus.isOverdue ? 'rose' : 'amber'}>
                      {loan.dueStatus.label}
                    </Badge>
                  )}
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader
          title="Live Catalog"
          subtitle="Browse real titles and navigate to their registered shelf locations"
          icon={BookOpen}
          action={
            <Link to="/student/search">
              <Button variant="outline" size="sm">
                View All ({books.length})
              </Button>
            </Link>
          }
        />
        <CardContent className="space-y-2.5">
          {catalogError ? (
            <EmptyState
              icon={BookOpen}
              title="Catalog unavailable"
              description={catalogError}
            />
          ) : books.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              title={catalogLoading ? 'Loading catalog…' : 'No catalog titles'}
              description="Catalog records will appear here when available from the library API."
            />
          ) : (
            books.slice(0, 4).map((book) => (
              <div
                key={book.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-slate-950/55 px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-white">
                    {book.title}
                  </p>
                  <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-400">
                    <MapPin className="h-3 w-3 text-cyan-400" />
                    {book.floor || 'No floor'} ·{' '}
                    {book.rack ? `Rack ${book.rack}` : 'No rack'} ·{' '}
                    {book.shelf ? `Shelf ${book.shelf}` : 'No shelf'}
                  </p>
                </div>
                <Button
                  variant="cyan"
                  size="sm"
                  icon={Navigation}
                  onClick={() => openNavigation(book)}
                >
                  Find This Book
                </Button>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
