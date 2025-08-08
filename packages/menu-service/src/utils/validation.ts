import { CreateMenuItemData, UpdateMenuItemData, CreateMenuCategoryData, UpdateMenuCategoryData } from '@restaurant/shared';

export function validateMenuItemData(
  data: Partial<CreateMenuItemData | UpdateMenuItemData>, 
  isCreate: boolean = true
): string[] {
  const errors: string[] = [];

  // Required fields for creation
  if (isCreate) {
    if (!data.restaurantId) {
      errors.push('Restaurant ID is required');
    }
    if (!data.name || data.name.trim().length === 0) {
      errors.push('Menu item name is required');
    }
    if (data.price === undefined || data.price === null) {
      errors.push('Price is required');
    }
  }

  // Validate name
  if (data.name !== undefined) {
    if (typeof data.name !== 'string' || data.name.trim().length === 0) {
      errors.push('Menu item name must be a non-empty string');
    } else if (data.name.length > 255) {
      errors.push('Menu item name must be less than 255 characters');
    }
  }

  // Validate description
  if (data.description !== undefined && data.description !== null) {
    if (typeof data.description !== 'string') {
      errors.push('Description must be a string');
    } else if (data.description.length > 1000) {
      errors.push('Description must be less than 1000 characters');
    }
  }

  // Validate price
  if (data.price !== undefined) {
    if (typeof data.price !== 'number' || data.price < 0) {
      errors.push('Price must be a non-negative number');
    } else if (data.price > 999999.99) {
      errors.push('Price must be less than 999999.99');
    }
  }

  // Validate preparation time
  if (data.preparationTime !== undefined && data.preparationTime !== null) {
    if (typeof data.preparationTime !== 'number' || data.preparationTime < 0) {
      errors.push('Preparation time must be a non-negative number');
    } else if (data.preparationTime > 1440) { // 24 hours in minutes
      errors.push('Preparation time must be less than 1440 minutes (24 hours)');
    }
  }

  // Validate availability
  if (data.isAvailable !== undefined && typeof data.isAvailable !== 'boolean') {
    errors.push('Availability must be a boolean value');
  }

  // Validate image URL
  if (data.imageUrl !== undefined && data.imageUrl !== null) {
    if (typeof data.imageUrl !== 'string') {
      errors.push('Image URL must be a string');
    } else if (data.imageUrl.length > 500) {
      errors.push('Image URL must be less than 500 characters');
    } else if (data.imageUrl && !isValidUrl(data.imageUrl)) {
      errors.push('Image URL must be a valid URL');
    }
  }

  // Validate nutritional info
  if (data.nutritionalInfo !== undefined && data.nutritionalInfo !== null) {
    if (typeof data.nutritionalInfo !== 'object') {
      errors.push('Nutritional info must be an object');
    }
  }

  // Validate allergen info
  if (data.allergenInfo !== undefined && data.allergenInfo !== null) {
    if (!Array.isArray(data.allergenInfo)) {
      errors.push('Allergen info must be an array');
    } else {
      for (const allergen of data.allergenInfo) {
        if (typeof allergen !== 'string') {
          errors.push('All allergen items must be strings');
          break;
        }
      }
    }
  }

  return errors;
}

export function validateCategoryData(
  data: Partial<CreateMenuCategoryData | UpdateMenuCategoryData>, 
  isCreate: boolean = true
): string[] {
  const errors: string[] = [];

  // Required fields for creation
  if (isCreate) {
    if (!data.restaurantId) {
      errors.push('Restaurant ID is required');
    }
    if (!data.name || data.name.trim().length === 0) {
      errors.push('Category name is required');
    }
  }

  // Validate name
  if (data.name !== undefined) {
    if (typeof data.name !== 'string' || data.name.trim().length === 0) {
      errors.push('Category name must be a non-empty string');
    } else if (data.name.length > 100) {
      errors.push('Category name must be less than 100 characters');
    }
  }

  // Validate description
  if (data.description !== undefined && data.description !== null) {
    if (typeof data.description !== 'string') {
      errors.push('Description must be a string');
    } else if (data.description.length > 500) {
      errors.push('Description must be less than 500 characters');
    }
  }

  // Validate display order
  if (data.displayOrder !== undefined && data.displayOrder !== null) {
    if (typeof data.displayOrder !== 'number' || data.displayOrder < 0) {
      errors.push('Display order must be a non-negative number');
    }
  }

  // Validate active status
  if (data.isActive !== undefined && typeof data.isActive !== 'boolean') {
    errors.push('Active status must be a boolean value');
  }

  return errors;
}

function isValidUrl(string: string): boolean {
  try {
    new URL(string);
    return true;
  } catch (_) {
    return false;
  }
}

export function validatePaginationParams(page?: string, limit?: string): {
  page: number;
  limit: number;
  errors: string[];
} {
  const errors: string[] = [];
  let parsedPage = 1;
  let parsedLimit = 10;

  if (page !== undefined) {
    parsedPage = parseInt(page, 10);
    if (isNaN(parsedPage) || parsedPage < 1) {
      errors.push('Page must be a positive integer');
      parsedPage = 1;
    }
  }

  if (limit !== undefined) {
    parsedLimit = parseInt(limit, 10);
    if (isNaN(parsedLimit) || parsedLimit < 1 || parsedLimit > 100) {
      errors.push('Limit must be a positive integer between 1 and 100');
      parsedLimit = 10;
    }
  }

  return { page: parsedPage, limit: parsedLimit, errors };
}