import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Search, Smartphone } from 'lucide-react';
import { api } from '../lib/api';
import { formatDate, formatStorage } from '../lib/format';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
} from '../components/ui';

export function UsersPage() {
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['admin', 'users', debouncedQuery, page],
    queryFn: () =>
      api.getUsers({
        q: debouncedQuery || undefined,
        page,
        limit: 20,
      }),
  });

  return (
    <div>
      <PageHeader
        title="Users"
        subtitle="Search registered lawyers, check subscription expiry, and manage access"
      />

      <div className="mb-4 max-w-md">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search by name or phone..."
            className="w-full rounded-lg border border-neutral-300 bg-white py-2 pl-9 pr-3 text-sm text-neutral-950 placeholder:text-neutral-400 transition-colors focus:border-neutral-950 focus:outline-none focus:ring-2 focus:ring-neutral-950/15"
          />
        </div>
      </div>

      {isLoading ? (
        <Card>
          <LoadingState label="Loading users..." />
        </Card>
      ) : isError || !data ? (
        <ErrorState
          message={
            error instanceof Error ? error.message : 'Failed to load users'
          }
          onRetry={() => void refetch()}
        />
      ) : data.users.length === 0 ? (
        <Card>
          <EmptyState
            title="No users found"
            description={
              debouncedQuery
                ? `No lawyer accounts match "${debouncedQuery}".`
                : 'Registered lawyer accounts will appear here.'
            }
          />
        </Card>
      ) : (
        <>
          {/* Mobile Card List */}
          <div className="space-y-3 md:hidden">
            {data.users.map((u) => (
              <Link key={u.id} to={`/users/${u.id}`} className="block">
                <Card className="p-4 transition-colors duration-150 hover:border-neutral-400">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-neutral-950">
                        {u.name}
                      </p>
                      <p className="font-mono text-xs text-neutral-500">
                        {u.phone}
                      </p>
                    </div>
                    {u.isBlocked ? (
                      <Badge tone="danger">Blocked</Badge>
                    ) : u.isActive ? (
                      <Badge tone="solid">Active</Badge>
                    ) : (
                      <Badge tone="outline">Expired</Badge>
                    )}
                  </div>
                  <div className="mt-3 flex items-center justify-between text-xs text-neutral-500">
                    <span>Valid until: {formatDate(u.activeUntil)}</span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Smartphone className="h-3.5 w-3.5" />
                      {u.deviceCount}/2
                    </span>
                  </div>
                </Card>
              </Link>
            ))}
          </div>

          {/* Desktop Table */}
          <Card className="hidden overflow-hidden md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-neutral-200 bg-neutral-50 text-xs font-medium text-neutral-500">
                  <tr>
                    <th className="px-4 py-3">Lawyer</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Valid Until</th>
                    <th className="px-4 py-3">Devices</th>
                    <th className="px-4 py-3">Storage</th>
                    <th className="px-4 py-3 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {data.users.map((u) => (
                    <tr
                      key={u.id}
                      className="transition-colors duration-100 hover:bg-neutral-50"
                    >
                      <td className="px-4 py-3">
                        <p className="font-medium text-neutral-950">{u.name}</p>
                        <p className="font-mono text-xs text-neutral-500">
                          {u.phone}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        {u.isBlocked ? (
                          <Badge tone="danger">Blocked</Badge>
                        ) : u.isActive ? (
                          <Badge tone="solid">Active</Badge>
                        ) : (
                          <Badge tone="outline">Expired</Badge>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs tabular-nums text-neutral-700">
                        {formatDate(u.activeUntil)}
                      </td>
                      <td className="px-4 py-3 text-xs tabular-nums text-neutral-700">
                        {u.deviceCount} / 2
                      </td>
                      <td className="px-4 py-3 text-xs tabular-nums text-neutral-700">
                        {formatStorage(u.storageUsed)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Link
                          to={`/users/${u.id}`}
                          className="text-xs font-medium text-neutral-900 underline-offset-2 hover:underline"
                        >
                          Manage →
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {data.pagination.totalPages > 1 && (
            <div className="mt-4 flex items-center justify-between text-xs text-neutral-600">
              <span>
                Page {data.pagination.page} of {data.pagination.totalPages} (
                {data.pagination.total} lawyers)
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
    </div>
  );
}
