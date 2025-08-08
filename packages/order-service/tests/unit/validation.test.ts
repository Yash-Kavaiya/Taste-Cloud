import { 
  validateOrderData, 
  validateOrderItemData, 
  validateOrderId, 
  validateRestaurantId,
  validatePaginationParams 
} from '../../src/utils/validation';
import { CreateOrderRequest } from '../../src/services/orderService';

describe('Validation Utils', () => {
  describe('validateOrderData', () => {
    const validOrderData: CreateOrderRequest = {
      restaurantId: '123e4567-e89b-12d3-a456-426614174000',
      staffId: '123e4567-e89b-12d3-a456-426614174001',
      items: [
        {
          menuItemId: '123e4567-e89b-12d3-a456-426614174002',
          quantity: 2,
          specialInstructions: 'No onions'
        }
      ],
      specialInstructions: 'Rush order'
    };

    it('should return no errors for valid order data', () => {
      const errors = validateOrderData(validOrderData);
      expect(errors).toHaveLength(0);
    });

    it('should return error for missing restaurantId', () => {
      const invalidData = { ...validOrderData, restaurantId: '' };
      const errors = validateOrderData(invalidData);
      
      expect(errors).toContainEqual({
        field: 'restaurantId',
        message: 'Restaurant ID is required'
      });
    });

    it('should return error for missing staffId', () => {
      const invalidData = { ...validOrderData, staffId: '' };
      const errors = validateOrderData(invalidData);
      
      expect(errors).toContainEqual({
        field: 'staffId',
        message: 'Staff ID is required'
      });
    });

    it('should return error for empty items array', () => {
      const invalidData = { ...validOrderData, items: [] };
      const errors = validateOrderData(invalidData);
      
      expect(errors).toContainEqual({
        field: 'items',
        message: 'At least one order item is required'
      });
    });

    it('should return error for missing items', () => {
      const invalidData = { ...validOrderData };
      delete (invalidData as any).items;
      const errors = validateOrderData(invalidData);
      
      expect(errors).toContainEqual({
        field: 'items',
        message: 'At least one order item is required'
      });
    });

    it('should return error for special instructions too long', () => {
      const longInstructions = 'a'.repeat(501);
      const invalidData = { ...validOrderData, specialInstructions: longInstructions };
      const errors = validateOrderData(invalidData);
      
      expect(errors).toContainEqual({
        field: 'specialInstructions',
        message: 'Special instructions cannot exceed 500 characters'
      });
    });

    it('should validate individual order items', () => {
      const invalidData = {
        ...validOrderData,
        items: [
          {
            menuItemId: '',
            quantity: 0,
            specialInstructions: 'a'.repeat(201)
          }
        ]
      };
      const errors = validateOrderData(invalidData);
      
      expect(errors).toContainEqual({
        field: 'items[0].menuItemId',
        message: 'Menu item ID is required'
      });
      expect(errors).toContainEqual({
        field: 'items[0].quantity',
        message: 'Quantity must be greater than 0'
      });
      expect(errors).toContainEqual({
        field: 'items[0].specialInstructions',
        message: 'Special instructions cannot exceed 200 characters'
      });
    });

    it('should skip validation for update operations', () => {
      const updateData = { items: [] };
      const errors = validateOrderData(updateData as any, true);
      
      expect(errors).toHaveLength(0);
    });
  });

  describe('validateOrderItemData', () => {
    const validItemData = {
      menuItemId: '123e4567-e89b-12d3-a456-426614174000',
      quantity: 2,
      specialInstructions: 'No onions'
    };

    it('should return no errors for valid item data', () => {
      const errors = validateOrderItemData(validItemData);
      expect(errors).toHaveLength(0);
    });

    it('should return error for missing menuItemId', () => {
      const invalidData = { ...validItemData, menuItemId: '' };
      const errors = validateOrderItemData(invalidData);
      
      expect(errors).toContainEqual({
        field: 'menuItemId',
        message: 'Menu item ID is required'
      });
    });

    it('should return error for invalid quantity', () => {
      const invalidData = { ...validItemData, quantity: 0 };
      const errors = validateOrderItemData(invalidData);
      
      expect(errors).toContainEqual({
        field: 'quantity',
        message: 'Quantity must be greater than 0'
      });
    });

    it('should return error for quantity too high', () => {
      const invalidData = { ...validItemData, quantity: 101 };
      const errors = validateOrderItemData(invalidData);
      
      expect(errors).toContainEqual({
        field: 'quantity',
        message: 'Quantity cannot exceed 100'
      });
    });

    it('should return error for special instructions too long', () => {
      const invalidData = { ...validItemData, specialInstructions: 'a'.repeat(201) };
      const errors = validateOrderItemData(invalidData);
      
      expect(errors).toContainEqual({
        field: 'specialInstructions',
        message: 'Special instructions cannot exceed 200 characters'
      });
    });
  });

  describe('validateOrderId', () => {
    it('should return no errors for valid UUID', () => {
      const errors = validateOrderId('123e4567-e89b-12d3-a456-426614174000');
      expect(errors).toHaveLength(0);
    });

    it('should return error for missing order ID', () => {
      const errors = validateOrderId('');
      
      expect(errors).toContainEqual({
        field: 'orderId',
        message: 'Order ID is required'
      });
    });

    it('should return error for invalid UUID format', () => {
      const errors = validateOrderId('invalid-uuid');
      
      expect(errors).toContainEqual({
        field: 'orderId',
        message: 'Invalid order ID format'
      });
    });
  });

  describe('validateRestaurantId', () => {
    it('should return no errors for valid UUID', () => {
      const errors = validateRestaurantId('123e4567-e89b-12d3-a456-426614174000');
      expect(errors).toHaveLength(0);
    });

    it('should return error for missing restaurant ID', () => {
      const errors = validateRestaurantId('');
      
      expect(errors).toContainEqual({
        field: 'restaurantId',
        message: 'Restaurant ID is required'
      });
    });

    it('should return error for invalid UUID format', () => {
      const errors = validateRestaurantId('invalid-uuid');
      
      expect(errors).toContainEqual({
        field: 'restaurantId',
        message: 'Invalid restaurant ID format'
      });
    });
  });

  describe('validatePaginationParams', () => {
    it('should return default values for no params', () => {
      const result = validatePaginationParams();
      
      expect(result.page).toBe(1);
      expect(result.limit).toBe(20);
      expect(result.errors).toHaveLength(0);
    });

    it('should parse valid pagination params', () => {
      const result = validatePaginationParams('2', '50');
      
      expect(result.page).toBe(2);
      expect(result.limit).toBe(50);
      expect(result.errors).toHaveLength(0);
    });

    it('should return error for invalid page', () => {
      const result = validatePaginationParams('0', '20');
      
      expect(result.page).toBe(1);
      expect(result.errors).toContainEqual({
        field: 'page',
        message: 'Page must be a positive integer'
      });
    });

    it('should return error for invalid limit', () => {
      const result = validatePaginationParams('1', '101');
      
      expect(result.limit).toBe(20);
      expect(result.errors).toContainEqual({
        field: 'limit',
        message: 'Limit must be between 1 and 100'
      });
    });

    it('should return error for non-numeric values', () => {
      const result = validatePaginationParams('abc', 'xyz');
      
      expect(result.page).toBe(1);
      expect(result.limit).toBe(20);
      expect(result.errors).toHaveLength(2);
    });
  });
});