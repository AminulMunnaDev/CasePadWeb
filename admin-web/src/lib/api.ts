import type {
  AdminPayment,
  AdminStats,
  AdminUserDetail,
  AdminUserListItem,
  AppRelease,
  AuthUser,
  LoginResponse,
  Pagination,
  PaymentStatus,
  Plan,
} from './types';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

const STORAGE_KEYS = {
  accessToken: 'casepad_admin_access_token',
  refreshToken: 'casepad_admin_refresh_token',
  installId: 'casepad_admin_install_id',
} as const;

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
    this.name = 'ApiError';
  }
}

export function getInstallId(): string {
  let id = localStorage.getItem(STORAGE_KEYS.installId);
  if (!id) {
    id = `admin-web-${crypto.randomUUID()}`;
    localStorage.setItem(STORAGE_KEYS.installId, id);
  }
  return id;
}

export function getStoredTokens() {
  return {
    accessToken: localStorage.getItem(STORAGE_KEYS.accessToken),
    refreshToken: localStorage.getItem(STORAGE_KEYS.refreshToken),
  };
}

export function setStoredTokens(accessToken: string, refreshToken: string) {
  localStorage.setItem(STORAGE_KEYS.accessToken, accessToken);
  localStorage.setItem(STORAGE_KEYS.refreshToken, refreshToken);
}

export function clearStoredTokens() {
  localStorage.removeItem(STORAGE_KEYS.accessToken);
  localStorage.removeItem(STORAGE_KEYS.refreshToken);
}

let onAuthExpired: (() => void) | null = null;
export function setOnAuthExpired(handler: (() => void) | null) {
  onAuthExpired = handler;
}

let refreshPromise: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    const { refreshToken } = getStoredTokens();
    if (!refreshToken) return null;

    try {
      const res = await fetch(`${API_BASE}/api/v1/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });

      if (!res.ok) {
        clearStoredTokens();
        onAuthExpired?.();
        return null;
      }

      const data = (await res.json()) as {
        accessToken: string;
        refreshToken: string;
      };
      setStoredTokens(data.accessToken, data.refreshToken);
      return data.accessToken;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

async function request<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    auth?: boolean;
    retried?: boolean;
  } = {}
): Promise<T> {
  const { method = 'GET', body, auth = true, retried = false } = options;
  const headers: Record<string, string> = {};

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  if (auth) {
    const { accessToken } = getStoredTokens();
    if (accessToken) {
      headers['Authorization'] = `Bearer ${accessToken}`;
    }
  }

  const res = await fetch(`${API_BASE}/api/v1${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (res.status === 401 && auth && !retried) {
    const nextToken = await refreshAccessToken();
    if (nextToken) {
      return request<T>(path, { method, body, auth, retried: true });
    }
  }

  const text = await res.text();
  let json: unknown = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
  }

  if (!res.ok) {
    const errObj =
      json && typeof json === 'object' && 'error' in json
        ? (json as { error?: { code?: string; message?: string } }).error
        : undefined;
    throw new ApiError(
      res.status,
      errObj?.code || 'REQUEST_FAILED',
      errObj?.message || `Request failed with status ${res.status}`
    );
  }

  return json as T;
}

export const api = {
  login: (phone: string, password: string) =>
    request<LoginResponse>('/auth/login', {
      method: 'POST',
      auth: false,
      body: { phone, password, installId: getInstallId() },
    }),

  logout: () => request<{ ok: boolean }>('/auth/logout', { method: 'POST' }),

  me: () => request<{ user: AuthUser; licenseToken: string | null }>('/me'),

  getStats: () => request<AdminStats>('/admin/stats'),

  getPayments: (params: { status?: PaymentStatus; page?: number; limit?: number }) => {
    const sp = new URLSearchParams();
    if (params.status) sp.set('status', params.status);
    if (params.page) sp.set('page', String(params.page));
    if (params.limit) sp.set('limit', String(params.limit));
    const qs = sp.toString();
    return request<{ payments: AdminPayment[]; pagination: Pagination }>(
      `/admin/payments${qs ? `?${qs}` : ''}`
    );
  },

  approvePayment: (id: string, reviewNote?: string) =>
    request<{ payment: AdminPayment; user: { id: string; paidUntil: string } }>(
      `/admin/payments/${id}/approve`,
      {
        method: 'POST',
        body: reviewNote ? { reviewNote } : {},
      }
    ),

  rejectPayment: (id: string, reason: string) =>
    request<{ payment: AdminPayment }>(`/admin/payments/${id}/reject`, {
      method: 'POST',
      body: { reason },
    }),

  getUsers: (params: { q?: string; page?: number; limit?: number }) => {
    const sp = new URLSearchParams();
    if (params.q) sp.set('q', params.q);
    if (params.page) sp.set('page', String(params.page));
    if (params.limit) sp.set('limit', String(params.limit));
    const qs = sp.toString();
    return request<{ users: AdminUserListItem[]; pagination: Pagination }>(
      `/admin/users${qs ? `?${qs}` : ''}`
    );
  },

  getUserDetail: (id: string) =>
    request<{ user: AdminUserDetail }>(`/admin/users/${id}`),

  blockUser: (id: string) =>
    request<{ ok: boolean; isBlocked: boolean }>(`/admin/users/${id}/block`, {
      method: 'POST',
    }),

  unblockUser: (id: string) =>
    request<{ ok: boolean; isBlocked: boolean }>(`/admin/users/${id}/unblock`, {
      method: 'POST',
    }),

  resetUserPassword: (id: string, newPassword: string) =>
    request<{ ok: boolean }>(`/admin/users/${id}/reset-password`, {
      method: 'POST',
      body: { newPassword },
    }),

  resetUserDevices: (id: string) =>
    request<{ ok: boolean; removedDevices: number }>(
      `/admin/users/${id}/reset-devices`,
      { method: 'POST' }
    ),

  getPlans: () => request<{ plans: Plan[] }>('/admin/plans'),

  createPlan: (data: { months: number; price: number; isActive?: boolean }) =>
    request<{ plan: Plan }>('/admin/plans', { method: 'POST', body: data }),

  updatePlan: (
    id: string,
    data: { months?: number; price?: number; isActive?: boolean }
  ) =>
    request<{ plan: Plan }>(`/admin/plans/${id}`, {
      method: 'PATCH',
      body: data,
    }),

  getSettings: () => request<{ bkashNumber: string }>('/admin/settings'),

  updateSettings: (bkashNumber: string) =>
    request<{ bkashNumber: string }>('/admin/settings', {
      method: 'PUT',
      body: { bkashNumber },
    }),

  getReleases: () => request<{ releases: AppRelease[] }>('/admin/releases'),

  createRelease: (data: {
    versionCode: number;
    versionName: string;
    minSupportedCode: number;
    apkUrl: string;
    sha256: string;
    notes?: string;
  }) =>
    request<{ release: AppRelease }>('/admin/releases', {
      method: 'POST',
      body: data,
    }),
};
