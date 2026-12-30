import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ClipboardList, Eye, RefreshCw, XCircle } from 'lucide-react';
import { Card, CardContent, CardHeader } from '../components/ui/Card';
import { Tabs } from '../components/ui/Tabs';
import { DataTable } from '../components/ui/Table';
import { EmptyState } from '../components/ui/EmptyState';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { Badge } from '../components/ui/Badge';
import { useToast } from '../components/ui/useToast';
import { apiRequest } from '../utils/api';

const STATUS_TABS = [
  { id: 'all', label: 'All Requests' },
  { id: 'active', label: 'Active' },
  { id: 'return', label: 'Awaiting Return' },
  { id: 'available', label: 'Available' },
  { id: 'closed', label: 'Closed' },
];

const ACTIVE_STATUSES = [
  'Pending',
  'Notified Borrower',
  'Accepted Return',
  'Awaiting Physical Return',
  'Available for Requester',
];

const STATUS_BADGE_MAP = {
  Pending: 'amber',
  'Notified Borrower': 'amber',
  'Accepted Return': 'teal',
  'Awaiting Physical Return': 'amber',
  'Available for Requester': 'teal',
  Declined: 'rose',
  Fulfilled: 'cyan',
  Cancelled: 'neutral',
  Expired: 'neutral',
};

function dueDateTime(value) {
  return value ? new Date(`${value}T00:00:00`).toLocaleDateString() : '—';
}

export function RequestManagement() {
  const { showToast } = useToast();
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [activeRequest, setActiveRequest] = useState(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [busyIssueId, setBusyIssueId] = useState(null);
  const [busyRequestId, setBusyRequestId] = useState(null);

  const loadRequests = useCallback(async () => {
    try {
      const requestRecords = await apiRequest('/book-requests/');
      setRequests(requestRecords);
      setActiveRequest((current) =>
        current
          ? requestRecords.find((request) => request.id === current.id) || current
          : current,
      );
      setLoadError('');
    } catch (error) {
      setLoadError(error.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  const refreshRequestList = () => {
    setLoading(true);
    setLoadError('');
    loadRequests();
  };

  const filteredRequests = useMemo(() => {
    if (statusFilter === 'all') return requests;
    if (statusFilter === 'active') {
      return requests.filter((request) => ACTIVE_STATUSES.includes(request.status));
    }
    if (statusFilter === 'return') {
      return requests.filter((request) =>
        ['Accepted Return', 'Awaiting Physical Return'].includes(request.status),
      );
    }
    if (statusFilter === 'available') {
      return requests.filter((request) => request.status === 'Available for Requester');
    }
    return requests.filter((request) =>
      ['Declined', 'Fulfilled', 'Cancelled', 'Expired'].includes(request.status),
    );
  }, [requests, statusFilter]);

  const openDetails = (request) => {
    setActiveRequest(request);
    setDetailsOpen(true);
  };

  const confirmPhysicalReturn = async (request, borrower) => {
    setBusyIssueId(borrower.issue_id);
    try {
      await apiRequest(`/book-issues/${borrower.issue_id}/staff-return`, {
        method: 'POST',
      });
      showToast({
        title: 'Physical return confirmed',
        description: `"${request.book_title}" was returned. Request status was refreshed from the library.`,
        tone: 'success',
      });
      await loadRequests();
    } catch (error) {
      showToast({
        title: 'Could not confirm physical return',
        description: error.message,
        tone: 'warning',
      });
    } finally {
      setBusyIssueId(null);
    }
  };

  const closeRequest = async (request, nextStatus) => {
    setBusyRequestId(request.id);
    try {
      const updated = await apiRequest(`/book-requests/${request.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      setRequests((current) =>
        current.map((item) => item.id === updated.id ? updated : item),
      );
      setActiveRequest(updated);
      showToast({
        title: `Request ${nextStatus.toLowerCase()}`,
        description: `Request ${request.id} was updated.`,
        tone: nextStatus === 'Declined' ? 'warning' : 'success',
      });
    } catch (error) {
      showToast({
        title: 'Could not update request',
        description: error.message,
        tone: 'warning',
      });
    } finally {
      setBusyRequestId(null);
    }
  };

  const columns = [
    { key: 'id', label: 'Request ID' },
    {
      key: 'student_name',
      label: 'Requesting Student',
      render: (row) => (
        <div>
          <p className="font-medium text-white">{row.student_name}</p>
          <p className="text-xs text-slate-400">{row.department}</p>
        </div>
      ),
    },
    {
      key: 'book_title',
      label: 'Book',
      render: (row) => (
        <div>
          <p className="font-medium text-white">{row.book_title}</p>
          <p className="text-xs text-slate-400">{row.isbn || 'No ISBN'}</p>
        </div>
      ),
    },
    {
      key: 'borrowers',
      label: 'Current Borrowers · Earliest Due First',
      render: (row) => row.borrowers?.length ? (
        <div className="space-y-1">
          {row.borrowers.slice(0, 2).map((borrower) => (
            <p key={borrower.issue_id} className="text-xs">
              <span className="font-medium text-white">{borrower.borrower_name}</span>
              <span className="text-slate-400">
                {' '}· {borrower.accession_number} · due {dueDateTime(borrower.due_date)}
                {' '}· {borrower.response_status}
              </span>
            </p>
          ))}
          {row.borrowers.length > 2 && (
            <p className="text-[10px] text-slate-500">
              +{row.borrowers.length - 2} more borrower(s)
            </p>
          )}
        </div>
      ) : <span className="text-xs text-slate-500">No active borrower</span>,
    },
    {
      key: 'created_at',
      label: 'Request Date',
      render: (row) => row.created_at
        ? new Date(row.created_at).toLocaleString()
        : dueDateTime(row.request_date),
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => (
        <Badge variant={STATUS_BADGE_MAP[row.status] || 'neutral'}>
          {row.status}
        </Badge>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (row) => (
        <Button
          variant="outline"
          size="sm"
          icon={Eye}
          onClick={() => openDetails(row)}
        >
          Review
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader
          title="Book Requests"
          subtitle="Borrowers are ordered by earliest due date. Only librarians can confirm physical receipt."
          icon={ClipboardList}
          action={
            <Button
              variant="outline"
              size="sm"
              icon={RefreshCw}
              onClick={refreshRequestList}
              disabled={loading}
            >
              {loading ? 'Refreshing…' : 'Refresh'}
            </Button>
          }
        />
        {loadError && (
          <div className="mx-5 mb-4 flex items-center justify-between gap-3 rounded-xl border border-amber-400/25 bg-amber-500/10 p-3 text-xs text-amber-100">
            <span>{loadError}</span>
            <Button variant="outline" size="sm" onClick={refreshRequestList}>
              Retry
            </Button>
          </div>
        )}
        <div className="px-5">
          <Tabs tabs={STATUS_TABS} activeTab={statusFilter} onChange={setStatusFilter} />
        </div>
        <CardContent className="p-0">
          <DataTable
            columns={columns}
            data={filteredRequests}
            emptyState={
              <EmptyState
                icon={ClipboardList}
                title={
                  loading
                    ? 'Loading requests…'
                    : loadError
                      ? 'Could not load requests'
                      : 'No book requests in this view'
                }
                description={
                  loadError ||
                  (loading
                    ? 'Retrieving request and borrower details from the library API.'
                    : 'Student requests and current borrower responses will appear here.')
                }
              />
            }
          />
        </CardContent>
      </Card>

      <Modal
        open={detailsOpen}
        onClose={() => setDetailsOpen(false)}
        title="Book Request Details"
        subtitle="Review borrower responses and confirm only books physically received."
        size="lg"
        footer={
          <div className="flex w-full flex-wrap justify-between gap-2">
            <Button variant="outline" onClick={() => setDetailsOpen(false)}>
              Close
            </Button>
            {activeRequest && ACTIVE_STATUSES.includes(activeRequest.status) && (
              <div className="flex gap-2">
                <Button
                  variant="danger"
                  icon={XCircle}
                  disabled={busyRequestId === activeRequest.id}
                  onClick={() => closeRequest(activeRequest, 'Declined')}
                >
                  Decline Request
                </Button>
                <Button
                  variant="outline"
                  disabled={busyRequestId === activeRequest.id}
                  onClick={() => closeRequest(activeRequest, 'Cancelled')}
                >
                  Cancel
                </Button>
              </div>
            )}
          </div>
        }
      >
        {activeRequest && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-slate-950/60 p-3">
              <div>
                <p className="text-sm font-semibold text-white">{activeRequest.book_title}</p>
                <p className="text-xs text-slate-400">
                  Request #{activeRequest.id} · {activeRequest.student_name} ·{' '}
                  {activeRequest.created_at
                    ? new Date(activeRequest.created_at).toLocaleString()
                    : dueDateTime(activeRequest.request_date)}
                </p>
              </div>
              <Badge variant={STATUS_BADGE_MAP[activeRequest.status] || 'neutral'}>
                {activeRequest.status}
              </Badge>
            </div>
            {activeRequest.note && (
              <p className="rounded-xl border border-white/10 bg-slate-950/40 p-3 text-xs text-slate-300">
                Student message: {activeRequest.note}
              </p>
            )}
            <div className="space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                Current borrowers, earliest due first
              </h3>
              {activeRequest.borrowers?.length ? activeRequest.borrowers.map((borrower) => (
                <div
                  key={borrower.issue_id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-slate-950/50 p-3"
                >
                  <div>
                    <p className="text-sm font-medium text-white">
                      {borrower.borrower_name} · Copy {borrower.accession_number}
                    </p>
                    <p className="text-xs text-slate-400">
                      Due {dueDateTime(borrower.due_date)} · Response: {borrower.response_status}
                    </p>
                    {borrower.message && (
                      <p className="mt-1 text-xs text-slate-300">
                        Message: {borrower.message}
                      </p>
                    )}
                  </div>
                  {borrower.response_status !== 'Returned' && (
                    <Button
                      variant="teal"
                      size="sm"
                      icon={CheckCircle2}
                      disabled={busyIssueId === borrower.issue_id}
                      onClick={() => confirmPhysicalReturn(activeRequest, borrower)}
                    >
                      {busyIssueId === borrower.issue_id
                        ? 'Confirming…'
                        : 'Confirm Physical Return'}
                    </Button>
                  )}
                </div>
              )) : (
                <p className="rounded-xl border border-white/10 p-3 text-sm text-slate-400">
                  No active borrowers for this book.
                </p>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
