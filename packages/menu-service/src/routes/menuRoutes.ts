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
router.patch('/restaurant/:restaurantId/seasonal/:menuId', menuController.toggleSeasonalMenu);
router.patch('/restaurant/:restaurantId/bulk-availability', menuController.bulkUpdateAvailability);
router.post('/restaurant/:restaurantId/update-inventory-availability', menuController.updateInventoryBasedAvailability);
router.post('/restaurant/:restaurantId/schedule-seasonal/:itemId', menuController.scheduleSeasonalAvailability);

// Restaurant-specific routes
router.get('/restaurant/:restaurantId/items', menuController.getMenuItemsByRestaurant);
router.get('/restaurant/:restaurantId/available-items', menuController.getAvailableMenuItems);
router.get('/restaurant/:restaurantId/unavailable-items', menuController.getUnavailableItems);
router.get('/restaurant/:restaurantId/search', menuController.searchMenuItems);
router.get('/restaurant/:restaurantId/price-range', menuController.getMenuItemsByPriceRange);
router.get('/restaurant/:restaurantId/full-menu', menuController.getFullMenu);
router.get('/restaurant/:restaurantId/available-menu', menuController.getAvailableMenuWithCategories);

// Category-specific routes
router.get('/category/:categoryId/items', menuController.getMenuItemsByCategory);

// Pricing and promotion routes
router.patch('/items/:id/price', menuController.updateMenuItemPrice);
router.patch('/restaurant/:restaurantId/bulk-prices', menuController.bulkUpdatePrices);
router.post('/restaurant/:restaurantId/apply-discount', menuController.applyPercentageDiscount);
router.post('/restaurant/:restaurantId/special-offers', menuController.createSpecialOffer);
router.post('/restaurant/:restaurantId/combo-offers', menuController.createComboOffer);
router.get('/restaurant/:restaurantId/promotions', menuController.getActivePromotions);
router.post('/calculate-discount', menuController.calculateDiscountedPrice);

export { router as menuRoutes };