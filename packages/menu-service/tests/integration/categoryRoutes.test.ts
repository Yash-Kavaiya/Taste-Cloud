import request from 'supertest';
import express from 'express';
import { categoryRoutes } from '../../src/routes/categoryRoutes';
import { MenuService } from '../../src/services/menuService';
import { errorHandler } from '../../src/middleware/errorHandler';
import { MenuNotFoundError, MenuValidationError } from '../../src/utils/errors';

// Mock the MenuService
jest.mock('../../src/services/menuService');

describe('Category Routes Integration Tests', () => {
  let app: express.Application;
  let mockMenuService: jest.Mocked<MenuService>;

  beforeEach(() => {
    app = express();
    app.use(express.json());
    app.use('/api/categories', categoryRoutes);
    app.use(errorHandler);

    // Get the mocked instance
    mockMenuService = jest.mocked(MenuService.prototype);
  });

  describe('POST /api/categories', () => {
    const validCategoryData = {
      restaurantId: 'restaurant-123',
      name: 'Appetizers',
      description: 'Starter dishes',
      displayOrder: 1
    };

    it('should create category successfully', async () => {
      const mockCategory = { id: 'category-123', ...validCategoryData };
      mockMenuService.createCategory.mockResolvedValue(mockCategory as any);

      const response = await request(app)
        .post('/api/categories')
        .send(validCategoryData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockCategory);
      expect(mockMenuService.createCategory).toHaveBeenCalledWith(validCategoryData);
    });

    it('should return validation error for invalid data', async () => {
      const invalidData = { name: '', restaurantId: '' };
      mockMenuService.createCategory.mockRejectedValue(
        new MenuValidationError('Invalid category data', ['Name is required'])
      );

      const response = await request(app)
        .post('/api/categories')
        .send(invalidData)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('MENU_VALIDATION_ERROR');
    });
  });

  describe('GET /api/categories/:id', () => {
    it('should return category by ID', async () => {
      const mockCategory = { id: 'category-123', name: 'Appetizers' };
      mockMenuService.getCategory.mockResolvedValue(mockCategory as any);

      const response = await request(app)
        .get('/api/categories/category-123')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockCategory);
      expect(mockMenuService.getCategory).toHaveBeenCalledWith('category-123');
    });

    it('should return 404 for non-existent category', async () => {
      mockMenuService.getCategory.mockRejectedValue(
        new MenuNotFoundError('Category not found')
      );

      const response = await request(app)
        .get('/api/categories/nonexistent')
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('MENU_NOT_FOUND');
    });
  });

  describe('PUT /api/categories/:id', () => {
    const updateData = { name: 'Updated Appetizers', description: 'Updated description' };

    it('should update category successfully', async () => {
      const updatedCategory = { id: 'category-123', ...updateData };
      mockMenuService.updateCategory.mockResolvedValue(updatedCategory as any);

      const response = await request(app)
        .put('/api/categories/category-123')
        .send(updateData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(updatedCategory);
      expect(mockMenuService.updateCategory).toHaveBeenCalledWith('category-123', updateData);
    });
  });

  describe('DELETE /api/categories/:id', () => {
    it('should delete category successfully', async () => {
      mockMenuService.deleteCategory.mockResolvedValue();

      const response = await request(app)
        .delete('/api/categories/category-123')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.message).toBe('Category deleted successfully');
      expect(mockMenuService.deleteCategory).toHaveBeenCalledWith('category-123');
    });

    it('should return error when category has menu items', async () => {
      mockMenuService.deleteCategory.mockRejectedValue(
        new MenuValidationError('Cannot delete category with existing menu items')
      );

      const response = await request(app)
        .delete('/api/categories/category-123')
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('MENU_VALIDATION_ERROR');
    });
  });

  describe('GET /api/categories/restaurant/:restaurantId', () => {
    it('should return all categories for restaurant', async () => {
      const mockCategories = [
        { id: 'category-1', name: 'Appetizers' },
        { id: 'category-2', name: 'Main Course' }
      ];
      mockMenuService.getCategoriesByRestaurant.mockResolvedValue(mockCategories as any);

      const response = await request(app)
        .get('/api/categories/restaurant/restaurant-123')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockCategories);
      expect(mockMenuService.getCategoriesByRestaurant).toHaveBeenCalledWith('restaurant-123');
    });

    it('should return only active categories when active=true', async () => {
      const mockCategories = [{ id: 'category-1', name: 'Active Category' }];
      mockMenuService.getActiveCategories.mockResolvedValue(mockCategories as any);

      const response = await request(app)
        .get('/api/categories/restaurant/restaurant-123?active=true')
        .expect(200);

      expect(response.body.data).toEqual(mockCategories);
      expect(mockMenuService.getActiveCategories).toHaveBeenCalledWith('restaurant-123');
    });
  });

  describe('PUT /api/categories/restaurant/:restaurantId/reorder', () => {
    const categoryOrders = [
      { id: 'category-1', displayOrder: 1 },
      { id: 'category-2', displayOrder: 2 }
    ];

    it('should reorder categories successfully', async () => {
      mockMenuService.reorderCategories.mockResolvedValue();

      const response = await request(app)
        .put('/api/categories/restaurant/restaurant-123/reorder')
        .send({ categoryOrders })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.message).toBe('Categories reordered successfully');
      expect(mockMenuService.reorderCategories).toHaveBeenCalledWith('restaurant-123', categoryOrders);
    });

    it('should return error for invalid category orders format', async () => {
      const response = await request(app)
        .put('/api/categories/restaurant/restaurant-123/reorder')
        .send({ categoryOrders: 'invalid' })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('INVALID_CATEGORY_ORDERS');
    });

    it('should return error for invalid category order structure', async () => {
      const invalidOrders = [{ id: 'category-1' }]; // missing displayOrder

      const response = await request(app)
        .put('/api/categories/restaurant/restaurant-123/reorder')
        .send({ categoryOrders: invalidOrders })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('INVALID_CATEGORY_ORDER_STRUCTURE');
    });
  });
});