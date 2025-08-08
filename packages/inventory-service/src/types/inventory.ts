import { BaseEntity, StockUnit, PurchaseOrderStatus } from '@restaurant/shared';

// Core inventory types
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

export interface RecipeIngredient {
  id: string;
  menuItemId: string;
  stockItemId: string;
  quantityRequired: number;
  createdAt: Date;
}

// Request/Response types
export interface CreateStockItemRequest {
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
  expiryDate?: string;
  storageLocation?: string;
}

export interface UpdateStockItemRequest {
  name?: string;
  description?: string;
  sku?: string;
  currentQuantity?: number;
  minimumQuantity?: number;
  maximumQuantity?: number;
  unit?: StockUnit;
  costPerUnit?: number;
  expiryDate?: string;
  storageLocation?: string;
}

export interface StockAdjustmentRequest {
  stockItemId: string;
  quantity: number;
  movementType: 'in' | 'out' | 'adjustment' | 'waste';
  notes?: string;
  createdBy?: string;
}

export interface LowStockAlert {
  stockItemId: string;
  stockItemName: string;
  currentQuantity: number;
  minimumQuantity: number;
  unit: StockUnit;
  supplierId?: string;
  supplierName?: string;
  alertLevel: 'low' | 'critical' | 'out_of_stock';
}

export interface StockReport {
  totalItems: number;
  lowStockItems: number;
  outOfStockItems: number;
  totalValue: number;
  expiringItems: number;
  wasteValue: number;
  topConsumingItems: Array<{
    stockItemId: string;
    name: string;
    consumedQuantity: number;
    unit: StockUnit;
  }>;
}

export interface InventoryFilters {
  restaurantId: string;
  supplierId?: string;
  category?: string;
  lowStock?: boolean;
  outOfStock?: boolean;
  expiringWithinDays?: number;
  searchTerm?: string;
}

// Validation schemas
export interface StockValidationResult {
  isValid: boolean;
  availableQuantity: number;
  requiredQuantity: number;
  stockItemName: string;
  message?: string;
}

export interface RecipeValidationResult {
  isValid: boolean;
  missingIngredients: Array<{
    stockItemId: string;
    stockItemName: string;
    requiredQuantity: number;
    availableQuantity: number;
    unit: StockUnit;
  }>;
}