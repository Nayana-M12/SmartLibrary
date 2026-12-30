import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardList, RefreshCw, Search, Trash2 } from 'lucide-react';
import { Card, CardContent, CardHeader } from '../components/ui/Card';
import { DataTable } from '../components/ui/Table';
import { EmptyState } from '../components/ui/EmptyState';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { useSelectedBook } from '../navigation/useSelectedBook';
import { useToast } from '../components/ui/useToast';
import { apiRequest } from '../utils/api';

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

export function MyRequests() {
  const {
    requests,
    refreshRequests,
    cancelRequest,
    borrowRequestedCopy,
  } = useSelectedBook();
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyRequestId, setBusyRequestId] = useState(null);
  const [notifications, setNotifications] = useState([]);

  const loadRequests = useCallback(async () => {
    try {
      const [, ownNotifications] = await Promise.all([
        refreshRequests(),
        apiRequest('/notifications/'),
      ]);
      setNotifications(ownNotifications);
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoading(false);
    }
  }, [refreshRequests]);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  const retryLoadRequests = () => {
    setLoading(true);
    setError('');
    loadRequests();
  };

  const handleCancel = async (request) => {
    try {
      await cancelRequest(request.id);
      showToast({
        title: 'Request cancelled',
        description: `Request ${request.id} for "${request.book_title}" was cancelled.`,
        tone: 'success',
      });
    } catch (cancelError) {
      showToast({
        title: 'Could not cancel request',
        description: cancelError.message,
        tone: 'warning',
      });
    }
  };

  const handleBorrow = async (request) => {
    setBusyRequestId(request.id);
    try {
      const issue = await borrowRequestedCopy(request);
      showToast({
        title: 'Book issued',
        description: `"${request.book_title}" is due ${issue.due_date}.`,
        tone: 'success',
      });
    } catch (borrowError) {
      showToast({
        title: 'Could not borrow requested book',
        description: borrowError.message,
        tone: 'warning',
      });
    } finally {
      setBusyRequestId(null);
    }
  };

  const columns = [
    {
      key: 'book_title',
      label: 'Book Title',
      render: (row) => (
        <div>
          <p className="font-medium text-white">{row.book_title}</p>
          {row.note && <p className="text-xs text-slate-400">{row.note}</p>}
        </div>
      ),
    },
    {
      key: 'created_at',
      label: 'Requested',
      render: (row) => row.created_at
        ? new Date(row.created_at).toLocaleString()
        : row.request_date,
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
          key: 'activity',
          label: 'Recent Activity',
          render: (row) => {
            const activity = notifications
              .filter((notification) => notification.request_id === row.id)
              .slice(0, 3);
            return activity.length ? (
              <div className="space-y-1">
                {activity.map((notification) => (
                  <p key={notification.id} className="text-xs text-slate-400">
                    <span className="font-medium text-slate-200">
                      {notification.title}
                    </span>
                    {' · '}
                    {new Date(notification.created_at).toLocaleString()}
                  </p>
                ))}
              </div>
            ) : <span className="text-xs text-slate-500">No updates yet</span>;
          },
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (row) =>
        <div className="flex justify-end gap-2">
          {row.status === 'Available for Requester' && (
            <Button
              variant="teal"
              size="sm"
              disabled={busyRequestId === row.id}
              onClick={() => handleBorrow(row)}
            >
              {busyRequestId === row.id ? 'Borrowing…' : 'Borrow Book'}
            </Button>
          )}
          {[
            'Pending',
            'Notified Borrower',
            'Accepted Return',
            'Awaiting Physical Return',
            'Available for Requester',
          ].includes(row.status) ? (
            <Button
              variant="ghost"
              size="sm"
              icon={Trash2}
              onClick={() => handleCancel(row)}
            >
              Cancel
            </Button>
          ) : null}
        </div>,
    },
  ];

  return (
    <Card>
      <CardHeader
        title="My Book Requests"
        subtitle="Requests are saved to your account and reviewed by library staff"
        icon={ClipboardList}
        action={
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              icon={RefreshCw}
              disabled={loading}
              onClick={retryLoadRequests}
            >
              Refresh
            </Button>
            <Link to="/student/search">
              <Button variant="cyan" size="sm" icon={Search}>
                Find Books to Request
              </Button>
            </Link>
          </div>
        }
      />
      <CardContent className="p-0">
        <DataTable
          columns={columns}
          data={requests}
          emptyState={
            <EmptyState
              icon={ClipboardList}
              title={
                loading
                  ? 'Loading your requests…'
                  : error
                    ? 'Could not load your requests'
                    : 'No book requests recorded'
              }
              description={
                error ||
                (loading
                  ? 'Retrieving request history from the library API.'
                  : 'Requests you submit from Book Search or Book Details will appear here.')
              }
              action={
                error ? (
                  <Button variant="outline" onClick={retryLoadRequests}>
                    Retry
                  </Button>
                ) : (
                  <Link to="/student/search">
                    <Button variant="outline" icon={Search}>
                      Search Catalog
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
