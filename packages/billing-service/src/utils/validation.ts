import { CreateBillRequest, UpdateBillRequest, Discount } from '../types/billing';

export interface ValidationResult {
  isValid: boolean;
  errors: string[];
}

export const validateBillData = (data: CreateBillRequest): ValidationResult => {
  const errors: string[] = [];

  // Required fields
  if (!data.orderId || typeof data.orderId !== 'string') {
    errors.push('Order ID is required and must be a string');
  }

  if (!data.restaurantId || typeof data.restaurantId !== 'string') {
    errors.push('Restaurant ID is required and must be a string');
  }

  // Validate discounts if provided
  if (data.discounts) {
    if (!Array.isArray(data.discounts)) {
      errors.push('Discounts must be an array');
    } else {
      data.discounts.forEach((discount, index) => {
        const discountErrors = validateDiscount(discount);
        if (!discountErrors.isValid) {
          errors.push(`Discount ${index + 1}: ${discountErrors.errors.join(', ')}`);
        }
      });
    }
  }

  // Validate service charge rate
  if (data.serviceChargeRate !== undefined) {
    if (typeof data.serviceChargeRate !== 'number' || data.serviceChargeRate < 0 || data.serviceChargeRate > 100) {
      errors.push('Service charge rate must be a number between 0 and 100');
    }
  }

  return {
    isValid: errors.length === 0,
    errors
  };
};

export const validateUpdateBillData = (data: UpdateBillRequest): ValidationResult => {
  const errors: string[] = [];

  // Validate discounts if provided
  if (data.discounts) {
    if (!Array.isArray(data.discounts)) {
      errors.push('Discounts must be an array');
    } else {
      data.discounts.forEach((discount, index) => {
        const discountErrors = validateDiscount(discount);
        if (!discountErrors.isValid) {
          errors.push(`Discount ${index + 1}: ${discountErrors.errors.join(', ')}`);
        }
      });
    }
  }

  // Validate service charge rate
  if (data.serviceChargeRate !== undefined) {
    if (typeof data.serviceChargeRate !== 'number' || data.serviceChargeRate < 0 || data.serviceChargeRate > 100) {
      errors.push('Service charge rate must be a number between 0 and 100');
    }
  }

  return {
    isValid: errors.length === 0,
    errors
  };
};

export const validateDiscount = (discount: Discount): ValidationResult => {
  const errors: string[] = [];

  // Required fields
  if (!discount.type || !['percentage', 'fixed', 'coupon'].includes(discount.type)) {
    errors.push('Discount type must be one of: percentage, fixed, coupon');
  }

  if (!discount.name || typeof discount.name !== 'string') {
    errors.push('Discount name is required and must be a string');
  }

  if (typeof discount.value !== 'number' || discount.value < 0) {
    errors.push('Discount value must be a non-negative number');
  }

  if (typeof discount.amount !== 'number' || discount.amount < 0) {
    errors.push('Discount amount must be a non-negative number');
  }

  // Type-specific validations
  if (discount.type === 'percentage' && discount.value > 100) {
    errors.push('Percentage discount value cannot exceed 100');
  }

  if (discount.type === 'coupon' && !discount.code) {
    errors.push('Coupon discount must have a code');
  }

  // Validate conditions if provided
  if (discount.conditions) {
    if (discount.conditions.minimumAmount !== undefined) {
      if (typeof discount.conditions.minimumAmount !== 'number' || discount.conditions.minimumAmount < 0) {
        errors.push('Minimum amount condition must be a non-negative number');
      }
    }

    if (discount.conditions.applicableItems !== undefined) {
      if (!Array.isArray(discount.conditions.applicableItems)) {
        errors.push('Applicable items condition must be an array');
      }
    }

    if (discount.conditions.validUntil !== undefined) {
      const validUntil = new Date(discount.conditions.validUntil);
      if (isNaN(validUntil.getTime())) {
        errors.push('Valid until date must be a valid date');
      } else if (validUntil < new Date()) {
        errors.push('Valid until date must be in the future');
      }
    }
  }

  return {
    isValid: errors.length === 0,
    errors
  };
};

export const validateUUID = (id: string): boolean => {
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  return uuidRegex.test(id);
};

export const validateBillNumber = (billNumber: string): boolean => {
  // Format: BILL-YYYYMMDD-NNNN
  const billNumberRegex = /^BILL-\d{8}-\d{4}$/;
  return billNumberRegex.test(billNumber);
};

export const validateAmount = (amount: number): ValidationResult => {
  const errors: string[] = [];

  if (typeof amount !== 'number') {
    errors.push('Amount must be a number');
  } else if (amount < 0) {
    errors.push('Amount cannot be negative');
  } else if (!isFinite(amount)) {
    errors.push('Amount must be a finite number');
  } else if (amount > 999999.99) {
    errors.push('Amount cannot exceed 999,999.99');
  }

  return {
    isValid: errors.length === 0,
    errors
  };
};