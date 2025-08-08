import request from 'supertest';
import express from 'express';
import { menuRoutes } from '../../src/routes/menuRoutes';
import { MenuService } from '../../src/services/menuService';
import { errorHandler } from '../../src/middleware/errorHandler';
import { MenuNotFoundError, MenuValidationError } from '../../src/utils/errors';

// Mock the MenuService
jest.mock('../../src/services/menuService');

describe('Menu Routes Integration Tests', () => {
  let app: express.Application;
  let mockMenuService: jest.Mocked<MenuService>;

  beforeEach(() => {
    app = express();
    app.use(express.json());
    app.use('/api/menu', menuRoutes);
    app.use(errorHandler);

    // Get the mocked instance
    mockMenuService = jest.mocked(MenuService.prototype);
  });

  describe('POST /api/menu/items', () => {
    const validMenuItemData = {
      restaurantId: 'restaurant-123',
      name: 'Chicken Tikka',
      description: 'Delicious grilled chicken',
      price: 15.99,
      categoryId: 'category-123'
    };

    it('should create menu item successfully', async () => {
      const mockMenuItem = { id: 'item-123', ...validMenuItemData };
      mockMenuService.createMenuItem.mockResolvedValue(mockMenuItem as any);

      const response = await request(app)
        .post('/api/menu/items')
        .send(validMenuItemData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockMenuItem);
      expect(mockMenuService.createMenuItem).toHaveBeenCalledWith(validMenuItemData);
    });

    it('should return validation error for invalid data', async () => {
      const invalidData = { name: '', price: -1 };
      mockMenuService.createMenuItem.mockRejectedValue(
        new MenuValidationError('Invalid menu item data', ['Name is required'])
      );

      const response = await request(app)
        .post('/api/menu/items')
        .send(invalidData)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('MENU_VALIDATION_ERROR');
    });
  });

  describe('GET /api/menu/items/:id', () => {
    it('should return menu item by ID', async () => {
      const mockMenuItem = { id: 'item-123', name: 'Chicken Tikka' };
      mockMenuService.getMenuItem.mockResolvedValue(mockMenuItem as any);

      const response = await request(app)
        .get('/api/menu/items/item-123')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockMenuItem);
      expect(mockMenuService.getMenuItem).toHaveBeenCalledWith('item-123');
    });

    it('should return 404 for non-existent item', async () => {
      mockMenuService.getMenuItem.mockRejectedValue(
        new MenuNotFoundError('Menu item not found')
      );

      const response = await request(app)
        .get('/api/menu/items/nonexistent')
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('MENU_NOT_FOUND');
    });
  });

  describe('PUT /api/menu/items/:id', () => {
    const updateData = { name: 'Updated Chicken Tikka', price: 18.99 };

    it('should update menu item successfully', async () => {
      const updatedItem = { id: 'item-123', ...updateData };
      mockMenuService.updateMenuItem.mockResolvedValue(updatedItem as any);

      const response = await request(app)
        .put('/api/menu/items/item-123')
        .send(updateData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(updatedItem);
      expect(mockMenuService.updateMenuItem).toHaveBeenCalledWith('item-123', updateData);
    });
  });

  describe('DELETE /api/menu/items/:id', () => {
    it('should delete menu item successfully', async () => {
      mockMenuService.deleteMenuItem.mockResolvedValue();

      const response = await request(app)
        .delete('/api/menu/items/item-123')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.message).toBe('Menu item deleted successfully');
      expect(mockMenuService.deleteMenuItem).toHaveBeenCalledWith('item-123');
    });
  });

  describe('PATCH /api/menu/items/:id/availability', () => {
    it('should update availability successfully', async () => {
      const updatedItem = { id: 'item-123', isAvailable: false };
      mockMenuService.updateMenuItemAvailability.mockResolvedValue(updatedItem as any);

      const response = await request(app)
        .patch('/api/menu/items/item-123/availability')
        .send({ isAvailable: false })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(updatedItem);
      expect(mockMenuService.updateMenuItemAvailability).toHaveBeenCalledWith('item-123', false);
    });

    it('should return error for invalid availability value', async () => {
      const response = await request(app)
        .patch('/api/menu/items/item-123/availability')
        .send({ isAvailable: 'invalid' })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('INVALID_AVAILABILITY');
    });
  });

  describe('GET /api/menu/restaurant/:restaurantId/items', () => {
    it('should return all menu items for restaurant', async () => {
      const mockItems = [
        { id: 'item-1', name: 'Item 1' },
        { id: 'item-2', name: 'Item 2' }
      ];
      mockMenuService.getMenuItemsByRestaurant.mockResolvedValue(mockItems as any);

      const response = await request(app)
        .get('/api/menu/restaurant/restaurant-123/items')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockItems);
      expect(mockMenuService.getMenuItemsByRestaurant).toHaveBeenCalledWith('restaurant-123');
    });

    it('should return only available items when available=true', async () => {
      const mockItems = [{ id: 'item-1', name: 'Available Item' }];
      mockMenuService.getAvailableMenuItems.mockResolvedValue(mockItems as any);

      const response = await request(app)
        .get('/api/menu/restaurant/restaurant-123/items?available=true')
        .expect(200);

      expect(response.body.data).toEqual(mockItems);
      expect(mockMenuService.getAvailableMenuItems).toHaveBeenCalledWith('restaurant-123');
    });
  });

  describe('GET /api/menu/restaurant/:restaurantId/search', () => {
    it('should search menu items successfully', async () => {
      const mockItems = [{ id: 'item-1', name: 'Chicken Tikka' }];
      mockMenuService.searchMenuItems.mockResolvedValue(mockItems as any);

      const response = await request(app)
        .get('/api/menu/restaurant/restaurant-123/search?q=chicken')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockItems);
      expect(mockMenuService.searchMenuItems).toHaveBeenCalledWith('restaurant-123', 'chicken');
    });

    it('should return error for missing search term', async () => {
      const response = await request(app)
        .get('/api/menu/restaurant/restaurant-123/search')
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('MISSING_SEARCH_TERM');
    });
  });

  describe('GET /api/menu/restaurant/:restaurantId/price-range', () => {
    it('should return items in price range', async () => {
      const mockItems = [{ id: 'item-1', price: 15.99 }];
      mockMenuService.getMenuItemsByPriceRange.mockResolvedValue(mockItems as any);

      const response = await request(app)
        .get('/api/menu/restaurant/restaurant-123/price-range?minPrice=10&maxPrice=20')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockItems);
      expect(mockMenuService.getMenuItemsByPriceRange).toHaveBeenCalledWith('restaurant-123', 10, 20);
    });

    it('should return error for invalid price range', async () => {
      const response = await request(app)
        .get('/api/menu/restaurant/restaurant-123/price-range?minPrice=invalid&maxPrice=20')
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('INVALID_PRICE_RANGE');
    });
  });

  describe('GET /api/menu/category/:categoryId/items', () => {
    it('should return items by category', async () => {
      const mockItems = [{ id: 'item-1', categoryId: 'category-123' }];
      mockMenuService.getMenuItemsByCategory.mockResolvedValue(mockItems as any);

      const response = await request(app)
        .get('/api/menu/category/category-123/items')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockItems);
      expect(mockMenuService.getMenuItemsByCategory).toHaveBeenCalledWith('category-123');
    });
  });

  describe('GET /api/menu/restaurant/:restaurantId/full-menu', () => {
    it('should return full menu with categories and items', async () => {
      const mockMenu = {
        categories: [{ id: 'category-1', name: 'Appetizers' }],
        items: [{ id: 'item-1', name: 'Spring Rolls' }]
      };
      mockMenuService.getFullMenu.mockResolvedValue(mockMenu as any);

      const response = await request(app)
        .get('/api/menu/restaurant/restaurant-123/full-menu')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockMenu);
      expect(mockMenuService.getFullMenu).toHaveBeenCalledWith('restaurant-123');
    });
  });
});