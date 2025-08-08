import { validateMenuItemData, validateCategoryData, validatePaginationParams } from '../../src/utils/validation';

describe('Validation Utils', () => {
  describe('validateMenuItemData', () => {
    describe('for creation (isCreate = true)', () => {
      it('should return no errors for valid menu item data', () => {
        const validData = {
          restaurantId: 'restaurant-123',
          name: 'Chicken Tikka',
          description: 'Delicious grilled chicken',
          price: 15.99,
          preparationTime: 20,
          isAvailable: true,
          imageUrl: 'https://example.com/image.jpg',
          nutritionalInfo: { calories: 300, protein: 25 },
          allergenInfo: ['dairy', 'nuts']
        };

        const errors = validateMenuItemData(validData, true);
        expect(errors).toHaveLength(0);
      });

      it('should return errors for missing required fields', () => {
        const invalidData = {};
        const errors = validateMenuItemData(invalidData, true);
        
        expect(errors).toContain('Restaurant ID is required');
        expect(errors).toContain('Menu item name is required');
        expect(errors).toContain('Price is required');
      });

      it('should validate name constraints', () => {
        const testCases = [
          { name: '', expectedError: 'Menu item name must be a non-empty string' },
          { name: '   ', expectedError: 'Menu item name must be a non-empty string' },
          { name: 'a'.repeat(256), expectedError: 'Menu item name must be less than 255 characters' },
          { name: 123, expectedError: 'Menu item name must be a non-empty string' }
        ];

        testCases.forEach(({ name, expectedError }) => {
          const data = { restaurantId: 'test', name, price: 10 };
          const errors = validateMenuItemData(data, true);
          expect(errors).toContain(expectedError);
        });
      });

      it('should validate price constraints', () => {
        const testCases = [
          { price: -1, expectedError: 'Price must be a non-negative number' },
          { price: 'invalid', expectedError: 'Price must be a non-negative number' },
          { price: 1000000, expectedError: 'Price must be less than 999999.99' }
        ];

        testCases.forEach(({ price, expectedError }) => {
          const data = { restaurantId: 'test', name: 'Test Item', price };
          const errors = validateMenuItemData(data, true);
          expect(errors).toContain(expectedError);
        });
      });

      it('should validate preparation time constraints', () => {
        const testCases = [
          { preparationTime: -1, expectedError: 'Preparation time must be a non-negative number' },
          { preparationTime: 1441, expectedError: 'Preparation time must be less than 1440 minutes (24 hours)' },
          { preparationTime: 'invalid', expectedError: 'Preparation time must be a non-negative number' }
        ];

        testCases.forEach(({ preparationTime, expectedError }) => {
          const data = { restaurantId: 'test', name: 'Test Item', price: 10, preparationTime };
          const errors = validateMenuItemData(data, true);
          expect(errors).toContain(expectedError);
        });
      });

      it('should validate image URL format', () => {
        const testCases = [
          { imageUrl: 'invalid-url', expectedError: 'Image URL must be a valid URL' },
          { imageUrl: 'a'.repeat(501), expectedError: 'Image URL must be less than 500 characters' },
          { imageUrl: 123, expectedError: 'Image URL must be a string' }
        ];

        testCases.forEach(({ imageUrl, expectedError }) => {
          const data = { restaurantId: 'test', name: 'Test Item', price: 10, imageUrl };
          const errors = validateMenuItemData(data, true);
          expect(errors).toContain(expectedError);
        });
      });

      it('should validate allergen info format', () => {
        const data = { 
          restaurantId: 'test', 
          name: 'Test Item', 
          price: 10, 
          allergenInfo: ['dairy', 123, 'nuts'] 
        };
        const errors = validateMenuItemData(data, true);
        expect(errors).toContain('All allergen items must be strings');
      });
    });

    describe('for updates (isCreate = false)', () => {
      it('should not require restaurantId, name, or price for updates', () => {
        const updateData = { description: 'Updated description' };
        const errors = validateMenuItemData(updateData, false);
        expect(errors).toHaveLength(0);
      });

      it('should still validate provided fields', () => {
        const updateData = { price: -1 };
        const errors = validateMenuItemData(updateData, false);
        expect(errors).toContain('Price must be a non-negative number');
      });
    });
  });

  describe('validateCategoryData', () => {
    describe('for creation (isCreate = true)', () => {
      it('should return no errors for valid category data', () => {
        const validData = {
          restaurantId: 'restaurant-123',
          name: 'Appetizers',
          description: 'Starter dishes',
          displayOrder: 1,
          isActive: true
        };

        const errors = validateCategoryData(validData, true);
        expect(errors).toHaveLength(0);
      });

      it('should return errors for missing required fields', () => {
        const invalidData = {};
        const errors = validateCategoryData(invalidData, true);
        
        expect(errors).toContain('Restaurant ID is required');
        expect(errors).toContain('Category name is required');
      });

      it('should validate name constraints', () => {
        const testCases = [
          { name: '', expectedError: 'Category name must be a non-empty string' },
          { name: '   ', expectedError: 'Category name must be a non-empty string' },
          { name: 'a'.repeat(101), expectedError: 'Category name must be less than 100 characters' }
        ];

        testCases.forEach(({ name, expectedError }) => {
          const data = { restaurantId: 'test', name };
          const errors = validateCategoryData(data, true);
          expect(errors).toContain(expectedError);
        });
      });

      it('should validate display order constraints', () => {
        const data = { restaurantId: 'test', name: 'Test Category', displayOrder: -1 };
        const errors = validateCategoryData(data, true);
        expect(errors).toContain('Display order must be a non-negative number');
      });
    });
  });

  describe('validatePaginationParams', () => {
    it('should return default values for undefined params', () => {
      const result = validatePaginationParams(undefined, undefined);
      expect(result.page).toBe(1);
      expect(result.limit).toBe(10);
      expect(result.errors).toHaveLength(0);
    });

    it('should validate page parameter', () => {
      const result = validatePaginationParams('0', '10');
      expect(result.page).toBe(1);
      expect(result.errors).toContain('Page must be a positive integer');
    });

    it('should validate limit parameter', () => {
      const result = validatePaginationParams('1', '101');
      expect(result.limit).toBe(10);
      expect(result.errors).toContain('Limit must be a positive integer between 1 and 100');
    });

    it('should parse valid parameters correctly', () => {
      const result = validatePaginationParams('2', '25');
      expect(result.page).toBe(2);
      expect(result.limit).toBe(25);
      expect(result.errors).toHaveLength(0);
    });
  });
});