import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Ban,
  Banknote,
  CheckCircle2,
  Clock,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatBdt } from '../lib/format';
import {
  Button,
  Card,
  ErrorState,
  LoadingState,
  PageHeader,
} from '../components/ui';

export function DashboardPage() {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['admin', 'stats'],
    queryFn: api.getStats,
  });

  if (isLoading) {
    return (
      <div>
        <PageHeader
          title="Dashboard"
          subtitle="Overview of subscriptions, pending bKash approvals, and monthly revenue"
        />
        <Card>
          <LoadingState label="Loading dashboard metrics..." rows={4} />
        </Card>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <ErrorState
        message={error instanceof Error ? error.message : 'Failed to load stats'}
        onRetry={() => void refetch()}
      />
    );
  }

  const statCards = [
    {
      label: 'Total Lawyers',
      value: data.totalUsers.toLocaleString(),
      icon: Users,
      emphasis: false,
    },
    {
      label: 'Active Subscriptions',
      value: data.activeUsers.toLocaleString(),
      icon: UserCheck,
      emphasis: false,
    },
    {
      label: 'Expired',
      value: data.expiredUsers.toLocaleString(),
      icon: Clock,
      emphasis: false,
    },
    {
      label: 'Blocked',
      value: data.blockedUsers.toLocaleString(),
      icon: Ban,
      emphasis: false,
    },
    {
      label: 'Pending Payments',
      value: data.pendingPayments.toLocaleString(),
      icon: CheckCircle2,
      emphasis: data.pendingPayments > 0,
    },
    {
      label: 'Monthly Revenue',
      value: formatBdt(data.monthlyRevenue),
      icon: Banknote,
      emphasis: false,
    },
  ];

  return (
    <div>
      <PageHeader
        title="Dashboard"
        subtitle="Overview of subscriptions, pending bKash approvals, and monthly revenue"
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {statCards.map(({ label, value, icon: Icon, emphasis }) => (
          <Card
            key={label}
            className={`p-5 transition-colors duration-150 ${
              emphasis ? 'border-neutral-950 bg-neutral-950 text-white' : ''
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p
                  className={`text-xs font-medium ${
                    emphasis ? 'text-neutral-400' : 'text-neutral-500'
                  }`}
                >
                  {label}
                </p>
                <p
                  className={`mt-2 text-2xl font-semibold tracking-[-0.02em] tabular-nums ${
                    emphasis ? 'text-white' : 'text-neutral-950'
                  }`}
                >
                  {value}
                </p>
              </div>
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                  emphasis
                    ? 'bg-white/10 text-white'
                    : 'bg-neutral-100 text-neutral-700'
                }`}
              >
                <Icon className="h-4.5 w-4.5" />
              </div>
            </div>
          </Card>
        ))}
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-sm font-semibold text-neutral-950">
                Payment Verification Queue
              </h2>
              <p className="mt-1 text-xs text-neutral-500">
                {data.pendingPayments > 0
                  ? `${data.pendingPayments} bKash payment${data.pendingPayments === 1 ? '' : 's'} waiting for manual verification.`
                  : 'All submitted bKash payments have been reviewed.'}
              </p>
            </div>
            <Link to="/payments">
              <Button size="sm">
                Review payments
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-neutral-100 text-neutral-900">
              <ShieldCheck className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-neutral-950">
                Client Privacy Enforced
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-neutral-500">
                Admin endpoints only expose account status, devices, and payment
                records. Lawyers&apos; cases, clients, hearings, fees, and documents
                are strictly isolated.
              </p>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
