import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, History, RefreshCw, Repeat } from 'lucide-react';
import { Card, CardContent, CardHeader } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { DataTable } from '../components/ui/Table';
import { EmptyState } from '../components/ui/EmptyState';
import { Badge } from '../components/ui/Badge';
import { Select } from '../components/ui/FormField';
import { apiRequest } from '../utils/api';
import { getTodayISO } from '../utils/dueDateUtils';
import { useToast } from '../components/ui/useToast';

export function IssueReturnManagement() {
  const { showToast } = useToast();
  const [issues, setIssues] = useState([]);
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyIssueId, setBusyIssueId] = useState(null);

  const loadIssues = useCallback(async () => {
    try {
      const [issueRecords, copies, books] = await Promise.all([
        apiRequest('/book-issues/'),
        apiRequest('/book-copies/'),
        apiRequest('/books/'),
      ]);
      const copyById = new Map(copies.map((copy) => [copy.id, copy]));
      const bookById = new Map(books.map((book) => [book.id, book]));
      setIssues(
        issueRecords.map((issue) => {
          const copy = copyById.get(issue.book_copy_id);
          const book = copy ? bookById.get(copy.book_id) : null;
          return {
            ...issue,
            bookTitle: book?.title || `Copy ${issue.book_copy_id}`,
            accessionNumber: copy?.accession_number || '—',
            overdue:
              issue.status === 'Issued' && issue.due_date < getTodayISO(),
          };
        }),
      );
      setError('');
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadIssues();
  }, [loadIssues]);

  const returnIssue = async (issue) => {
    setBusyIssueId(issue.id);
    try {
      await apiRequest(`/book-issues/${issue.id}/staff-return`, {
        method: 'POST',
      });
      showToast({
        title: 'Copy returned',
        description: `"${issue.bookTitle}" (${issue.accessionNumber}) is available again.`,
        tone: 'success',
      });
      await loadIssues();
    } catch (returnError) {
      showToast({
        title: 'Could not process return',
        description: returnError.message,
        tone: 'warning',
      });
    } finally {
      setBusyIssueId(null);
    }
  };

  const filteredIssues = useMemo(
    () =>
      issues.filter((issue) => {
        if (filter === 'active') return issue.status === 'Issued';
        if (filter === 'overdue') return issue.overdue;
        if (filter === 'returned') return issue.status === 'Returned';
        return true;
      }),
    [issues, filter],
  );

  const columns = [
    { key: 'id', label: 'Issue ID' },
    { key: 'bookTitle', label: 'Book Title' },
    { key: 'accessionNumber', label: 'Copy' },
    { key: 'student_id', label: 'Student ID' },
    { key: 'issue_date', label: 'Issue Date' },
    { key: 'due_date', label: 'Due Date' },
    {
      key: 'status',
      label: 'Status',
      render: (issue) => (
        <Badge
          variant={
            issue.overdue ? 'rose' : issue.status === 'Issued' ? 'amber' : 'teal'
          }
        >
          {issue.overdue ? 'Overdue' : issue.status}
        </Badge>
      ),
    },
    { key: 'return_date', label: 'Return Date' },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (issue) =>
        issue.status === 'Issued' ? (
          <Button
            variant="teal"
            size="sm"
            disabled={busyIssueId === issue.id}
            onClick={() => returnIssue(issue)}
          >
            {busyIssueId === issue.id ? 'Returning…' : 'Process return'}
          </Button>
        ) : (
          '—'
        ),
    },
  ];

  return (
    <Card>
      <CardHeader
        title="Circulation Records"
        subtitle="Live issue history, active loans, and overdue status"
        icon={Repeat}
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
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <AlertCircle className="h-4 w-4 text-cyan-400" />
            <span>Librarians can process active returns. Issue dates and due dates come from the backend.</span>
          </div>
          <Select
            aria-label="Filter circulation records"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            className="w-48"
          >
            <option value="all">All Records</option>
            <option value="active">Active Issues</option>
            <option value="overdue">Overdue Only</option>
            <option value="returned">Returned</option>
          </Select>
        </div>
        {error && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-400/25 bg-amber-500/10 p-3 text-xs text-amber-100">
            <span>{error}</span>
            <Button variant="outline" size="sm" onClick={loadIssues}>
              Retry
            </Button>
          </div>
        )}
        <DataTable
          columns={columns}
          data={filteredIssues}
          emptyState={
            <EmptyState
              icon={History}
              title={
                loading
                  ? 'Loading circulation records…'
                  : error
                    ? 'Circulation data unavailable'
                    : 'No circulation records'
              }
              description={
                error ||
                (loading
                  ? 'Retrieving issue history from the library API.'
                  : 'Loan issues and returns will appear here.')
              }
              action={
                error ? (
                  <Button variant="outline" onClick={loadIssues}>
                    Retry
                  </Button>
                ) : null
              }
            />
          }
        />
      </CardContent>
    </Card>
  );
}
