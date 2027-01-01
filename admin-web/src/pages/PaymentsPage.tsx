import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { api } from '../lib/api';
import { formatBdt, formatDateTime } from '../lib/format';
import type { AdminPayment, PaymentStatus } from '../lib/types';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  Modal,
  PageHeader,
} from '../components/ui';

const STATUS_TABS: Array<{ label: string; value: PaymentStatus | 'ALL' }> = [
  { label: 'Pending', value: 'PENDING' },
  { label: 'Approved', value: 'APPROVED' },
  { label: 'Rejected', value: 'REJECTED' },
  { label: 'All', value: 'ALL' },
];

function statusTone(status: PaymentStatus) {
  if (status === 'APPROVED') return 'solid';
  if (status === 'REJECTED') return 'danger';
  return 'outline';
}

export function PaymentsPage() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<PaymentStatus | 'ALL'>(
    'PENDING'
  );
  const [page, setPage] = useState(1);

  const [approveTarget, setApproveTarget] = useState<AdminPayment | null>(null);
  const [approveNote, setApproveNote] = useState('');

  const [rejectTarget, setRejectTarget] = useState<AdminPayment | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['admin', 'payments', statusFilter, page],
    queryFn: () =>
      api.getPayments({
        status: statusFilter === 'ALL' ? undefined : statusFilter,
        page,
        limit: 20,
      }),
  });

  const approveMutation = useMutation({
    mutationFn: ({ id, note }: { id: string; note?: string }) =>
      api.approvePayment(id, note),
    onSuccess: () => {
      setApproveTarget(null);
      setApproveNote('');
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'payments'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'stats'] });
    },
    onError: (err) => {
      setActionError(
        err instanceof Error ? err.message : 'Failed to approve payment'
      );
    },
  });

  const rejectMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      api.rejectPayment(id, reason),
    onSuccess: () => {
      setRejectTarget(null);
      setRejectReason('');
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'payments'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'stats'] });
    },
    onError: (err) => {
      setActionError(
        err instanceof Error ? err.message : 'Failed to reject payment'
      );
    },
  });

  return (
    <div>
      <PageHeader
        title="Payments"
        subtitle="Verify bKash TrxIDs against your statement before approving subscriptions"
      />

      {/* Filter Tabs */}
      <div className="mb-4 flex flex-wrap gap-1.5">
        {STATUS_TABS.map((tab) => {
          const active = statusFilter === tab.value;
          return (
            <button
              key={tab.value}
              type="button"
              onClick={() => {
                setStatusFilter(tab.value);
                setPage(1);
              }}
              className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-medium transition-all duration-150 ${
                active
                  ? 'bg-neutral-950 text-white'
                  : 'border border-neutral-200 bg-white text-neutral-600 hover:border-neutral-300 hover:text-neutral-950'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {isLoading ? (
        <Card>
          <LoadingState label="Loading payments..." />
        </Card>
      ) : isError || !data ? (
        <ErrorState
          message={
            error instanceof Error ? error.message : 'Failed to load payments'
          }
          onRetry={() => void refetch()}
        />
      ) : data.payments.length === 0 ? (
        <Card>
          <EmptyState
            title={`No ${statusFilter === 'ALL' ? '' : statusFilter.toLowerCase() + ' '}payments found`}
            description="Submitted bKash transactions will appear here for review."
          />
        </Card>
      ) : (
        <>
          {/* Mobile Card List */}
          <div className="space-y-3 md:hidden">
            {data.payments.map((p) => (
              <Card key={p.id} className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Link
                      to={`/users/${p.user.id}`}
                      className="text-sm font-semibold text-neutral-950 hover:underline"
                    >
                      {p.user.name}
                    </Link>
                    <p className="font-mono text-xs text-neutral-500">
                      {p.user.phone}
                    </p>
                  </div>
                  <Badge tone={statusTone(p.status)}>{p.status}</Badge>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg bg-neutral-50 p-3 text-xs">
                  <div>
                    <p className="text-neutral-500">TrxID</p>
                    <p className="mt-0.5 font-mono font-semibold text-neutral-950">
                      {p.trxId}
                    </p>
                  </div>
                  <div>
                    <p className="text-neutral-500">Amount</p>
                    <p className="mt-0.5 font-semibold tabular-nums text-neutral-950">
                      {formatBdt(p.amount)} ({p.months}m)
                    </p>
                  </div>
                  <div>
                    <p className="text-neutral-500">Sender bKash</p>
                    <p className="mt-0.5 font-mono text-neutral-800">
                      {p.senderPhone}
                    </p>
                  </div>
                  <div>
                    <p className="text-neutral-500">Submitted</p>
                    <p className="mt-0.5 text-neutral-800">
                      {formatDateTime(p.createdAt)}
                    </p>
                  </div>
                </div>

                {p.reviewNote && (
                  <p className="mt-2.5 text-xs text-neutral-500">
                    Note: {p.reviewNote}
                  </p>
                )}

                {p.status === 'PENDING' && (
                  <div className="mt-3 flex gap-2">
                    <Button
                      size="sm"
                      className="flex-1"
                      onClick={() => {
                        setActionError(null);
                        setApproveNote('');
                        setApproveTarget(p);
                      }}
                    >
                      <Check className="h-3.5 w-3.5" />
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      className="flex-1 text-red-700 hover:bg-red-50 hover:border-red-200"
                      onClick={() => {
                        setActionError(null);
                        setRejectReason('');
                        setRejectTarget(p);
                      }}
                    >
                      <X className="h-3.5 w-3.5" />
                      Reject
                    </Button>
                  </div>
                )}
              </Card>
            ))}
          </div>

          {/* Desktop Table */}
          <Card className="hidden overflow-hidden md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-neutral-200 bg-neutral-50 text-xs font-medium text-neutral-500">
                  <tr>
                    <th className="px-4 py-3">Lawyer</th>
                    <th className="px-4 py-3">TrxID &amp; Sender</th>
                    <th className="px-4 py-3">Plan</th>
                    <th className="px-4 py-3">Submitted</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {data.payments.map((p) => (
                    <tr
                      key={p.id}
                      className="transition-colors duration-100 hover:bg-neutral-50"
                    >
                      <td className="px-4 py-3">
                        <Link
                          to={`/users/${p.user.id}`}
                          className="font-medium text-neutral-950 underline-offset-2 hover:underline"
                        >
                          {p.user.name}
                        </Link>
                        <p className="font-mono text-xs text-neutral-500">
                          {p.user.phone}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-mono text-xs font-semibold text-neutral-950">
                          {p.trxId}
                        </p>
                        <p className="font-mono text-xs text-neutral-500">
                          From: {p.senderPhone}
                        </p>
                      </td>
                      <td className="px-4 py-3 tabular-nums">
                        <p className="font-medium text-neutral-950">
                          {formatBdt(p.amount)}
                        </p>
                        <p className="text-xs text-neutral-500">
                          {p.months} {p.months === 1 ? 'month' : 'months'}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs text-neutral-600">
                        {formatDateTime(p.createdAt)}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={statusTone(p.status)}>{p.status}</Badge>
                        {p.reviewNote && (
                          <p
                            className="mt-1 max-w-[180px] truncate text-xs text-neutral-500"
                            title={p.reviewNote}
                          >
                            {p.reviewNote}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {p.status === 'PENDING' ? (
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              size="sm"
                              onClick={() => {
                                setActionError(null);
                                setApproveNote('');
                                setApproveTarget(p);
                              }}
                            >
                              Approve
                            </Button>
                            <Button
                              size="sm"
                              variant="secondary"
                              className="text-red-700 hover:bg-red-50 hover:border-red-200"
                              onClick={() => {
                                setActionError(null);
                                setRejectReason('');
                                setRejectTarget(p);
                              }}
                            >
                              Reject
                            </Button>
                          </div>
                        ) : (
                          <span className="text-xs text-neutral-400">
                            {p.reviewedAt ? formatDateTime(p.reviewedAt) : '—'}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Pagination */}
          {data.pagination.totalPages > 1 && (
            <div className="mt-4 flex items-center justify-between text-xs text-neutral-600">
              <span>
                Page {data.pagination.page} of {data.pagination.totalPages} (
                {data.pagination.total} total)
              </span>
              <div className="flex gap-1.5">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Prev
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={page >= data.pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Approve Confirmation Modal */}
      <Modal
        open={Boolean(approveTarget)}
        title="Confirm Payment Approval"
        onClose={() => !approveMutation.isPending && setApproveTarget(null)}
      >
        {approveTarget && (
          <div className="space-y-4">
            <p className="text-xs text-neutral-600">
              Confirm that you have verified this bKash transaction in your
              statement. Approving will extend the user&apos;s subscription by{' '}
              <strong className="text-neutral-950">
                {approveTarget.months}{' '}
                {approveTarget.months === 1 ? 'month' : 'months'}
              </strong>
              .
            </p>

            <div className="space-y-1.5 rounded-lg border border-neutral-200 bg-neutral-50 p-3 text-xs">
              <div className="flex justify-between">
                <span className="text-neutral-500">Lawyer</span>
                <span className="font-medium text-neutral-950">
                  {approveTarget.user.name} ({approveTarget.user.phone})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-500">TrxID</span>
                <span className="font-mono font-semibold text-neutral-950">
                  {approveTarget.trxId}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-500">Sender bKash</span>
                <span className="font-mono text-neutral-950">
                  {approveTarget.senderPhone}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-500">Amount</span>
                <span className="font-semibold tabular-nums text-neutral-950">
                  {formatBdt(approveTarget.amount)}
                </span>
              </div>
            </div>

            <div>
              <label
                htmlFor="approve-note"
                className="mb-1 block text-xs font-medium text-neutral-700"
              >
                Optional Note
              </label>
              <input
                id="approve-note"
                type="text"
                value={approveNote}
                onChange={(e) => setApproveNote(e.target.value)}
                placeholder="e.g. Verified in bKash app"
                className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm transition-colors focus:border-neutral-950 focus:outline-none focus:ring-2 focus:ring-neutral-950/15"
              />
            </div>

            {actionError && (
              <p className="text-xs text-red-600">{actionError}</p>
            )}

            <div className="flex justify-end gap-2">
              <Button
                variant="secondary"
                disabled={approveMutation.isPending}
                onClick={() => setApproveTarget(null)}
              >
                Cancel
              </Button>
              <Button
                loading={approveMutation.isPending}
                onClick={() =>
                  approveMutation.mutate({
                    id: approveTarget.id,
                    note: approveNote.trim() || undefined,
                  })
                }
              >
                Confirm &amp; Approve
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Reject Modal */}
      <Modal
        open={Boolean(rejectTarget)}
        title="Reject Payment"
        onClose={() => !rejectMutation.isPending && setRejectTarget(null)}
      >
        {rejectTarget && (
          <div className="space-y-4">
            <p className="text-xs text-neutral-600">
              Rejecting TrxID{' '}
              <span className="font-mono font-semibold text-neutral-950">
                {rejectTarget.trxId}
              </span>{' '}
              from {rejectTarget.user.name}.
            </p>

            <div>
              <label
                htmlFor="reject-reason"
                className="mb-1 block text-xs font-medium text-neutral-700"
              >
                Reason for rejection *
              </label>
              <textarea
                id="reject-reason"
                rows={3}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="e.g. TrxID not found in bKash statement or amount mismatch"
                className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm transition-colors focus:border-neutral-950 focus:outline-none focus:ring-2 focus:ring-neutral-950/15"
              />
            </div>

            {actionError && (
              <p className="text-xs text-red-600">{actionError}</p>
            )}

            <div className="flex justify-end gap-2">
              <Button
                variant="secondary"
                disabled={rejectMutation.isPending}
                onClick={() => setRejectTarget(null)}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                loading={rejectMutation.isPending}
                disabled={!rejectReason.trim()}
                onClick={() =>
                  rejectMutation.mutate({
                    id: rejectTarget.id,
                    reason: rejectReason.trim(),
                  })
                }
              >
                Reject Payment
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
