export type Brand = 'BOSCH' | 'SIEMENS' | 'OTHER';

export type StoreId = string;
export type StoreName = string;

export interface StoreInfo {
  id: StoreId;
  name: StoreName;
  address?: string;
  phone?: string;
  email?: string;
  isActive?: boolean;
  createdBy?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export const HARITHA_STORES: StoreInfo[] = [
  { id: 'whitefield', name: 'Whitefield', isActive: true },
  { id: 'battarahalli', name: 'Battarahalli', isActive: true },
  { id: 'basavanagudi', name: 'Basavanagudi', isActive: true },
  { id: 'hoskote', name: 'Hoskote', isActive: true },
  { id: 'kolar', name: 'Kolar', isActive: true },
];

export function resolveCanonicalStore(
  raw?: string | null,
  availableStores: StoreInfo[] = HARITHA_STORES
): StoreInfo | null {
  const val = String(raw || '')
    .trim()
    .toLowerCase();
  if (!val) return null;
  for (const s of availableStores) {
    if (s.id.toLowerCase() === val || s.name.toLowerCase() === val) {
      return s;
    }
  }
  return null;
}

export type UserRole = 'STORE' | 'ADMIN' | 'SUPER_ADMIN';

export const ADMIN_PERMISSION_OPTIONS = [
  'MANAGE_STORE_CREDENTIALS',
  'MANAGE_SALES_PERSONS',
  'MANAGE_SETTINGS',
  'VIEW_ALL_QUOTATIONS',
  'UPDATE_QUOTATION_STATUS',
] as const;

export type AdminPermission = (typeof ADMIN_PERMISSION_OPTIONS)[number];

export interface AuthUser {
  id: string;
  username: string;
  role: UserRole;
  storeId: StoreId | null;
  storeName: string;
  fullName?: string;
  email?: string;
  storeScope?: 'ALL' | 'ASSIGNED';
  assignedStoreIds?: string[];
  permissions?: string[];
  tokenVersion?: number;
}

export interface StoreAccountPublic {
  id: string;
  username: string;
  role: UserRole;
  storeId: StoreId | null;
  storeName: string;
  fullName?: string;
  email?: string;
  storeScope?: 'ALL' | 'ASSIGNED';
  assignedStoreIds?: string[];
  permissions?: string[];
  isActive: boolean;
  tokenVersion?: number;
  recoveryEmail?: string | null;
  hasRecoveryKey?: boolean;
  createdBy?: string | null;
  lastLoginAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SalesPerson {
  id: string;
  storeId: StoreId;
  storeName?: string;
  name: string;
  phone?: string;
  email?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface AuditLogEntry {
  id: string;
  actorId: string;
  actorUsername: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string | null;
  metadata: Record<string, any>;
  createdAt: string;
}

export interface ProductSpecification {
  name: string;
  value: string;
}

export interface OfficialProduct {
  brand: Brand;
  model: string;
  category: string;
  productName: string;
  description: string;
  specifications: string[];
  mrp: number | null;
  imageUrl: string;
  allImages?: string[];
  officialUrl: string;
  source: string;
  lastUpdated: string;
  isManualEntry: boolean;
  confidence: number;
}

export interface QuotationItem {
  id: string;
  slNo: number;
  brand: Brand;
  category: string;
  model: string;
  productName: string;
  imageUrl: string;
  specifications: string[];
  qty: number;
  mrp: number;
  discountType: 'PERCENTAGE' | 'FIXED';
  discountValue: number;
  discountAmount: number;
  bestPrice: number;
  totalPrice: number;
  isManualOverride: boolean;
  officialUrl?: string;
  isManualEntry?: boolean;
}

export interface CustomerDetails {
  name: string;
  phone: string;
  email: string;
  address: string;
  date: string;
  store?: string;
  salesPersonName?: string;
  quotationCreatedBy?: string;
  referenceArchitectName?: string;
  nextFollowUpDate?: string;
}

export interface DealershipSettings {
  companyName: string;
  tagline: string;
  address: string;
  phone: string;
  email: string;
  gstNumber: string;
  bankName: string;
  accountName: string;
  accountNumber: string;
  ifscCode: string;
  swiftCode: string;
  branch: string;
  upiId: string;
  quotationPrefix: string;
  nextSequence: number;
  defaultDiscount: number;
  defaultNotes: string[];
  defaultPaymentTerms: string;
}

export const QUOTATION_STATUS_OPTIONS = [
  'Order Taken',
  'Still Follow Up',
  'Cold',
  'Lost',
  'New Quotation Shared',
] as const;

export type QuotationStatus = (typeof QUOTATION_STATUS_OPTIONS)[number];

export interface Quotation {
  id: string;
  quotationNumber: string;
  date: string;
  storeId?: string | null;
  store: string;
  needsStoreReview?: boolean;
  salesPersonName?: string;
  quotationCreatedBy?: string;
  referenceArchitectName?: string;
  nextFollowUpDate?: string;
  customer: CustomerDetails;
  items: QuotationItem[];
  totalQty: number;
  totalMrp: number;
  totalDiscount: number;
  grandTotal: number;
  notes: string[];
  bankDetails: {
    bankName: string;
    accountName?: string;
    accountNumber: string;
    ifscCode: string;
    swiftCode?: string;
    branch: string;
    upiId: string;
  };
  companyInfo: {
    companyName: string;
    tagline: string;
    address: string;
    phone: string;
    email: string;
    gstNumber: string;
  };
  createdAt: string;
  updatedAt: string;
  status: QuotationStatus | 'DRAFT' | 'GENERATED' | 'SENT';
}
