import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpenCheck, RefreshCw, Search } from 'lucide-react';
import { Card, CardContent, CardHeader } from '../components/ui/Card';
import { DataTable } from '../components/ui/Table';
import { EmptyState } from '../components/ui/EmptyState';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { useToast } from '../components/ui/useToast';
import { apiRequest } from '../utils/api';

export function MyIssuedBooks() {
  const { showToast } = useToast();
  const [issuedBooks, setIssuedBooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyIssueId, setBusyIssueId] = useState(null);

  const loadIssues = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [issues, copies, books] = await Promise.all([
        apiRequest('/book-issues/my'),
        apiRequest('/book-copies/'),
        apiRequest('/books/'),
      ]);
      const copyById = new Map(copies.map((copy) => [copy.id, copy]));
      const bookById = new Map(books.map((book) => [book.id, book]));
      setIssuedBooks(
        issues.map((issue) => {
          const copy = copyById.get(issue.book_copy_id);
          const book = copy ? bookById.get(copy.book_id) : null;
          return {
            ...issue,
            bookTitle: book?.title || `Copy ${issue.book_copy_id}`,
            accessionNumber: copy?.accession_number || '—',
          };
        }),
      );
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadIssues();
  }, [loadIssues]);

  const updateIssue = async (issue, action) => {
    setBusyIssueId(issue.id);
    try {
      await apiRequest(`/book-issues/${issue.id}/${action}`, { method: 'POST' });
      showToast({
        title: action === 'return' ? 'Return notice sent' : 'Loan renewed',
        description:
          action === 'return'
            ? `Please bring "${issue.bookTitle}" to the library desk. A librarian must confirm physical receipt.`
            : `The due date for "${issue.bookTitle}" has been extended.`,
        tone: 'success',
      });
      await loadIssues();
    } catch (actionError) {
      showToast({
        title: action === 'return' ? 'Could not return book' : 'Could not renew loan',
        description: actionError.message,
        tone: 'warning',
      });
    } finally {
      setBusyIssueId(null);
    }
  };

  const columns = [
    { key: 'bookTitle', label: 'Book Title' },
    { key: 'accessionNumber', label: 'Copy' },
    { key: 'issue_date', label: 'Issue Date' },
    { key: 'due_date', label: 'Due Date' },
    {
      key: 'status',
      label: 'Status',
      render: (row) => (
        <Badge variant={row.status === 'Issued' ? 'amber' : 'teal'}>
          {row.status}
        </Badge>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (row) =>
        row.status === 'Issued' ? (
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              icon={RefreshCw}
              disabled={busyIssueId === row.id}
              onClick={() => updateIssue(row, 'renew')}
            >
              Renew
            </Button>
            <Button
              variant="teal"
              size="sm"
              disabled={busyIssueId === row.id}
              onClick={() => updateIssue(row, 'return')}
            >
              Notify Librarian
            </Button>
          </div>
        ) : (
          row.return_date || '—'
        ),
    },
  ];

  return (
    <Card>
      <CardHeader
        title="My Issued Books"
        subtitle="Live loans, due dates, renewals, and return history"
        icon={BookOpenCheck}
        action={
          <Button
            variant="outline"
            size="sm"
            icon={RefreshCw}
            disabled={loading}
            onClick={loadIssues}
          >
            Refresh
          </Button>
        }
      />
      <CardContent className="p-0">
        <DataTable
          columns={columns}
          data={issuedBooks}
          emptyState={
            <EmptyState
              icon={BookOpenCheck}
              title={
                loading
                  ? 'Loading your loans…'
                  : error
                    ? 'Could not load your loans'
                    : 'No issued books to display'
              }
              description={
                error ||
                (loading
                  ? 'Retrieving your circulation records from the library API.'
                  : 'Books you borrow from the catalog will appear here.')
              }
              action={
                error ? (
                  <Button variant="outline" onClick={loadIssues}>
                    Retry
                  </Button>
                ) : (
                  <Link to="/student/search">
                    <Button variant="outline" icon={Search}>
                      Browse Library Catalog
                    </Button>
                  </Link>
                )
              }
            />
          }
        />
      </CardContent>
    </Card>
  );
}
