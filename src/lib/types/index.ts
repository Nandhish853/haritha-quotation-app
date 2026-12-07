export type Brand = 'BOSCH' | 'SIEMENS' | 'OTHER';

export interface StoreInfo {
  id: string;
  name: string;
}

export const HARITHA_STORES: StoreInfo[] = [
  { id: 'whitefield', name: 'Whitefield' },
  { id: 'battarahalli', name: 'Battarahalli' },
  { id: 'basavanagudi', name: 'Basavanagudi' },
];

export type StoreName = 'Whitefield' | 'Battarahalli' | 'Basavanagudi';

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
  store: string;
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
