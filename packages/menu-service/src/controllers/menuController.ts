import { Request, Response, NextFunction } from 'express';
import { MenuService } from '../services/menuService';
import { DatabaseConnection } from '@restaurant/shared';
import { ApiResponse } from '@restaurant/shared';
import { MenuError } from '../utils/errors';
import { validatePaginationParams } from '../utils/validation';

export class MenuController {
  private menuService: MenuService;

  constructor() {
    const db = new DatabaseConnection();
    this.menuService = new MenuService(db);
  }

  // Create menu item
  createMenuItem = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const menuItem = await this.menuService.createMenuItem(req.body);
      
      const response: ApiResponse = {
        success: true,
        data: menuItem,
        timestamp: new Date().toISOString(),
        requestId: req.headers['x-request-id'] as string || 'unknown'
      };
      
      res.status(201).json(response);
    } catch (error) {
      next(error);
    }
  };

  // Get menu item by ID
  getMenuItem = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { id } = req.params;
      const menuItem = await this.menuService.getMenuItem(id);
      
      const response: ApiResponse = {
        success: true,
        data: menuItem,
        timestamp: new Date().toISOString(),
        requestId: req.headers['x-request-id'] as string || 'unknown'
      };
      
      res.json(response);
    } catch (error) {
      next(error);
    }
  };

  // Update menu item
  updateMenuItem = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { id } = req.params;
      const menuItem = await this.menuService.updateMenuItem(id, req.body);
      
      const response: ApiResponse = {
        success: true,
        data: menuItem,
        timestamp: new Date().toISOString(),
        requestId: req.headers['x-request-id'] as string || 'unknown'
      };
      
      res.json(response);
    } catch (error) {
      next(error);
    }
  };

  // Delete menu item
  deleteMenuItem = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { id } = req.params;
      await this.menuService.deleteMenuItem(id);
      
      const response: ApiResponse = {
        success: true,
        data: { message: 'Menu item deleted successfully' },
        timestamp: new Date().toISOString(),
        requestId: req.headers['x-request-id'] as string || 'unknown'
      };
      
      res.json(response);
    } catch (error) {
      next(error);
    }
  };

  // Get menu items by restaurant
  getMenuItemsByRestaurant = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { restaurantId } = req.params;
      const { available } = req.query;
      
      let menuItems;
      if (available === 'true') {
        menuItems = await this.menuService.getAvailableMenuItems(restaurantId);
      } else {
        menuItems = await this.menuService.getMenuItemsByRestaurant(restaurantId);
      }
      
      const response: ApiResponse = {
        success: true,
        data: menuItems,
        timestamp: new Date().toISOString(),
        requestId: req.headers['x-request-id'] as string || 'unknown'
      };
      
      res.json(response);
    } catch (error) {
      next(error);
    }
  };

  // Update menu item availability
  updateMenuItemAvailability = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { id } = req.params;
      const { isAvailable } = req.body;
      
      if (typeof isAvailable !== 'boolean') {
        throw new MenuError('isAvailable must be a boolean value', 400, 'INVALID_AVAILABILITY');
      }
      
      const menuItem = await this.menuService.updateMenuItemAvailability(id, isAvailable);
      
      const response: ApiResponse = {
        success: true,
        data: menuItem,
        timestamp: new Date().toISOString(),
        requestId: req.headers['x-request-id'] as string || 'unknown'
      };
      
      res.json(response);
    } catch (error) {
      next(error);
    }
  };

  // Search menu items
  searchMenuItems = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { restaurantId } = req.params;
      const { q: searchTerm } = req.query;
      
      if (!searchTerm || typeof searchTerm !== 'string') {
        throw new MenuError('Search term is required', 400, 'MISSING_SEARCH_TERM');
      }
      
      const menuItems = await this.menuService.searchMenuItems(restaurantId, searchTerm);
      
      const response: ApiResponse = {
        success: true,
        data: menuItems,
        timestamp: new Date().toISOString(),
        requestId: req.headers['x-request-id'] as string || 'unknown'
      };
      
      res.json(response);
    } catch (error) {
      next(error);
    }
  };

  // Get menu items by price range
  getMenuItemsByPriceRange = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { restaurantId } = req.params;
      const { minPrice, maxPrice } = req.query;
      
      const min = parseFloat(minPrice as string);
      const max = parseFloat(maxPrice as string);
      
      if (isNaN(min) || isNaN(max)) {
        throw new MenuError('Valid minPrice and maxPrice are required', 400, 'INVALID_PRICE_RANGE');
      }
      
      const menuItems = await this.menuService.getMenuItemsByPriceRange(restaurantId, min, max);
      
      const response: ApiResponse = {
        success: true,
        data: menuItems,
        timestamp: new Date().toISOString(),
        requestId: req.headers['x-request-id'] as string || 'unknown'
      };
      
      res.json(response);
    } catch (error) {
      next(error);
    }
  };

  // Get menu items by category
  getMenuItemsByCategory = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { categoryId } = req.params;
      const menuItems = await this.menuService.getMenuItemsByCategory(categoryId);
      
      const response: ApiResponse = {
        success: true,
        data: menuItems,
        timestamp: new Date().toISOString(),
        requestId: req.headers['x-request-id'] as string || 'unknown'
      };
      
      res.json(response);
    } catch (error) {
      next(error);
    }
  };

  // Get full menu with categories
  getFullMenu = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { restaurantId } = req.params;
      const menu = await this.menuService.getFullMenu(restaurantId);
      
      const response: ApiResponse = {
        success: true,
        data: menu,
        timestamp: new Date().toISOString(),
        requestId: req.headers['x-request-id'] as string || 'unknown'
      };
      
      res.json(response);
    } catch (error) {
      next(error);
    }
  };

  // Get available menu items only
  getAvailableMenuItems = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { restaurantId } = req.params;
      const menuItems = await this.menuService.getAvailableMenuItems(restaurantId);
      
      const response: ApiResponse = {
        success: true,
        data: menuItems,
        timestamp: new Date().toISOString(),
        requestId: req.headers['x-request-id'] as string || 'unknown'
      };
      
      res.json(response);
    } catch (error) {
      next(error);
    }
  };

  // Get unavailable menu items
  getUnavailableItems = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { restaurantId } = req.params;
      const menuItems = await this.menuService.getUnavailableItems(restaurantId);
      
      const response: ApiResponse = {
        success: true,
        data: menuItems,
        timestamp: new Date().toISOString(),
        requestId: req.headers['x-request-id'] as string || 'unknown'
      };
      
      res.json(response);
    } catch (error) {
      next(error);
    }
  };

  // Get available menu with categories
  getAvailableMenuWithCategories = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { restaurantId } = req.params;
      const menu = await this.menuService.getAvailableMenuWithCategories(restaurantId);
      
      const response: ApiResponse = {
        success: true,
        data: menu,
        timestamp: new Date().toISOString(),
        requestId: req.headers['x-request-id'] as string || 'unknown'
      };
      
      res.json(response);
    } catch (error) {
      next(error);
    }
  };

  // Toggle seasonal menu
  toggleSeasonalMenu = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { restaurantId, menuId } = req.params;
      const { isActive } = req.body;
      
      if (typeof isActive !== 'boolean') {
        throw new MenuError('isActive must be a boolean value', 400, 'INVALID_ACTIVE_STATUS');
      }
      
      const menuItem = await this.menuService.toggleSeasonalMenu(restaurantId, menuId, isActive);
      
      const response: ApiResponse = {
        success: true,
        data: menuItem,
        timestamp: new Date().toISOString(),
        requestId: req.headers['x-request-id'] as string || 'unknown'
      };
      
      res.json(response);
    } catch (error) {
      next(error);
    }
  };

  // Bulk update availability
  bulkUpdateAvailability = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { restaurantId } = req.params;
      const { updates } = req.body;
      
      if (!Array.isArray(updates)) {
        throw new MenuError('updates must be an array', 400, 'INVALID_UPDATES_FORMAT');
      }
      
      await this.menuService.bulkUpdateAvailability(restaurantId, updates);
      
      const response: ApiResponse = {
        success: true,
        data: { message: 'Availability updated for all items successfully' },
        timestamp: new Date().toISOString(),
        requestId: req.headers['x-request-id'] as string || 'unknown'
      };
      
      res.json(response);
    } catch (error) {
      next(error);
    }
  };

  // Update inventory-based availability
  updateInventoryBasedAvailability = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { restaurantId } = req.params;
      const { inventoryData } = req.body;
      
      if (!inventoryData || typeof inventoryData !== 'object') {
        throw new MenuError('inventoryData must be an object', 400, 'INVALID_INVENTORY_DATA');
      }
      
      await this.menuService.updateInventoryBasedAvailability(restaurantId, inventoryData);
      
      const response: ApiResponse = {
        success: true,
        data: { message: 'Menu availability updated based on inventory' },
        timestamp: new Date().toISOString(),
        requestId: req.headers['x-request-id'] as string || 'unknown'
      };
      
      res.json(response);
    } catch (error) {
      next(error);
    }
  };

  // Schedule seasonal availability
  scheduleSeasonalAvailability = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { restaurantId, itemId } = req.params;
      const { startDate, endDate, isAvailable } = req.body;
      
      if (!startDate || !endDate || typeof isAvailable !== 'boolean') {
        throw new MenuError('startDate, endDate, and isAvailable are required', 400, 'INVALID_SCHEDULE_DATA');
      }
      
      const schedule = {
        startDate: new Date(startDate),
        endDate: new Date(endDate),
        isAvailable
      };
      
      await this.menuService.scheduleSeasonalAvailability(restaurantId, itemId, schedule);
      
      const response: ApiResponse = {
        success: true,
        data: { message: 'Seasonal availability scheduled successfully' },
        timestamp: new Date().toISOString(),
        requestId: req.headers['x-request-id'] as string || 'unknown'
      };
      
      res.json(response);
    } catch (error) {
      next(error);
    }
  };

  // Update menu item price
  updateMenuItemPrice = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { id } = req.params;
      const { price } = req.body;
      
      if (typeof price !== 'number' || price < 0) {
        throw new MenuError('Valid price is required and must be non-negative', 400, 'INVALID_PRICE');
      }
      
      const menuItem = await this.menuService.updateMenuItemPrice(id, price);
      
      const response: ApiResponse = {
        success: true,
        data: menuItem,
        timestamp: new Date().toISOString(),
        requestId: req.headers['x-request-id'] as string || 'unknown'
      };
      
      res.json(response);
    } catch (error) {
      next(error);
    }
  };

  // Bulk update prices
  bulkUpdatePrices = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { restaurantId } = req.params;
      const { priceUpdates } = req.body;
      
      if (!Array.isArray(priceUpdates)) {
        throw new MenuError('priceUpdates must be an array', 400, 'INVALID_PRICE_UPDATES_FORMAT');
      }
      
      await this.menuService.bulkUpdatePrices(restaurantId, priceUpdates);
      
      const response: ApiResponse = {
        success: true,
        data: { message: 'Prices updated successfully' },
        timestamp: new Date().toISOString(),
        requestId: req.headers['x-request-id'] as string || 'unknown'
      };
      
      res.json(response);
    } catch (error) {
      next(error);
    }
  };

  // Apply percentage discount
  applyPercentageDiscount = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { restaurantId } = req.params;
      const { categoryId, discountPercentage } = req.body;
      
      if (typeof discountPercentage !== 'number' || discountPercentage < 0 || discountPercentage > 100) {
        throw new MenuError('Valid discount percentage (0-100) is required', 400, 'INVALID_DISCOUNT_PERCENTAGE');
      }
      
      await this.menuService.applyPercentageDiscount(restaurantId, categoryId || null, discountPercentage);
      
      const response: ApiResponse = {
        success: true,
        data: { message: 'Discount applied successfully' },
        timestamp: new Date().toISOString(),
        requestId: req.headers['x-request-id'] as string || 'unknown'
      };
      
      res.json(response);
    } catch (error) {
      next(error);
    }
  };

  // Create special offer
  createSpecialOffer = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { restaurantId } = req.params;
      const offer = req.body;
      
      if (!offer.name || !offer.discountType || typeof offer.discountValue !== 'number') {
        throw new MenuError('name, discountType, and discountValue are required', 400, 'INVALID_OFFER_DATA');
      }
      
      const createdOffer = await this.menuService.createSpecialOffer(restaurantId, offer);
      
      const response: ApiResponse = {
        success: true,
        data: createdOffer,
        timestamp: new Date().toISOString(),
        requestId: req.headers['x-request-id'] as string || 'unknown'
      };
      
      res.status(201).json(response);
    } catch (error) {
      next(error);
    }
  };

  // Create combo offer
  createComboOffer = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { restaurantId } = req.params;
      const combo = req.body;
      
      if (!combo.name || !combo.items || !Array.isArray(combo.items) || typeof combo.comboPrice !== 'number') {
        throw new MenuError('name, items array, and comboPrice are required', 400, 'INVALID_COMBO_DATA');
      }
      
      const createdCombo = await this.menuService.createComboOffer(restaurantId, combo);
      
      const response: ApiResponse = {
        success: true,
        data: createdCombo,
        timestamp: new Date().toISOString(),
        requestId: req.headers['x-request-id'] as string || 'unknown'
      };
      
      res.status(201).json(response);
    } catch (error) {
      next(error);
    }
  };

  // Get active promotions
  getActivePromotions = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { restaurantId } = req.params;
      const promotions = await this.menuService.getActivePromotions(restaurantId);
      
      const response: ApiResponse = {
        success: true,
        data: promotions,
        timestamp: new Date().toISOString(),
        requestId: req.headers['x-request-id'] as string || 'unknown'
      };
      
      res.json(response);
    } catch (error) {
      next(error);
    }
  };

  // Calculate discounted price
  calculateDiscountedPrice = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { originalPrice, discountType, discountValue } = req.body;
      
      if (typeof originalPrice !== 'number' || !discountType || typeof discountValue !== 'number') {
        throw new MenuError('originalPrice, discountType, and discountValue are required', 400, 'INVALID_CALCULATION_DATA');
      }
      
      const discountedPrice = await this.menuService.calculateDiscountedPrice(originalPrice, discountType, discountValue);
      
      const response: ApiResponse = {
        success: true,
        data: { originalPrice, discountedPrice, savings: originalPrice - discountedPrice },
        timestamp: new Date().toISOString(),
        requestId: req.headers['x-request-id'] as string || 'unknown'
      };
      
      res.json(response);
    } catch (error) {
      next(error);
    }
  };
}