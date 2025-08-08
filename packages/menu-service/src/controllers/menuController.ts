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
}