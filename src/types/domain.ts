import { Timestamp } from 'firebase/firestore';

export type UserRole = 'admin' | 'salesperson';

export type RiceCategory =
  | 'White Rice'
  | 'Parboiled'
  | 'Basmati'
  | 'Jasmine'
  | 'Brown Rice'
  | 'Broken Rice';

export type PaymentMethod = 'Cash' | 'Bank Transfer' | 'Credit';

export type SaleStatus = 'completed' | 'voided';

export const RICE_CATEGORIES: RiceCategory[] = [
  'White Rice',
  'Parboiled',
  'Basmati',
  'Jasmine',
  'Brown Rice',
  'Broken Rice',
];

export const PAYMENT_METHODS: PaymentMethod[] = ['Cash', 'Bank Transfer', 'Credit'];

// Validation constants synchronized verbatim with firebase-blueprint.json
export const SCHEMA_LIMITS = {
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  SKU_MIN: 2,
  SKU_MAX: 32,
  NAME_MIN: 2,
  NAME_MAX: 80,
  SUPPLIER_MIN: 1,
  SUPPLIER_MAX: 80,
  CUSTOMER_MIN: 2,
  CUSTOMER_MAX: 80,
  NOTE_MAX: 160,
  EMAIL_MIN: 3,
  EMAIL_MAX: 160,
  DISPLAY_NAME_MIN: 1,
  DISPLAY_NAME_MAX: 80,
  RECEIPT_MIN: 4,
  RECEIPT_MAX: 32,
  MAX_BAG_WEIGHT_KG: 500,
  MAX_UNIT_PRICE: 1000000,
  MAX_STOCK_BAGS: 1000000,
  MAX_REORDER_LEVEL: 100000,
  MAX_SALE_QUANTITY: 10000,
  MAX_RESTOCK_BAGS: 100000,
  MAX_ITEM_IDS: 100,
  MAX_ADMIN_UIDS: 20,
} as const;

export const BOOTSTRAPPED_ADMIN_EMAIL = 'bnneka82@gmail.com';

export interface StaffMember {
  id: string;
  uid: string;
  displayName: string;
  role: UserRole;
  active: boolean;
  inviteId?: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface StaffPrivate {
  uid: string;
  email: string;
  createdAt: Timestamp | null;
}

export interface TeamInvite {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  invitedBy: string;
  createdAt: Timestamp | null;
}

export interface AccessRequest {
  id: string;
  uid: string;
  displayName: string;
  email: string;
  status: 'pending' | 'approved' | 'declined';
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface WarehouseIndex {
  itemIds: string[];
  adminUids: string[];
  updatedAt: Timestamp | null;
}

export interface RiceInventoryItem {
  id: string;
  sku: string;
  name: string;
  category: RiceCategory;
  bagWeightKg: number;
  unitPrice: number;
  stockBags: number;
  reorderLevel: number;
  supplier: string;
  updatedBy: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface SaleRecord {
  id: string;
  receiptNumber: string;
  itemId: string;
  sku: string;
  itemName: string;
  bagWeightKg: number;
  quantity: number;
  unitPrice: number;
  totalAmount: number;
  customerName: string;
  paymentMethod: PaymentMethod;
  salespersonId: string;
  salespersonName: string;
  adminUids: string[];
  status: SaleStatus;
  soldAt?: Timestamp | null;
  entryType?: 'live' | 'historical';
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface RestockLog {
  id: string;
  itemId: string;
  itemName: string;
  bagsAdded: number;
  note: string;
  recordedBy: string;
  recordedByName: string;
  adminUids: string[];
  restockedAt?: Timestamp | null;
  createdAt: Timestamp | null;
}

export function formatCurrency(amount: number): string {
  const formatted = new Intl.NumberFormat('en-NG', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
  return `₦${formatted}`;
}

export function formatCompactNaira(amount: number): string {
  if (amount >= 1_000_000) {
    return `₦${(amount / 1_000_000).toFixed(1)}M`;
  }
  if (amount >= 1_000) {
    return `₦${Math.round(amount / 1_000)}k`;
  }
  return `₦${Math.round(amount)}`;
}

export function formatNumber(val: number): string {
  return new Intl.NumberFormat('en-US').format(val);
}

export function getSaleDate(sale: SaleRecord): Date {
  if (sale.soldAt) return sale.soldAt.toDate();
  if (sale.createdAt) return sale.createdAt.toDate();
  return new Date();
}

export function formatTimestamp(ts: Timestamp | null | undefined): string {
  if (!ts) return 'Just now';
  try {
    return ts.toDate().toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return 'Just now';
  }
}
