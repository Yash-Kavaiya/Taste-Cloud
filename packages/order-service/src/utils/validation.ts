import { CreateOrderRequest } from '../services/orderService';

export interface ValidationError {
  field: string;
  message: string;
}

export function validateOrderData(data: CreateOrderRequest, isUpdate: boolean = false): ValidationError[] {
  const errors: ValidationError[] = [];

  if (!isUpdate) {
    if (!data.restaurantId) {
      errors.push({ field: 'restaurantId', message: 'Restaurant ID is required' });
    }

    if (!data.staffId) {
      errors.push({ field: 'staffId', message: 'Staff ID is required' });
    }

    if (!data.items || !Array.isArray(data.items) || data.items.length === 0) {
      errors.push({ field: 'items', message: 'At least one order item is required' });
    }
  }

  if (data.items && Array.isArray(data.items)) {
    data.items.forEach((item, index) => {
      const itemErrors = validateOrderItemData(item);
      itemErrors.forEach(error => {
        errors.push({
          field: `items[${index}].${error.field}`,
          message: error.message
        });
      });
    });
  }

  if (data.specialInstructions && data.specialInstructions.length > 500) {
    errors.push({ field: 'specialInstructions', message: 'Special instructions cannot exceed 500 characters' });
  }

  return errors;
}

export function validateOrderItemData(data: {
  menuItemId: string;
  quantity: number;
  specialInstructions?: string;
}): ValidationError[] {
  const errors: ValidationError[] = [];

  if (!data.menuItemId) {
    errors.push({ field: 'menuItemId', message: 'Menu item ID is required' });
  }

  if (!data.quantity || data.quantity <= 0) {
    errors.push({ field: 'quantity', message: 'Quantity must be greater than 0' });
  }

  if (data.quantity && data.quantity > 100) {
    errors.push({ field: 'quantity', message: 'Quantity cannot exceed 100' });
  }

  if (data.specialInstructions && data.specialInstructions.length > 200) {
    errors.push({ field: 'specialInstructions', message: 'Special instructions cannot exceed 200 characters' });
  }

  return errors;
}

export function validateOrderId(orderId: string): ValidationError[] {
  const errors: ValidationError[] = [];

  if (!orderId) {
    errors.push({ field: 'orderId', message: 'Order ID is required' });
  }

  // Basic UUID validation
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (orderId && !uuidRegex.test(orderId)) {
    errors.push({ field: 'orderId', message: 'Invalid order ID format' });
  }

  return errors;
}

export function validateRestaurantId(restaurantId: string): ValidationError[] {
  const errors: ValidationError[] = [];

  if (!restaurantId) {
    errors.push({ field: 'restaurantId', message: 'Restaurant ID is required' });
  }

  // Basic UUID validation
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (restaurantId && !uuidRegex.test(restaurantId)) {
    errors.push({ field: 'restaurantId', message: 'Invalid restaurant ID format' });
  }

  return errors;
}

export function validatePaginationParams(page?: string, limit?: string): {
  page: number;
  limit: number;
  errors: ValidationError[];
} {
  const errors: ValidationError[] = [];
  let parsedPage = 1;
  let parsedLimit = 20;

  if (page) {
    parsedPage = parseInt(page, 10);
    if (isNaN(parsedPage) || parsedPage < 1) {
      errors.push({ field: 'page', message: 'Page must be a positive integer' });
      parsedPage = 1;
    }
  }

  if (limit) {
    parsedLimit = parseInt(limit, 10);
    if (isNaN(parsedLimit) || parsedLimit < 1 || parsedLimit > 100) {
      errors.push({ field: 'limit', message: 'Limit must be between 1 and 100' });
      parsedLimit = 20;
    }
  }

  return { page: parsedPage, limit: parsedLimit, errors };
}