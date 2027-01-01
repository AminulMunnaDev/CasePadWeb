import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ExternalLink } from 'lucide-react';
import { api } from '../lib/api';
import { formatDateTime } from '../lib/format';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
} from '../components/ui';

const releaseSchema = z.object({
  versionCode: z.coerce.number().int().positive('Must be a positive integer'),
  versionName: z.string().trim().min(1, 'Version name is required').max(50),
  minSupportedCode: z.coerce
    .number()
    .int()
    .positive('Must be a positive integer'),
  apkUrl: z.string().trim().url('Must be a valid HTTPS URL'),
  sha256: z
    .string()
    .trim()
    .regex(/^[a-fA-F0-9]{64}$/, 'Must be a 64-character hex SHA-256 digest'),
  notes: z.string().max(5000).optional(),
});

type ReleaseFormValues = z.infer<typeof releaseSchema>;

export function ReleasesPage() {
  const queryClient = useQueryClient();
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['admin', 'releases'],
    queryFn: api.getReleases,
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ReleaseFormValues>({
    resolver: zodResolver(releaseSchema) as never,
    defaultValues: {
      minSupportedCode: 1,
    },
  });

  const createMutation = useMutation({
    mutationFn: (values: ReleaseFormValues) =>
      api.createRelease({
        ...values,
        notes: values.notes?.trim() || undefined,
      }),
    onSuccess: (res) => {
      setFeedback({
        type: 'success',
        text: `Published release v${res.release.versionName} (code ${res.release.versionCode}).`,
      });
      reset({ minSupportedCode: res.release.minSupportedCode });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'releases'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error ? err.message : 'Failed to publish APK release',
      });
    },
  });

  return (
    <div>
      <PageHeader
        title="App Releases"
        subtitle="Publish Android APK updates with SHA-256 verification checksums"
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <Card className="p-5 lg:col-span-2">
          <h2 className="text-sm font-semibold text-neutral-950">
            Publish New Release
          </h2>
          <p className="mt-1 text-xs text-neutral-500">
            The Android app checks <code>/api/v1/app/version</code> and verifies
            the downloaded APK against SHA-256 before installing.
          </p>

          {feedback && (
            <div
              className={`mt-4 rounded-lg border px-3 py-2 text-xs ${
                feedback.type === 'success'
                  ? 'border-neutral-300 bg-neutral-100 text-neutral-900'
                  : 'border-red-200 bg-red-50 text-red-700'
              }`}
            >
              {feedback.text}
            </div>
          )}

          <form
            onSubmit={handleSubmit((v) => {
              setFeedback(null);
              createMutation.mutate(v);
            })}
            className="mt-4 space-y-3.5"
          >
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-neutral-700">
                  Version Code *
                </label>
                <input
                  type="number"
                  placeholder="2"
                  className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm tabular-nums transition-colors focus:border-neutral-950 focus:outline-none focus:ring-2 focus:ring-neutral-950/15"
                  {...register('versionCode')}
                />
                {errors.versionCode && (
                  <p className="mt-1 text-xs text-red-600">
                    {errors.versionCode.message}
                  </p>
                )}
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-neutral-700">
                  Version Name *
                </label>
                <input
                  type="text"
                  placeholder="1.0.1"
                  className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm transition-colors focus:border-neutral-950 focus:outline-none focus:ring-2 focus:ring-neutral-950/15"
                  {...register('versionName')}
                />
                {errors.versionName && (
                  <p className="mt-1 text-xs text-red-600">
                    {errors.versionName.message}
                  </p>
                )}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-neutral-700">
                Minimum Supported Code *
              </label>
              <input
                type="number"
                className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm tabular-nums transition-colors focus:border-neutral-950 focus:outline-none focus:ring-2 focus:ring-neutral-950/15"
                {...register('minSupportedCode')}
              />
              {errors.minSupportedCode && (
                <p className="mt-1 text-xs text-red-600">
                  {errors.minSupportedCode.message}
                </p>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-neutral-700">
                APK Download URL *
              </label>
              <input
                type="url"
                placeholder="https://downloads.example.com/casepad-1.0.1.apk"
                className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm transition-colors focus:border-neutral-950 focus:outline-none focus:ring-2 focus:ring-neutral-950/15"
                {...register('apkUrl')}
              />
              {errors.apkUrl && (
                <p className="mt-1 text-xs text-red-600">
                  {errors.apkUrl.message}
                </p>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-neutral-700">
                SHA-256 Checksum (64 hex chars) *
              </label>
              <input
                type="text"
                placeholder="e3b0c44298fc1c149afbf4c8996fb924..."
                className="w-full rounded-lg border border-neutral-300 px-3 py-2 font-mono text-xs transition-colors focus:border-neutral-950 focus:outline-none focus:ring-2 focus:ring-neutral-950/15"
                {...register('sha256')}
              />
              {errors.sha256 && (
                <p className="mt-1 text-xs text-red-600">
                  {errors.sha256.message}
                </p>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-neutral-700">
                Release Notes
              </label>
              <textarea
                rows={3}
                placeholder="Bug fixes and sync improvements..."
                className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm transition-colors focus:border-neutral-950 focus:outline-none focus:ring-2 focus:ring-neutral-950/15"
                {...register('notes')}
              />
            </div>

            <Button
              type="submit"
              loading={createMutation.isPending}
              className="w-full"
            >
              Publish Release
            </Button>
          </form>
        </Card>

        <Card className="overflow-hidden lg:col-span-3">
          <div className="border-b border-neutral-200 px-5 py-3.5">
            <h2 className="text-sm font-semibold text-neutral-950">
              Release History
            </h2>
          </div>

          {isLoading ? (
            <LoadingState label="Loading releases..." rows={3} />
          ) : isError || !data ? (
            <div className="p-4">
              <ErrorState
                message={
                  error instanceof Error
                    ? error.message
                    : 'Failed to load releases'
                }
                onRetry={() => void refetch()}
              />
            </div>
          ) : data.releases.length === 0 ? (
            <EmptyState
              title="No releases published yet"
              description="Publish your first Android APK release using the form."
            />
          ) : (
            <ul className="divide-y divide-neutral-100">
              {data.releases.map((r, idx) => (
                <li key={r.versionCode} className="p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-neutral-950">
                        v{r.versionName}
                      </span>
                      <Badge tone="neutral">code {r.versionCode}</Badge>
                      {idx === 0 && <Badge tone="solid">Latest</Badge>}
                    </div>
                    <span className="text-xs text-neutral-500">
                      {formatDateTime(r.createdAt)}
                    </span>
                  </div>

                  <p className="mt-1.5 text-xs text-neutral-500">
                    Min supported code: {r.minSupportedCode}
                  </p>

                  {r.notes && (
                    <p className="mt-2 whitespace-pre-line text-xs text-neutral-700">
                      {r.notes}
                    </p>
                  )}

                  <div className="mt-3 space-y-1 rounded-lg bg-neutral-50 p-2.5 text-[11px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-neutral-500">APK</span>
                      <a
                        href={r.apkUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 truncate font-mono text-neutral-900 underline-offset-2 hover:underline"
                      >
                        {r.apkUrl}
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </a>
                    </div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="shrink-0 text-neutral-500">SHA-256</span>
                      <span className="break-all font-mono text-neutral-700">
                        {r.sha256}
                      </span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
