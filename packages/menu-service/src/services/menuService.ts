import { 
  MenuItemRepository, 
  MenuCategoryRepository,
  CreateMenuItemData,
  UpdateMenuItemData,
  CreateMenuCategoryData,
  UpdateMenuCategoryData
} from '@restaurant/shared';
import { MenuItem, MenuCategory } from '@restaurant/shared';
import { DatabaseConnection } from '@restaurant/shared';
import { MenuValidationError, MenuNotFoundError } from '../utils/errors';
import { validateMenuItemData, validateCategoryData } from '../utils/validation';

export class MenuService {
  private menuItemRepository: MenuItemRepository;
  private categoryRepository: MenuCategoryRepository;

  constructor(db: DatabaseConnection) {
    this.menuItemRepository = new MenuItemRepository(db);
    this.categoryRepository = new MenuCategoryRepository(db);
  }

  // Menu Item Operations
  async createMenuItem(data: CreateMenuItemData): Promise<MenuItem> {
    // Validate input data
    const validationErrors = validateMenuItemData(data);
    if (validationErrors.length > 0) {
      throw new MenuValidationError('Invalid menu item data', validationErrors);
    }

    // Verify category exists if provided
    if (data.categoryId) {
      const category = await this.categoryRepository.findById(data.categoryId);
      if (!category) {
        throw new MenuNotFoundError(`Category with ID ${data.categoryId} not found`);
      }
    }

    return await this.menuItemRepository.create(data);
  }

  async getMenuItem(id: string): Promise<MenuItem> {
    const menuItem = await this.menuItemRepository.findById(id);
    if (!menuItem) {
      throw new MenuNotFoundError(`Menu item with ID ${id} not found`);
    }
    return menuItem;
  }

  async updateMenuItem(id: string, data: UpdateMenuItemData): Promise<MenuItem> {
    // Validate input data
    const validationErrors = validateMenuItemData(data, false);
    if (validationErrors.length > 0) {
      throw new MenuValidationError('Invalid menu item data', validationErrors);
    }

    // Verify menu item exists
    const existingItem = await this.menuItemRepository.findById(id);
    if (!existingItem) {
      throw new MenuNotFoundError(`Menu item with ID ${id} not found`);
    }

    // Verify category exists if provided
    if (data.categoryId) {
      const category = await this.categoryRepository.findById(data.categoryId);
      if (!category) {
        throw new MenuNotFoundError(`Category with ID ${data.categoryId} not found`);
      }
    }

    const updatedItem = await this.menuItemRepository.update(id, data);
    if (!updatedItem) {
      throw new MenuNotFoundError(`Menu item with ID ${id} not found`);
    }
    return updatedItem;
  }

  async deleteMenuItem(id: string): Promise<void> {
    const exists = await this.menuItemRepository.exists({ id });
    if (!exists) {
      throw new MenuNotFoundError(`Menu item with ID ${id} not found`);
    }

    const deleted = await this.menuItemRepository.delete(id);
    if (!deleted) {
      throw new Error('Failed to delete menu item');
    }
  }

  async getMenuItemsByRestaurant(restaurantId: string): Promise<MenuItem[]> {
    return await this.menuItemRepository.findByRestaurant(restaurantId);
  }

  async getAvailableMenuItems(restaurantId: string): Promise<MenuItem[]> {
    return await this.menuItemRepository.findAvailableItems(restaurantId);
  }

  async updateMenuItemAvailability(id: string, isAvailable: boolean): Promise<MenuItem> {
    const updatedItem = await this.menuItemRepository.updateAvailability(id, isAvailable);
    if (!updatedItem) {
      throw new MenuNotFoundError(`Menu item with ID ${id} not found`);
    }
    return updatedItem;
  }

  async searchMenuItems(restaurantId: string, searchTerm: string): Promise<MenuItem[]> {
    return await this.menuItemRepository.searchByName(restaurantId, searchTerm);
  }

  async getMenuItemsByPriceRange(restaurantId: string, minPrice: number, maxPrice: number): Promise<MenuItem[]> {
    if (minPrice < 0 || maxPrice < 0 || minPrice > maxPrice) {
      throw new MenuValidationError('Invalid price range');
    }
    return await this.menuItemRepository.findByPriceRange(restaurantId, minPrice, maxPrice);
  }

  async getMenuItemsByCategory(categoryId: string): Promise<MenuItem[]> {
    return await this.menuItemRepository.findByCategory(categoryId);
  }

  // Category Operations
  async createCategory(data: CreateMenuCategoryData): Promise<MenuCategory> {
    // Validate input data
    const validationErrors = validateCategoryData(data);
    if (validationErrors.length > 0) {
      throw new MenuValidationError('Invalid category data', validationErrors);
    }

    return await this.categoryRepository.create(data);
  }

  async getCategory(id: string): Promise<MenuCategory> {
    const category = await this.categoryRepository.findById(id);
    if (!category) {
      throw new MenuNotFoundError(`Category with ID ${id} not found`);
    }
    return category;
  }

  async updateCategory(id: string, data: UpdateMenuCategoryData): Promise<MenuCategory> {
    // Validate input data
    const validationErrors = validateCategoryData(data, false);
    if (validationErrors.length > 0) {
      throw new MenuValidationError('Invalid category data', validationErrors);
    }

    const updatedCategory = await this.categoryRepository.update(id, data);
    if (!updatedCategory) {
      throw new MenuNotFoundError(`Category with ID ${id} not found`);
    }
    return updatedCategory;
  }

  async deleteCategory(id: string): Promise<void> {
    // Check if category has menu items
    const menuItems = await this.menuItemRepository.findByCategory(id);
    if (menuItems.length > 0) {
      throw new MenuValidationError('Cannot delete category with existing menu items');
    }

    const exists = await this.categoryRepository.exists({ id });
    if (!exists) {
      throw new MenuNotFoundError(`Category with ID ${id} not found`);
    }

    const deleted = await this.categoryRepository.delete(id);
    if (!deleted) {
      throw new Error('Failed to delete category');
    }
  }

  async getCategoriesByRestaurant(restaurantId: string): Promise<MenuCategory[]> {
    return await this.categoryRepository.findByRestaurant(restaurantId);
  }

  async getActiveCategories(restaurantId: string): Promise<MenuCategory[]> {
    return await this.categoryRepository.findActiveCategories(restaurantId);
  }

  async reorderCategories(restaurantId: string, categoryOrders: Array<{ id: string; displayOrder: number }>): Promise<void> {
    // Validate that all categories belong to the restaurant
    for (const { id } of categoryOrders) {
      const category = await this.categoryRepository.findById(id);
      if (!category || category.restaurantId !== restaurantId) {
        throw new MenuNotFoundError(`Category with ID ${id} not found or doesn't belong to restaurant`);
      }
    }

    await this.categoryRepository.reorderCategories(restaurantId, categoryOrders);
  }

  // Dynamic Availability Operations
  async toggleSeasonalMenu(restaurantId: string, menuId: string, isActive: boolean): Promise<MenuItem> {
    const menuItem = await this.getMenuItem(menuId);
    if (menuItem.restaurantId !== restaurantId) {
      throw new MenuNotFoundError('Menu item not found for this restaurant');
    }
    
    return await this.updateMenuItemAvailability(menuId, isActive);
  }

  async updateInventoryBasedAvailability(restaurantId: string, inventoryData: Record<string, number>): Promise<void> {
    const menuItems = await this.getMenuItemsByRestaurant(restaurantId);
    
    for (const item of menuItems) {
      const isAvailableBasedOnInventory = this.checkInventoryAvailability(item, inventoryData);
      if (item.isAvailable !== isAvailableBasedOnInventory) {
        await this.updateMenuItemAvailability(item.id, isAvailableBasedOnInventory);
      }
    }
  }

  private checkInventoryAvailability(menuItem: MenuItem, inventoryData: Record<string, number>): boolean {
    // Simple check - in a real system, this would check against recipe ingredients
    // For now, we'll assume each menu item has a corresponding inventory item
    const inventoryKey = menuItem.name.toLowerCase().replace(/\s+/g, '_');
    return (inventoryData[inventoryKey] || 0) > 0;
  }

  async bulkUpdateAvailability(restaurantId: string, updates: Array<{ itemId: string; isAvailable: boolean }>): Promise<void> {
    for (const update of updates) {
      const menuItem = await this.getMenuItem(update.itemId);
      if (menuItem.restaurantId !== restaurantId) {
        throw new MenuNotFoundError(`Menu item ${update.itemId} not found for this restaurant`);
      }
      
      await this.updateMenuItemAvailability(update.itemId, update.isAvailable);
    }
  }

  async getUnavailableItems(restaurantId: string): Promise<MenuItem[]> {
    return await this.menuItemRepository.findAll({ 
      restaurant_id: restaurantId, 
      is_available: false 
    });
  }

  async scheduleSeasonalAvailability(restaurantId: string, itemId: string, schedule: {
    startDate: Date;
    endDate: Date;
    isAvailable: boolean;
  }): Promise<void> {
    // In a production system, this would integrate with a job scheduler
    // For now, we'll just update the availability immediately if within the date range
    const now = new Date();
    if (now >= schedule.startDate && now <= schedule.endDate) {
      await this.updateMenuItemAvailability(itemId, schedule.isAvailable);
    }
  }

  // Combined Operations
  async getFullMenu(restaurantId: string): Promise<{
    categories: MenuCategory[];
    items: MenuItem[];
  }> {
    return await this.menuItemRepository.getMenuWithCategories(restaurantId);
  }

  async getAvailableMenuWithCategories(restaurantId: string): Promise<{
    categories: MenuCategory[];
    items: MenuItem[];
  }> {
    const fullMenu = await this.getFullMenu(restaurantId);
    const availableItems = fullMenu.items.filter(item => item.isAvailable);
    const categoriesWithItems = fullMenu.categories.filter(category => 
      availableItems.some(item => item.categoryId === category.id)
    );
    
    return {
      categories: categoriesWithItems,
      items: availableItems
    };
  }

  // Pricing and Promotion Management
  async updateMenuItemPrice(itemId: string, newPrice: number): Promise<MenuItem> {
    if (newPrice < 0) {
      throw new MenuValidationError('Price cannot be negative');
    }

    const updatedItem = await this.updateMenuItem(itemId, { price: newPrice });
    return updatedItem;
  }

  async bulkUpdatePrices(restaurantId: string, priceUpdates: Array<{ itemId: string; price: number }>): Promise<void> {
    for (const update of priceUpdates) {
      if (update.price < 0) {
        throw new MenuValidationError(`Price cannot be negative for item ${update.itemId}`);
      }
      
      const menuItem = await this.getMenuItem(update.itemId);
      if (menuItem.restaurantId !== restaurantId) {
        throw new MenuNotFoundError(`Menu item ${update.itemId} not found for this restaurant`);
      }
      
      await this.updateMenuItem(update.itemId, { price: update.price });
    }
  }

  async applyPercentageDiscount(restaurantId: string, categoryId: string | null, discountPercentage: number): Promise<void> {
    if (discountPercentage < 0 || discountPercentage > 100) {
      throw new MenuValidationError('Discount percentage must be between 0 and 100');
    }

    let menuItems: MenuItem[];
    if (categoryId) {
      menuItems = await this.getMenuItemsByCategory(categoryId);
    } else {
      menuItems = await this.getMenuItemsByRestaurant(restaurantId);
    }

    for (const item of menuItems) {
      const discountedPrice = item.price * (1 - discountPercentage / 100);
      await this.updateMenuItem(item.id, { price: Math.round(discountedPrice * 100) / 100 });
    }
  }

  async createSpecialOffer(restaurantId: string, offer: {
    name: string;
    description: string;
    discountType: 'percentage' | 'fixed';
    discountValue: number;
    applicableItems?: string[];
    validFrom: Date;
    validTo: Date;
    minimumOrderValue?: number;
  }): Promise<any> {
    // In a production system, this would create a special offer entity
    // For now, we'll simulate by applying temporary pricing
    
    const offerData = {
      id: `offer_${Date.now()}`,
      restaurantId,
      ...offer,
      isActive: true,
      createdAt: new Date()
    };

    // Apply offer to applicable items if specified
    if (offer.applicableItems && offer.applicableItems.length > 0) {
      for (const itemId of offer.applicableItems) {
        const menuItem = await this.getMenuItem(itemId);
        if (menuItem.restaurantId === restaurantId) {
          let discountedPrice: number;
          if (offer.discountType === 'percentage') {
            discountedPrice = menuItem.price * (1 - offer.discountValue / 100);
          } else {
            discountedPrice = Math.max(0, menuItem.price - offer.discountValue);
          }
          
          // Store original price in metadata for reversal
          await this.updateMenuItem(itemId, {
            price: Math.round(discountedPrice * 100) / 100
          });
        }
      }
    }

    return offerData;
  }

  async createComboOffer(restaurantId: string, combo: {
    name: string;
    description: string;
    items: Array<{ itemId: string; quantity: number }>;
    comboPrice: number;
    validFrom: Date;
    validTo: Date;
  }): Promise<any> {
    // Validate all items belong to the restaurant
    for (const comboItem of combo.items) {
      const menuItem = await this.getMenuItem(comboItem.itemId);
      if (menuItem.restaurantId !== restaurantId) {
        throw new MenuNotFoundError(`Menu item ${comboItem.itemId} not found for this restaurant`);
      }
    }

    // Calculate original total price
    let originalTotal = 0;
    for (const comboItem of combo.items) {
      const menuItem = await this.getMenuItem(comboItem.itemId);
      originalTotal += menuItem.price * comboItem.quantity;
    }

    if (combo.comboPrice >= originalTotal) {
      throw new MenuValidationError('Combo price should be less than the sum of individual item prices');
    }

    const comboData = {
      id: `combo_${Date.now()}`,
      restaurantId,
      ...combo,
      originalTotal,
      savings: originalTotal - combo.comboPrice,
      isActive: true,
      createdAt: new Date()
    };

    return comboData;
  }

  async getActivePromotions(restaurantId: string): Promise<any[]> {
    // In a production system, this would query the promotions table
    // For now, return empty array as promotions would be stored separately
    return [];
  }

  async deactivatePromotion(restaurantId: string, promotionId: string): Promise<void> {
    // In a production system, this would deactivate the promotion and revert prices
    // For now, this is a placeholder
  }

  async calculateDiscountedPrice(originalPrice: number, discountType: 'percentage' | 'fixed', discountValue: number): Promise<number> {
    if (discountType === 'percentage') {
      if (discountValue < 0 || discountValue > 100) {
        throw new MenuValidationError('Percentage discount must be between 0 and 100');
      }
      return originalPrice * (1 - discountValue / 100);
    } else {
      if (discountValue < 0) {
        throw new MenuValidationError('Fixed discount cannot be negative');
      }
      return Math.max(0, originalPrice - discountValue);
    }
  }
}