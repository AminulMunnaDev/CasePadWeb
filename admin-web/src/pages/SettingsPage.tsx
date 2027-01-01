import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { api } from '../lib/api';
import { formatBdt } from '../lib/format';
import type { Plan } from '../lib/types';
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

export function SettingsPage() {
  const queryClient = useQueryClient();

  const [bkashInput, setBkashInput] = useState('');
  const [bkashFeedback, setBkashFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<Plan | null>(null);
  const [planMonths, setPlanMonths] = useState('1');
  const [planPrice, setPlanPrice] = useState('50');
  const [planActive, setPlanActive] = useState(true);
  const [planError, setPlanError] = useState<string | null>(null);

  const settingsQuery = useQuery({
    queryKey: ['admin', 'settings'],
    queryFn: api.getSettings,
  });

  const plansQuery = useQuery({
    queryKey: ['admin', 'plans'],
    queryFn: api.getPlans,
  });

  useEffect(() => {
    if (settingsQuery.data?.bkashNumber !== undefined) {
      setBkashInput(settingsQuery.data.bkashNumber);
    }
  }, [settingsQuery.data?.bkashNumber]);

  const saveBkashMutation = useMutation({
    mutationFn: (num: string) => api.updateSettings(num),
    onSuccess: (res) => {
      setBkashFeedback({
        type: 'success',
        text: `Updated bKash number to ${res.bkashNumber}.`,
      });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'settings'] });
    },
    onError: (err) => {
      setBkashFeedback({
        type: 'error',
        text:
          err instanceof Error ? err.message : 'Failed to update bKash number',
      });
    },
  });

  const savePlanMutation = useMutation({
    mutationFn: async () => {
      const months = Number(planMonths);
      const price = Number(planPrice);
      if (!Number.isInteger(months) || months < 1) {
        throw new Error('Months must be a whole number >= 1');
      }
      if (!Number.isInteger(price) || price < 1) {
        throw new Error('Price must be a whole number >= 1');
      }

      if (editingPlan) {
        return api.updatePlan(editingPlan.id, {
          months,
          price,
          isActive: planActive,
        });
      }
      return api.createPlan({ months, price, isActive: planActive });
    },
    onSuccess: () => {
      setPlanModalOpen(false);
      setEditingPlan(null);
      setPlanError(null);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'plans'] });
    },
    onError: (err) => {
      setPlanError(err instanceof Error ? err.message : 'Failed to save plan');
    },
  });

  const togglePlanMutation = useMutation({
    mutationFn: (plan: Plan) =>
      api.updatePlan(plan.id, { isActive: !plan.isActive }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'plans'] });
    },
  });

  function openNewPlanModal() {
    setEditingPlan(null);
    setPlanMonths('1');
    setPlanPrice('50');
    setPlanActive(true);
    setPlanError(null);
    setPlanModalOpen(true);
  }

  function openEditPlanModal(plan: Plan) {
    setEditingPlan(plan);
    setPlanMonths(String(plan.months));
    setPlanPrice(String(plan.price));
    setPlanActive(plan.isActive);
    setPlanError(null);
    setPlanModalOpen(true);
  }

  return (
    <div>
      <PageHeader
        title="Settings"
        subtitle="Configure the bKash receiving number and subscription packages"
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* bKash Settings */}
        <Card className="p-5">
          <h2 className="text-sm font-semibold text-neutral-950">
            bKash Receiving Number
          </h2>
          <p className="mt-1 text-xs text-neutral-500">
            Displayed inside the Android app on the subscription payment screen.
          </p>

          {settingsQuery.isLoading ? (
            <LoadingState label="Loading settings..." rows={2} />
          ) : settingsQuery.isError ? (
            <div className="mt-4">
              <ErrorState
                message={
                  settingsQuery.error instanceof Error
                    ? settingsQuery.error.message
                    : 'Failed to load settings'
                }
                onRetry={() => void settingsQuery.refetch()}
              />
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setBkashFeedback(null);
                saveBkashMutation.mutate(bkashInput.trim());
              }}
              className="mt-4 space-y-3"
            >
              <div>
                <label
                  htmlFor="bkash-number"
                  className="mb-1 block text-xs font-medium text-neutral-700"
                >
                  bKash Number
                </label>
                <input
                  id="bkash-number"
                  type="tel"
                  value={bkashInput}
                  onChange={(e) => setBkashInput(e.target.value)}
                  placeholder="017XXXXXXXX"
                  className="w-full rounded-lg border border-neutral-300 px-3 py-2 font-mono text-sm transition-colors focus:border-neutral-950 focus:outline-none focus:ring-2 focus:ring-neutral-950/15"
                />
              </div>

              {bkashFeedback && (
                <p
                  className={`text-xs ${
                    bkashFeedback.type === 'success'
                      ? 'text-neutral-800'
                      : 'text-red-600'
                  }`}
                >
                  {bkashFeedback.text}
                </p>
              )}

              <Button
                type="submit"
                loading={saveBkashMutation.isPending}
                disabled={!bkashInput.trim()}
                className="w-full"
              >
                Save bKash Number
              </Button>
            </form>
          )}
        </Card>

        {/* Subscription Plans */}
        <Card className="overflow-hidden lg:col-span-2">
          <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-3.5">
            <div>
              <h2 className="text-sm font-semibold text-neutral-950">
                Subscription Plans
              </h2>
              <p className="text-xs text-neutral-500">
                Active plans are visible to lawyers in the Android app.
              </p>
            </div>
            <Button size="sm" onClick={openNewPlanModal}>
              <Plus className="h-3.5 w-3.5" />
              Add Plan
            </Button>
          </div>

          {plansQuery.isLoading ? (
            <LoadingState label="Loading plans..." rows={3} />
          ) : plansQuery.isError || !plansQuery.data ? (
            <div className="p-4">
              <ErrorState
                message={
                  plansQuery.error instanceof Error
                    ? plansQuery.error.message
                    : 'Failed to load plans'
                }
                onRetry={() => void plansQuery.refetch()}
              />
            </div>
          ) : plansQuery.data.plans.length === 0 ? (
            <EmptyState
              title="No subscription plans"
              description="Add a plan so lawyers can submit bKash renewals."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-neutral-200 bg-neutral-50 text-xs font-medium text-neutral-500">
                  <tr>
                    <th className="px-4 py-3">Duration</th>
                    <th className="px-4 py-3">Price</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {plansQuery.data.plans.map((plan) => (
                    <tr
                      key={plan.id}
                      className="transition-colors duration-100 hover:bg-neutral-50"
                    >
                      <td className="px-4 py-3 font-medium text-neutral-950">
                        {plan.months} {plan.months === 1 ? 'Month' : 'Months'}
                      </td>
                      <td className="px-4 py-3 font-semibold tabular-nums text-neutral-950">
                        {formatBdt(plan.price)}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={plan.isActive ? 'solid' : 'neutral'}>
                          {plan.isActive ? 'Active' : 'Inactive'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => openEditPlanModal(plan)}
                          >
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={togglePlanMutation.isPending}
                            onClick={() => togglePlanMutation.mutate(plan)}
                          >
                            {plan.isActive ? 'Disable' : 'Enable'}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      {/* Add / Edit Plan Modal */}
      <Modal
        open={planModalOpen}
        title={editingPlan ? 'Edit Subscription Plan' : 'Add Subscription Plan'}
        onClose={() => !savePlanMutation.isPending && setPlanModalOpen(false)}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setPlanError(null);
            savePlanMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-neutral-700">
                Months *
              </label>
              <input
                type="number"
                min={1}
                max={120}
                value={planMonths}
                onChange={(e) => setPlanMonths(e.target.value)}
                className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm tabular-nums transition-colors focus:border-neutral-950 focus:outline-none focus:ring-2 focus:ring-neutral-950/15"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-neutral-700">
                Price (BDT) *
              </label>
              <input
                type="number"
                min={1}
                value={planPrice}
                onChange={(e) => setPlanPrice(e.target.value)}
                className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm tabular-nums transition-colors focus:border-neutral-950 focus:outline-none focus:ring-2 focus:ring-neutral-950/15"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-medium text-neutral-700">
            <input
              type="checkbox"
              checked={planActive}
              onChange={(e) => setPlanActive(e.target.checked)}
              className="h-4 w-4 rounded border-neutral-300 accent-neutral-950 focus:ring-neutral-950"
            />
            Active (visible to lawyers)
          </label>

          {planError && <p className="text-xs text-red-600">{planError}</p>}

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setPlanModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" loading={savePlanMutation.isPending}>
              {editingPlan ? 'Save Changes' : 'Create Plan'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
