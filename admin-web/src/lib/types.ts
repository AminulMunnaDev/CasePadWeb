export type Role = 'LAWYER' | 'ADMIN';
export type PaymentStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface AuthUser {
  id: string;
  name: string;
  phone: string;
  role: Role;
  trialEndsAt: string;
  paidUntil: string | null;
  activeUntil: string;
  isActive: boolean;
  storageUsed: number;
  storageLimit: number;
}

export interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  licenseToken: string | null;
  user: AuthUser;
}

export interface AdminStats {
  totalUsers: number;
  activeUsers: number;
  expiredUsers: number;
  blockedUsers: number;
  pendingPayments: number;
  monthlyRevenue: number;
}

export interface Plan {
  id: string;
  months: number;
  price: number;
  isActive: boolean;
}

export interface AdminPayment {
  id: string;
  userId: string;
  planId: string;
  months: number;
  amount: number;
  senderPhone: string;
  trxId: string;
  status: PaymentStatus;
  reviewNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
  user: {
    id: string;
    name: string;
    phone: string;
  };
  plan: Plan;
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface AdminUserListItem {
  id: string;
  name: string;
  phone: string;
  role: Role;
  isBlocked: boolean;
  trialEndsAt: string;
  paidUntil: string | null;
  activeUntil: string;
  isActive: boolean;
  storageUsed: number;
  deviceCount: number;
  paymentCount: number;
  createdAt: string;
}

export interface AdminUserDetail {
  id: string;
  name: string;
  phone: string;
  role: Role;
  isBlocked: boolean;
  trialEndsAt: string;
  paidUntil: string | null;
  activeUntil: string;
  isActive: boolean;
  storageUsed: number;
  createdAt: string;
  devices: Array<{
    id: string;
    installId: string;
    lastSeenAt: string;
  }>;
  payments: Array<{
    id: string;
    months: number;
    amount: number;
    senderPhone: string;
    trxId: string;
    status: PaymentStatus;
    reviewNote: string | null;
    reviewedAt: string | null;
    createdAt: string;
    plan: Plan;
  }>;
}

export interface AppRelease {
  versionCode: number;
  versionName: string;
  minSupportedCode: number;
  apkUrl: string;
  sha256: string;
  notes: string | null;
  createdAt: string;
}
