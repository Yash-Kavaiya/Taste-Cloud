import { PaymentStatus } from '@restaurant/shared';

export interface TaxBreakdown {
  name: string;
  rate: number;
  amount: number;
}

export interface BillItem {
  id: string;
  menuItemId: string;
  name: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  specialInstructions?: string;
}

export interface Discount {
  id?: string;
  type: 'percentage' | 'fixed' | 'coupon';
  name: string;
  value: number;
  amount: number;
  code?: string;
  conditions?: {
    minimumAmount?: number;
    applicableItems?: string[];
    validUntil?: Date;
  };
}

export interface BillSplit {
  customerId?: string;
  customerName?: string;
  items: string[]; // Bill item IDs
  amount: number;
  paymentMethod?: string;
}

export interface CreateBillRequest {
  orderId: string;
  restaurantId: string;
  customerId?: string;
  discounts?: Discount[];
  serviceChargeRate?: number;
  notes?: string;
}

export interface UpdateBillRequest {
  discounts?: Discount[];
  serviceChargeRate?: number;
  notes?: string;
}

export interface BillCalculation {
  subtotal: number;
  taxBreakdown: TaxBreakdown[];
  totalTax: number;
  discountAmount: number;
  serviceCharge: number;
  totalAmount: number;
}

export interface GeneratedBill {
  id: string;
  billNumber: string;
  orderId: string;
  restaurantId: string;
  customerId?: string;
  items: BillItem[];
  calculation: BillCalculation;
  discounts: Discount[];
  paymentStatus: PaymentStatus;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface PaymentMethod {
  id: string;
  name: string;
  type: 'cash' | 'card' | 'upi' | 'wallet' | 'bank_transfer';
  isActive: boolean;
  processingFee?: number;
  gatewayConfig?: Record<string, any>;
}

export interface PaymentRequest {
  billId: string;
  paymentMethodId: string;
  amount: number;
  customerDetails?: {
    name?: string;
    email?: string;
    phone?: string;
  };
  metadata?: Record<string, any>;
}

export interface PaymentResponse {
  id: string;
  billId: string;
  paymentMethod: string;
  amount: number;
  status: PaymentStatus;
  transactionId?: string;
  gatewayResponse?: Record<string, any>;
  processedAt?: Date;
  failureReason?: string;
}

export interface RefundRequest {
  paymentId: string;
  amount?: number; // If not provided, full refund
  reason: string;
}

export interface RefundResponse {
  id: string;
  paymentId: string;
  amount: number;
  status: 'pending' | 'completed' | 'failed';
  reason: string;
  processedAt?: Date;
  failureReason?: string;
}

export interface BillAdjustment {
  id: string;
  billId: string;
  type: 'discount' | 'service_charge' | 'tax_adjustment' | 'item_adjustment';
  description: string;
  amount: number;
  authorizedBy: string;
  createdAt: Date;
}

export interface TaxConfiguration {
  restaurantId: string;
  taxes: {
    name: string;
    rate: number;
    isInclusive: boolean;
    applicableCategories?: string[];
  }[];
  serviceChargeRate: number;
  currency: string;
  roundingMethod: 'round' | 'floor' | 'ceil';
}