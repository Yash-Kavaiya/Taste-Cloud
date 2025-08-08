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

  // Combined Operations
  async getFullMenu(restaurantId: string): Promise<{
    categories: MenuCategory[];
    items: MenuItem[];
  }> {
    return await this.menuItemRepository.getMenuWithCategories(restaurantId);
  }
}