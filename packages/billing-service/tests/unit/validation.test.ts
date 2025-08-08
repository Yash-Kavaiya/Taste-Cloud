import {
  validateBillData,
  validateUpdateBillData,
  validateDiscount,
  validateUUID,
  validateBillNumber,
  validateAmount
} from '../../src/utils/validation';
import { CreateBillRequest, UpdateBillRequest, Discount } from '../../src/types/billing';

describe('Validation Utils', () => {
  describe('validateBillData', () => {
    const validBillData: CreateBillRequest = {
      orderId: '123e4567-e89b-12d3-a456-426614174000',
      restaurantId: '123e4567-e89b-12d3-a456-426614174001',
      customerId: '123e4567-e89b-12d3-a456-426614174002',
      discounts: [],
      serviceChargeRate: 10,
      notes: 'Test bill'
    };

    it('should validate correct bill data', () => {
      const result = validateBillData(validBillData);
      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should reject missing order ID', () => {
      const invalidData = { ...validBillData, orderId: '' };
      const result = validateBillData(invalidData);
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('Order ID is required and must be a string');
    });

    it('should reject missing restaurant ID', () => {
      const invalidData = { ...validBillData, restaurantId: '' };
      const result = validateBillData(invalidData);
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('Restaurant ID is required and must be a string');
    });

    it('should reject invalid service charge rate', () => {
      const invalidData = { ...validBillData, serviceChargeRate: -5 };
      const result = validateBillData(invalidData);
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('Service charge rate must be a number between 0 and 100');
    });

    it('should reject service charge rate over 100', () => {
      const invalidData = { ...validBillData, serviceChargeRate: 150 };
      const result = validateBillData(invalidData);
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('Service charge rate must be a number between 0 and 100');
    });

    it('should validate discounts array', () => {
      const validDiscount: Discount = {
        type: 'percentage',
        name: 'Early Bird',
        value: 10,
        amount: 10
      };
      const dataWithDiscounts = { ...validBillData, discounts: [validDiscount] };
      const result = validateBillData(dataWithDiscounts);
      expect(result.isValid).toBe(true);
    });

    it('should reject invalid discounts', () => {
      const invalidDiscount = {
        type: 'invalid',
        name: '',
        value: -10,
        amount: -5
      } as any;
      const dataWithInvalidDiscounts = { ...validBillData, discounts: [invalidDiscount] };
      const result = validateBillData(dataWithInvalidDiscounts);
      expect(result.isValid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
    });
  });

  describe('validateUpdateBillData', () => {
    it('should validate correct update data', () => {
      const updateData: UpdateBillRequest = {
        serviceChargeRate: 15,
        notes: 'Updated notes'
      };
      const result = validateUpdateBillData(updateData);
      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should reject invalid service charge rate', () => {
      const updateData: UpdateBillRequest = {
        serviceChargeRate: -10
      };
      const result = validateUpdateBillData(updateData);
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('Service charge rate must be a number between 0 and 100');
    });
  });

  describe('validateDiscount', () => {
    it('should validate percentage discount', () => {
      const discount: Discount = {
        type: 'percentage',
        name: 'Early Bird Discount',
        value: 15,
        amount: 15
      };
      const result = validateDiscount(discount);
      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should validate fixed discount', () => {
      const discount: Discount = {
        type: 'fixed',
        name: 'Fixed Amount Off',
        value: 50,
        amount: 50
      };
      const result = validateDiscount(discount);
      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should validate coupon discount', () => {
      const discount: Discount = {
        type: 'coupon',
        name: 'Welcome Coupon',
        value: 20,
        amount: 20,
        code: 'WELCOME20'
      };
      const result = validateDiscount(discount);
      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should reject invalid discount type', () => {
      const discount = {
        type: 'invalid',
        name: 'Test',
        value: 10,
        amount: 10
      } as any;
      const result = validateDiscount(discount);
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('Discount type must be one of: percentage, fixed, coupon');
    });

    it('should reject missing discount name', () => {
      const discount: Discount = {
        type: 'percentage',
        name: '',
        value: 10,
        amount: 10
      };
      const result = validateDiscount(discount);
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('Discount name is required and must be a string');
    });

    it('should reject negative discount value', () => {
      const discount: Discount = {
        type: 'percentage',
        name: 'Test Discount',
        value: -10,
        amount: 10
      };
      const result = validateDiscount(discount);
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('Discount value must be a non-negative number');
    });

    it('should reject percentage over 100', () => {
      const discount: Discount = {
        type: 'percentage',
        name: 'Invalid Percentage',
        value: 150,
        amount: 150
      };
      const result = validateDiscount(discount);
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('Percentage discount value cannot exceed 100');
    });

    it('should require code for coupon discount', () => {
      const discount: Discount = {
        type: 'coupon',
        name: 'Coupon Without Code',
        value: 20,
        amount: 20
      };
      const result = validateDiscount(discount);
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('Coupon discount must have a code');
    });

    it('should validate discount conditions', () => {
      const discount: Discount = {
        type: 'percentage',
        name: 'Conditional Discount',
        value: 10,
        amount: 10,
        conditions: {
          minimumAmount: 100,
          applicableItems: ['item1', 'item2'],
          validUntil: new Date(Date.now() + 86400000) // Tomorrow
        }
      };
      const result = validateDiscount(discount);
      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should reject invalid minimum amount condition', () => {
      const discount: Discount = {
        type: 'percentage',
        name: 'Invalid Condition',
        value: 10,
        amount: 10,
        conditions: {
          minimumAmount: -50
        }
      };
      const result = validateDiscount(discount);
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('Minimum amount condition must be a non-negative number');
    });

    it('should reject expired valid until date', () => {
      const discount: Discount = {
        type: 'percentage',
        name: 'Expired Discount',
        value: 10,
        amount: 10,
        conditions: {
          validUntil: new Date(Date.now() - 86400000) // Yesterday
        }
      };
      const result = validateDiscount(discount);
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('Valid until date must be in the future');
    });
  });

  describe('validateUUID', () => {
    it('should validate correct UUID', () => {
      const validUUID = '123e4567-e89b-12d3-a456-426614174000';
      expect(validateUUID(validUUID)).toBe(true);
    });

    it('should reject invalid UUID format', () => {
      const invalidUUID = 'not-a-uuid';
      expect(validateUUID(invalidUUID)).toBe(false);
    });

    it('should reject UUID without hyphens', () => {
      const invalidUUID = '123e4567e89b12d3a456426614174000';
      expect(validateUUID(invalidUUID)).toBe(false);
    });
  });

  describe('validateBillNumber', () => {
    it('should validate correct bill number format', () => {
      const validBillNumber = 'BILL-20240101-0001';
      expect(validateBillNumber(validBillNumber)).toBe(true);
    });

    it('should reject invalid bill number format', () => {
      const invalidBillNumber = 'INVALID-FORMAT';
      expect(validateBillNumber(invalidBillNumber)).toBe(false);
    });

    it('should reject bill number with wrong date format', () => {
      const invalidBillNumber = 'BILL-2024-01-01-0001';
      expect(validateBillNumber(invalidBillNumber)).toBe(false);
    });
  });

  describe('validateAmount', () => {
    it('should validate positive amount', () => {
      const result = validateAmount(100.50);
      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should validate zero amount', () => {
      const result = validateAmount(0);
      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should reject negative amount', () => {
      const result = validateAmount(-10);
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('Amount cannot be negative');
    });

    it('should reject non-number amount', () => {
      const result = validateAmount('100' as any);
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('Amount must be a number');
    });

    it('should reject infinite amount', () => {
      const result = validateAmount(Infinity);
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('Amount must be a finite number');
    });

    it('should reject amount exceeding maximum', () => {
      const result = validateAmount(1000000);
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('Amount cannot exceed 999,999.99');
    });
  });
});