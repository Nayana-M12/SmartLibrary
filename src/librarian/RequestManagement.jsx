import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ClipboardList, Eye, XCircle } from 'lucide-react';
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
  { id: 'pending', label: 'Pending' },
  { id: 'approved', label: 'Approved' },
  { id: 'rejected', label: 'Rejected' },
];

const STATUS_BADGE_MAP = {
  Pending: 'amber',
  Approved: 'teal',
  Rejected: 'rose',
};

export function RequestManagement() {
  const { showToast } = useToast();
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [activeRequest, setActiveRequest] = useState(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadRequests = useCallback(async () => {
    try {
      setRequests(await apiRequest('/book-requests/'));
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
    return requests.filter(
      (req) => req.status.toLowerCase() === statusFilter,
    );
  }, [requests, statusFilter]);

  const openDetails = (req = null) => {
    setActiveRequest(req);
    setDetailsOpen(true);
  };

  const handleAction = async (nextStatus) => {
    if (activeRequest?.id && activeRequest.status === 'Pending') {
      setSaving(true);
      try {
        const updatedRequest = await apiRequest(
          `/book-requests/${activeRequest.id}/status`,
          {
            method: 'PATCH',
            body: JSON.stringify({ status: nextStatus }),
          },
        );
        setRequests((current) =>
          current.map((request) =>
            request.id === updatedRequest.id ? updatedRequest : request,
          ),
        );
        setActiveRequest(updatedRequest);
        setDetailsOpen(false);
        showToast({
          title: `Request ${nextStatus.toLowerCase()}`,
          description: `Request ${updatedRequest.id} has been updated.`,
          tone: nextStatus === 'Approved' ? 'success' : 'warning',
        });
      } catch (error) {
        showToast({
          title: `Could not ${nextStatus.toLowerCase()} request`,
          description: error.message,
          tone: 'warning',
        });
      } finally {
        setSaving(false);
      }
      return;
    }

    if (activeRequest?.id) {
      setDetailsOpen(false);
      showToast({
        title: 'Request already reviewed',
        description: 'Only pending requests can be approved or rejected.',
        tone: 'info',
      });
    }
  };

  const columns = [
    { key: 'id', label: 'Request ID' },
    {
      key: 'student_name',
      label: 'Student',
      render: (row) => (
        <div>
          <p className="font-medium text-white">{row.student_name}</p>
          <p className="text-xs text-slate-400">{row.department}</p>
        </div>
      ),
    },
    {
      key: 'book_title',
      label: 'Book Title',
      render: (row) => (
        <div>
          <p className="font-medium text-white">{row.book_title}</p>
          <p className="text-xs text-slate-400">{row.isbn || 'No ISBN'}</p>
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
          title="Student Request Management"
          subtitle="Review and update reservation requests stored by the library API"
          icon={ClipboardList}
          action={
            <Button variant="outline" size="sm" onClick={refreshRequestList} disabled={loading}>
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
          <Tabs
            tabs={STATUS_TABS}
            activeTab={statusFilter}
            onChange={setStatusFilter}
          />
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
                      : 'No student requests in queue'
                }
                description={
                  loadError ||
                  (loading
                    ? 'Retrieving reservation records from the library API.'
                    : 'Student requests submitted from the portal will appear here.')
                }
              />
            }
          />
        </CardContent>
      </Card>

      {/* Request Details & Approve/Reject Modal */}
      <Modal
        open={detailsOpen}
        onClose={() => setDetailsOpen(false)}
        title="Student Request Details"
        subtitle="Review request details and approve or reject pending reservations"
        size="md"
        footer={
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <Button variant="outline" onClick={() => setDetailsOpen(false)}>
              Close
            </Button>
            <div className="flex items-center gap-2">
              <Button
                variant="danger"
                icon={XCircle}
                disabled={saving || activeRequest?.status !== 'Pending'}
                onClick={() => handleAction('Rejected')}
              >
                Reject
              </Button>
              <Button
                variant="teal"
                icon={CheckCircle2}
                disabled={saving || activeRequest?.status !== 'Pending'}
                onClick={() => handleAction('Approved')}
              >
                Approve
              </Button>
            </div>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between rounded-xl border border-white/10 bg-slate-950/60 px-3.5 py-2.5">
            <span className="text-xs font-medium text-slate-300">
              Current Status
            </span>
            <Badge variant={STATUS_BADGE_MAP[activeRequest?.status] || 'neutral'}>
              {activeRequest?.status || '—'}
            </Badge>
          </div>

          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {[
              { label: 'Request ID', val: activeRequest?.id },
              { label: 'Request Date', val: activeRequest?.request_date },
              {
                label: 'Student Name / ID',
                val: activeRequest
                  ? `${activeRequest.student_name} / ${activeRequest.student_id}`
                  : null,
              },
              { label: 'Department', val: activeRequest?.department },
              { label: 'Requested Book Title', val: activeRequest?.book_title },
              { label: 'ISBN', val: activeRequest?.isbn },
            ].map((field) => (
              <div
                key={field.label}
                className="rounded-xl border border-white/10 bg-slate-950/50 p-3"
              >
                <dt className="text-[11px] font-medium text-slate-400">
                  {field.label}
                </dt>
                <dd className="mt-1 text-xs font-semibold text-white">
                  {field.val || '—'}
                </dd>
              </div>
            ))}
          </dl>

          <div className="rounded-xl border border-white/10 bg-slate-950/50 p-3">
            <p className="text-[11px] font-medium text-slate-400">
              Student Note
            </p>
            <p className="mt-1 text-xs text-slate-300">
              {activeRequest?.note ||
                'No note attached to this request.'}
            </p>
          </div>
        </div>
      </Modal>
    </div>
  );
}
