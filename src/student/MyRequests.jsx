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

const STATUS_BADGE_MAP = {
  Pending: 'amber',
  Approved: 'teal',
  Rejected: 'rose',
  Cancelled: 'neutral',
};

export function MyRequests() {
  const { requests, refreshRequests, cancelRequest } = useSelectedBook();
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadRequests = useCallback(async () => {
    try {
      await refreshRequests();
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
    { key: 'request_date', label: 'Request Date' },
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
      render: (row) =>
        row.status === 'Pending' ? (
          <Button
            variant="ghost"
            size="sm"
            icon={Trash2}
            onClick={() => handleCancel(row)}
          >
            Cancel
          </Button>
        ) : (
          <span className="text-xs text-slate-500">—</span>
        ),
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
