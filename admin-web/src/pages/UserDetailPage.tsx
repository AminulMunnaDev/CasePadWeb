import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  KeyRound,
  Smartphone,
} from 'lucide-react';
import { api } from '../lib/api';
import {
  formatBdt,
  formatDate,
  formatDateTime,
  formatStorage,
} from '../lib/format';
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

export function UserDetailPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();

  const [showResetPassword, setShowResetPassword] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [showResetDevices, setShowResetDevices] = useState(false);
  const [showBlockConfirm, setShowBlockConfirm] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['admin', 'user', id],
    queryFn: () => api.getUserDetail(id!),
    enabled: Boolean(id),
  });

  const invalidateUser = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin', 'user', id] });
    void queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
    void queryClient.invalidateQueries({ queryKey: ['admin', 'stats'] });
  };

  const blockMutation = useMutation({
    mutationFn: (shouldBlock: boolean) =>
      shouldBlock ? api.blockUser(id!) : api.unblockUser(id!),
    onSuccess: (_res, shouldBlock) => {
      setShowBlockConfirm(false);
      setFeedback({
        type: 'success',
        text: shouldBlock
          ? 'User account has been blocked and active sessions revoked.'
          : 'User account has been unblocked.',
      });
      invalidateUser();
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Action failed',
      });
    },
  });

  const resetPasswordMutation = useMutation({
    mutationFn: (password: string) => api.resetUserPassword(id!, password),
    onSuccess: () => {
      setShowResetPassword(false);
      setNewPassword('');
      setFeedback({
        type: 'success',
        text: 'Password updated and all active sessions revoked.',
      });
      invalidateUser();
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Password reset failed',
      });
    },
  });

  const resetDevicesMutation = useMutation({
    mutationFn: () => api.resetUserDevices(id!),
    onSuccess: (res) => {
      setShowResetDevices(false);
      setFeedback({
        type: 'success',
        text: `Removed ${res.removedDevices} device(s). The lawyer can now log in on up to 2 devices.`,
      });
      invalidateUser();
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Device reset failed',
      });
    },
  });

  if (isLoading) {
    return (
      <Card>
        <LoadingState label="Loading user profile..." rows={4} />
      </Card>
    );
  }

  if (isError || !data) {
    return (
      <ErrorState
        message={error instanceof Error ? error.message : 'Failed to load user'}
        onRetry={() => void refetch()}
      />
    );
  }

  const user = data.user;

  return (
    <div>
      <Link
        to="/users"
        className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-neutral-500 transition-colors hover:text-neutral-950"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to users
      </Link>

      <PageHeader
        title={user.name}
        subtitle={`${user.phone} · Joined ${formatDate(user.createdAt)}`}
        action={
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setFeedback(null);
                setNewPassword('');
                setShowResetPassword(true);
              }}
            >
              <KeyRound className="h-3.5 w-3.5" />
              Reset Password
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setFeedback(null);
                setShowResetDevices(true);
              }}
            >
              <Smartphone className="h-3.5 w-3.5" />
              Reset Devices
            </Button>
            <Button
              size="sm"
              variant={user.isBlocked ? 'primary' : 'danger'}
              onClick={() => {
                setFeedback(null);
                setShowBlockConfirm(true);
              }}
            >
              {user.isBlocked ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Unblock
                </>
              ) : (
                <>
                  <Ban className="h-3.5 w-3.5" />
                  Block
                </>
              )}
            </Button>
          </div>
        }
      />

      {feedback && (
        <div
          className={`mb-4 rounded-lg border px-4 py-3 text-xs ${
            feedback.type === 'success'
              ? 'border-neutral-300 bg-neutral-100 text-neutral-900'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Account Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs text-neutral-500">Account Status</p>
          <div className="mt-2">
            {user.isBlocked ? (
              <Badge tone="danger">Blocked</Badge>
            ) : user.isActive ? (
              <Badge tone="solid">Active</Badge>
            ) : (
              <Badge tone="outline">Expired</Badge>
            )}
          </div>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-neutral-500">Active Until</p>
          <p className="mt-1.5 text-base font-semibold tabular-nums text-neutral-950">
            {formatDate(user.activeUntil)}
          </p>
          <p className="mt-0.5 text-[11px] text-neutral-400">
            Trial: {formatDate(user.trialEndsAt)} · Paid:{' '}
            {formatDate(user.paidUntil)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-neutral-500">Registered Devices</p>
          <p className="mt-1.5 text-base font-semibold tabular-nums text-neutral-950">
            {user.devices.length} / 2
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-neutral-500">Storage Used</p>
          <p className="mt-1.5 text-base font-semibold tabular-nums text-neutral-950">
            {formatStorage(user.storageUsed)} / 500 MB
          </p>
        </Card>
      </div>

      {/* Devices & Payments */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="p-5">
          <h2 className="text-sm font-semibold text-neutral-950">Devices</h2>
          {user.devices.length === 0 ? (
            <p className="mt-3 text-xs text-neutral-500">
              No devices registered.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-neutral-100">
              {user.devices.map((d) => (
                <li key={d.id} className="py-2.5 text-xs">
                  <p className="break-all font-mono font-medium text-neutral-900">
                    {d.installId}
                  </p>
                  <p className="mt-0.5 text-neutral-500">
                    Last seen: {formatDateTime(d.lastSeenAt)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="overflow-hidden lg:col-span-2">
          <div className="border-b border-neutral-200 px-5 py-3.5">
            <h2 className="text-sm font-semibold text-neutral-950">
              Payment History
            </h2>
          </div>
          {user.payments.length === 0 ? (
            <EmptyState
              title="No payments yet"
              description="This lawyer has not submitted any bKash payments."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-neutral-200 bg-neutral-50 font-medium text-neutral-500">
                  <tr>
                    <th className="px-4 py-2.5">TrxID</th>
                    <th className="px-4 py-2.5">Amount</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {user.payments.map((p) => (
                    <tr key={p.id}>
                      <td className="px-4 py-2.5 font-mono font-medium text-neutral-950">
                        {p.trxId}
                      </td>
                      <td className="px-4 py-2.5 tabular-nums text-neutral-800">
                        {formatBdt(p.amount)} ({p.months}m)
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge
                          tone={
                            p.status === 'APPROVED'
                              ? 'solid'
                              : p.status === 'REJECTED'
                                ? 'danger'
                                : 'outline'
                          }
                        >
                          {p.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-2.5 text-neutral-500">
                        {formatDateTime(p.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      {/* Reset Password Modal */}
      <Modal
        open={showResetPassword}
        title="Reset User Password"
        onClose={() =>
          !resetPasswordMutation.isPending && setShowResetPassword(false)
        }
      >
        <div className="space-y-4">
          <p className="text-xs text-neutral-600">
            Set a new temporary password for <strong>{user.name}</strong>. All
            existing sessions will be signed out.
          </p>
          <div>
            <label
              htmlFor="new-password"
              className="mb-1 block text-xs font-medium text-neutral-700"
            >
              New Password (min 6 characters)
            </label>
            <input
              id="new-password"
              type="text"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Enter new password"
              className="w-full rounded-lg border border-neutral-300 px-3 py-2 font-mono text-sm transition-colors focus:border-neutral-950 focus:outline-none focus:ring-2 focus:ring-neutral-950/15"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => setShowResetPassword(false)}
            >
              Cancel
            </Button>
            <Button
              loading={resetPasswordMutation.isPending}
              disabled={newPassword.length < 6}
              onClick={() => resetPasswordMutation.mutate(newPassword)}
            >
              Update Password
            </Button>
          </div>
        </div>
      </Modal>

      {/* Reset Devices Modal */}
      <Modal
        open={showResetDevices}
        title="Reset Registered Devices"
        onClose={() =>
          !resetDevicesMutation.isPending && setShowResetDevices(false)
        }
      >
        <div className="space-y-4">
          <p className="text-xs text-neutral-600">
            This will remove all {user.devices.length} registered device(s) for{' '}
            <strong>{user.name}</strong> and sign them out. They can then log in
            on up to 2 new devices.
          </p>
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => setShowResetDevices(false)}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={resetDevicesMutation.isPending}
              onClick={() => resetDevicesMutation.mutate()}
            >
              Reset Devices
            </Button>
          </div>
        </div>
      </Modal>

      {/* Block / Unblock Modal */}
      <Modal
        open={showBlockConfirm}
        title={user.isBlocked ? 'Unblock Account' : 'Block Account'}
        onClose={() => !blockMutation.isPending && setShowBlockConfirm(false)}
      >
        <div className="space-y-4">
          <p className="text-xs text-neutral-600">
            {user.isBlocked
              ? `Restore API access for ${user.name}?`
              : `Block ${user.name} (${user.phone})? Their active sessions will be revoked immediately.`}
          </p>
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => setShowBlockConfirm(false)}
            >
              Cancel
            </Button>
            <Button
              variant={user.isBlocked ? 'primary' : 'danger'}
              loading={blockMutation.isPending}
              onClick={() => blockMutation.mutate(!user.isBlocked)}
            >
              {user.isBlocked ? 'Unblock Account' : 'Block Account'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
