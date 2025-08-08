import { Request, Response, NextFunction } from 'express';
import { MenuService } from '../services/menuService';
import { DatabaseConnection } from '@restaurant/shared';
import { ApiResponse } from '@restaurant/shared';
import { MenuError } from '../utils/errors';

export class CategoryController {
  private menuService: MenuService;

  constructor() {
    const db = new DatabaseConnection();
    this.menuService = new MenuService(db);
  }

  // Create category
  createCategory = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const category = await this.menuService.createCategory(req.body);
      
      const response: ApiResponse = {
        success: true,
        data: category,
        timestamp: new Date().toISOString(),
        requestId: req.headers['x-request-id'] as string || 'unknown'
      };
      
      res.status(201).json(response);
    } catch (error) {
      next(error);
    }
  };

  // Get category by ID
  getCategory = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { id } = req.params;
      const category = await this.menuService.getCategory(id);
      
      const response: ApiResponse = {
        success: true,
        data: category,
        timestamp: new Date().toISOString(),
        requestId: req.headers['x-request-id'] as string || 'unknown'
      };
      
      res.json(response);
    } catch (error) {
      next(error);
    }
  };

  // Update category
  updateCategory = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { id } = req.params;
      const category = await this.menuService.updateCategory(id, req.body);
      
      const response: ApiResponse = {
        success: true,
        data: category,
        timestamp: new Date().toISOString(),
        requestId: req.headers['x-request-id'] as string || 'unknown'
      };
      
      res.json(response);
    } catch (error) {
      next(error);
    }
  };

  // Delete category
  deleteCategory = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { id } = req.params;
      await this.menuService.deleteCategory(id);
      
      const response: ApiResponse = {
        success: true,
        data: { message: 'Category deleted successfully' },
        timestamp: new Date().toISOString(),
        requestId: req.headers['x-request-id'] as string || 'unknown'
      };
      
      res.json(response);
    } catch (error) {
      next(error);
    }
  };

  // Get categories by restaurant
  getCategoriesByRestaurant = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { restaurantId } = req.params;
      const { active } = req.query;
      
      let categories;
      if (active === 'true') {
        categories = await this.menuService.getActiveCategories(restaurantId);
      } else {
        categories = await this.menuService.getCategoriesByRestaurant(restaurantId);
      }
      
      const response: ApiResponse = {
        success: true,
        data: categories,
        timestamp: new Date().toISOString(),
        requestId: req.headers['x-request-id'] as string || 'unknown'
      };
      
      res.json(response);
    } catch (error) {
      next(error);
    }
  };

  // Reorder categories
  reorderCategories = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { restaurantId } = req.params;
      const { categoryOrders } = req.body;
      
      if (!Array.isArray(categoryOrders)) {
        throw new MenuError('categoryOrders must be an array', 400, 'INVALID_CATEGORY_ORDERS');
      }
      
      // Validate category order structure
      for (const order of categoryOrders) {
        if (!order.id || typeof order.displayOrder !== 'number') {
          throw new MenuError('Each category order must have id and displayOrder', 400, 'INVALID_CATEGORY_ORDER_STRUCTURE');
        }
      }
      
      await this.menuService.reorderCategories(restaurantId, categoryOrders);
      
      const response: ApiResponse = {
        success: true,
        data: { message: 'Categories reordered successfully' },
        timestamp: new Date().toISOString(),
        requestId: req.headers['x-request-id'] as string || 'unknown'
      };
      
      res.json(response);
    } catch (error) {
      next(error);
    }
  };
}