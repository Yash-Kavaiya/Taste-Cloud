import { Router } from 'express';
import { MenuController } from '../controllers/menuController';

const router = Router();
const menuController = new MenuController();

// Menu item routes
router.post('/items', menuController.createMenuItem);
router.get('/items/:id', menuController.getMenuItem);
router.put('/items/:id', menuController.updateMenuItem);
router.delete('/items/:id', menuController.deleteMenuItem);

// Menu item availability
router.patch('/items/:id/availability', menuController.updateMenuItemAvailability);

// Restaurant-specific routes
router.get('/restaurant/:restaurantId/items', menuController.getMenuItemsByRestaurant);
router.get('/restaurant/:restaurantId/search', menuController.searchMenuItems);
router.get('/restaurant/:restaurantId/price-range', menuController.getMenuItemsByPriceRange);
router.get('/restaurant/:restaurantId/full-menu', menuController.getFullMenu);

// Category-specific routes
router.get('/category/:categoryId/items', menuController.getMenuItemsByCategory);

export { router as menuRoutes };