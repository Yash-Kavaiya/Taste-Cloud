// Database entity types

export interface BaseEntity {
  id: string;
  createdAt: Date;
  updatedAt: Date;
}

// Enums
export enum UserRole {
  MANAGER = 'manager',
  STAFF = 'staff',
  CASHIER = 'cashier',
  KITCHEN = 'kitchen',
}

export enum OrderStatus {
  PENDING = 'pending',
  PREPARING = 'preparing',
  READY = 'ready',
  SERVED = 'served',
  CANCELLED = 'cancelled',
}

export enum PaymentStatus {
  PENDING = 'pending',
  COMPLETED = 'completed',
  FAILED = 'failed',
  REFUNDED = 'refunded',
}

export enum TableStatus {
  AVAILABLE = 'available',
  OCCUPIED = 'occupied',
  RESERVED = 'reserved',
  CLEANING = 'cleaning',
}

export enum ReservationStatus {
  CONFIRMED = 'confirmed',
  CANCELLED = 'cancelled',
  COMPLETED = 'completed',
  NO_SHOW = 'no_show',
}

export enum StockUnit {
  KG = 'kg',
  G = 'g',
  L = 'l',
  ML = 'ml',
  PIECES = 'pieces',
  PACKETS = 'packets',
}

export enum PurchaseOrderStatus {
  PENDING = 'pending',
  ORDERED = 'ordered',
  RECEIVED = 'received',
  CANCELLED = 'cancelled',
}

// Entity interfaces
export interface Restaurant extends BaseEntity {
  name: string;
  address?: string;
  phone?: string;
  email?: string;
  taxRate: number;
  currency: string;
  timezone: string;
}

export interface User extends BaseEntity {
  restaurantId: string;
  email: string;
  passwordHash: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  phone?: string;
  isActive: boolean;
  lastLogin?: Date;
}

export interface Table extends BaseEntity {
  restaurantId: string;
  tableNumber: string;
  capacity: number;
  status: TableStatus;
  positionX?: number;
  positionY?: number;
}

export interface MenuCategory extends BaseEntity {
  restaurantId: string;
  name: string;
  description?: string;
  displayOrder: number;
  isActive: boolean;
}

export interface MenuItem extends BaseEntity {
  restaurantId: string;
  categoryId?: string;
  name: string;
  description?: string;
  price: number;
  preparationTime?: number;
  isAvailable: boolean;
  imageUrl?: string;
  nutritionalInfo?: Record<string, any>;
  allergenInfo?: string[];
}

export interface Customer extends BaseEntity {
  restaurantId: string;
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  dateOfBirth?: Date;
  loyaltyPoints: number;
  preferences?: Record<string, any>;
  dietaryRestrictions?: string[];
}

export interface Reservation extends BaseEntity {
  restaurantId: string;
  customerId?: string;
  tableId?: string;
  reservationDate: Date;
  reservationTime: string;
  partySize: number;
  status: ReservationStatus;
  specialRequests?: string;
  contactName: string;
  contactPhone: string;
  contactEmail?: string;
}

export interface Order extends BaseEntity {
  restaurantId: string;
  tableId?: string;
  customerId?: string;
  staffId: string;
  orderNumber: string;
  status: OrderStatus;
  totalAmount?: number;
  specialInstructions?: string;
  estimatedCompletionTime?: Date;
  completedAt?: Date;
}

export interface OrderItem {
  id: string;
  orderId: string;
  menuItemId: string;
  quantity: number;
  unitPrice: number;
  specialInstructions?: string;
  createdAt: Date;
}

export interface Bill extends BaseEntity {
  orderId: string;
  billNumber: string;
  subtotal: number;
  taxAmount: number;
  discountAmount: number;
  serviceCharge: number;
  totalAmount: number;
  paymentStatus: PaymentStatus;
}

export interface Payment {
  id: string;
  billId: string;
  paymentMethod: string;
  amount: number;
  transactionId?: string;
  gatewayResponse?: Record<string, any>;
  status: PaymentStatus;
  processedAt?: Date;
  createdAt: Date;
}

export interface Supplier extends BaseEntity {
  restaurantId: string;
  name: string;
  contactPerson?: string;
  email?: string;
  phone?: string;
  address?: string;
  paymentTerms?: string;
  isActive: boolean;
}

export interface StockItem extends BaseEntity {
  restaurantId: string;
  supplierId?: string;
  name: string;
  description?: string;
  sku?: string;
  currentQuantity: number;
  minimumQuantity: number;
  maximumQuantity?: number;
  unit: StockUnit;
  costPerUnit?: number;
  expiryDate?: Date;
  storageLocation?: string;
}

export interface RecipeIngredient {
  id: string;
  menuItemId: string;
  stockItemId: string;
  quantityRequired: number;
  createdAt: Date;
}

export interface PurchaseOrder extends BaseEntity {
  restaurantId: string;
  supplierId: string;
  orderNumber: string;
  status: PurchaseOrderStatus;
  orderDate: Date;
  expectedDeliveryDate?: Date;
  actualDeliveryDate?: Date;
  totalAmount?: number;
  notes?: string;
}

export interface PurchaseOrderItem {
  id: string;
  purchaseOrderId: string;
  stockItemId: string;
  quantityOrdered: number;
  quantityReceived: number;
  unitCost: number;
  totalCost: number;
  createdAt: Date;
}

export interface StockMovement {
  id: string;
  stockItemId: string;
  movementType: 'in' | 'out' | 'adjustment' | 'waste';
  quantity: number;
  referenceType?: string;
  referenceId?: string;
  notes?: string;
  createdBy?: string;
  createdAt: Date;
}

export interface Feedback {
  id: string;
  restaurantId: string;
  customerId?: string;
  orderId?: string;
  rating?: number;
  comment?: string;
  feedbackType?: string;
  isAnonymous: boolean;
  createdAt: Date;
}

export interface StaffSchedule extends BaseEntity {
  restaurantId: string;
  userId: string;
  scheduleDate: Date;
  startTime: string;
  endTime: string;
  breakDuration: number;
  isConfirmed: boolean;
}

export interface Attendance extends BaseEntity {
  userId: string;
  scheduleId?: string;
  clockInTime: Date;
  clockOutTime?: Date;
  breakStartTime?: Date;
  breakEndTime?: Date;
  totalHours?: number;
  overtimeHours: number;
}