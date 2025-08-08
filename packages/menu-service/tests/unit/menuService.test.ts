import { MenuService } from '../../src/services/menuService';
import { MenuItemRepository, MenuCategoryRepository, DatabaseConnection } from '@restaurant/shared';
import { MenuValidationError, MenuNotFoundError } from '../../src/utils/errors';

// Mock the repositories
jest.mock('@restaurant/shared');

describe('MenuService', () => {
  let menuService: MenuService;
  let mockMenuItemRepository: jest.Mocked<MenuItemRepository>;
  let mockCategoryRepository: jest.Mocked<MenuCategoryRepository>;
  let mockDb: jest.Mocked<DatabaseConnection>;

  beforeEach(() => {
    mockDb = new DatabaseConnection() as jest.Mocked<DatabaseConnection>;
    
    mockMenuItemRepository = {
      create: jest.fn(),
      findById: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      exists: jest.fn(),
      findByRestaurant: jest.fn(),
      findAvailableItems: jest.fn(),
      updateAvailability: jest.fn(),
      searchByName: jest.fn(),
      findByPriceRange: jest.fn(),
      findByCategory: jest.fn(),
      getMenuWithCategories: jest.fn()
    } as any;

    mockCategoryRepository = {
      create: jest.fn(),
      findById: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      exists: jest.fn(),
      findByRestaurant: jest.fn(),
      findActiveCategories: jest.fn(),
      reorderCategories: jest.fn()
    } as any;

    // Mock the repository constructors
    (MenuItemRepository as jest.Mock).mockImplementation(() => mockMenuItemRepository);
    (MenuCategoryRepository as jest.Mock).mockImplementation(() => mockCategoryRepository);

    menuService = new MenuService(mockDb);
  });

  describe('createMenuItem', () => {
    const validMenuItemData = {
      restaurantId: 'restaurant-123',
      name: 'Chicken Tikka',
      description: 'Delicious grilled chicken',
      price: 15.99,
      categoryId: 'category-123'
    };

    it('should create a menu item successfully', async () => {
      const mockMenuItem = { id: 'item-123', ...validMenuItemData };
      mockCategoryRepository.findById.mockResolvedValue({ id: 'category-123' } as any);
      mockMenuItemRepository.create.mockResolvedValue(mockMenuItem as any);

      const result = await menuService.createMenuItem(validMenuItemData);

      expect(mockCategoryRepository.findById).toHaveBeenCalledWith('category-123');
      expect(mockMenuItemRepository.create).toHaveBeenCalledWith(validMenuItemData);
      expect(result).toEqual(mockMenuItem);
    });

    it('should throw validation error for invalid data', async () => {
      const invalidData = { restaurantId: '', name: '', price: -1 };

      await expect(menuService.createMenuItem(invalidData as any))
        .rejects.toThrow(MenuValidationError);
    });

    it('should throw error if category does not exist', async () => {
      mockCategoryRepository.findById.mockResolvedValue(null);

      await expect(menuService.createMenuItem(validMenuItemData))
        .rejects.toThrow(MenuNotFoundError);
    });

    it('should create menu item without category', async () => {
      const dataWithoutCategory = { ...validMenuItemData };
      delete dataWithoutCategory.categoryId;
      
      const mockMenuItem = { id: 'item-123', ...dataWithoutCategory };
      mockMenuItemRepository.create.mockResolvedValue(mockMenuItem as any);

      const result = await menuService.createMenuItem(dataWithoutCategory);

      expect(mockCategoryRepository.findById).not.toHaveBeenCalled();
      expect(result).toEqual(mockMenuItem);
    });
  });

  describe('getMenuItem', () => {
    it('should return menu item if found', async () => {
      const mockMenuItem = { id: 'item-123', name: 'Test Item' };
      mockMenuItemRepository.findById.mockResolvedValue(mockMenuItem as any);

      const result = await menuService.getMenuItem('item-123');

      expect(mockMenuItemRepository.findById).toHaveBeenCalledWith('item-123');
      expect(result).toEqual(mockMenuItem);
    });

    it('should throw error if menu item not found', async () => {
      mockMenuItemRepository.findById.mockResolvedValue(null);

      await expect(menuService.getMenuItem('nonexistent'))
        .rejects.toThrow(MenuNotFoundError);
    });
  });

  describe('updateMenuItem', () => {
    const updateData = { name: 'Updated Item', price: 20.99 };

    it('should update menu item successfully', async () => {
      const existingItem = { id: 'item-123', name: 'Old Item' };
      const updatedItem = { id: 'item-123', ...updateData };
      
      mockMenuItemRepository.findById.mockResolvedValue(existingItem as any);
      mockMenuItemRepository.update.mockResolvedValue(updatedItem as any);

      const result = await menuService.updateMenuItem('item-123', updateData);

      expect(mockMenuItemRepository.findById).toHaveBeenCalledWith('item-123');
      expect(mockMenuItemRepository.update).toHaveBeenCalledWith('item-123', updateData);
      expect(result).toEqual(updatedItem);
    });

    it('should throw error if menu item not found', async () => {
      mockMenuItemRepository.findById.mockResolvedValue(null);

      await expect(menuService.updateMenuItem('nonexistent', updateData))
        .rejects.toThrow(MenuNotFoundError);
    });

    it('should validate category if provided in update', async () => {
      const existingItem = { id: 'item-123', name: 'Old Item' };
      const updateWithCategory = { ...updateData, categoryId: 'category-123' };
      
      mockMenuItemRepository.findById.mockResolvedValue(existingItem as any);
      mockCategoryRepository.findById.mockResolvedValue(null);

      await expect(menuService.updateMenuItem('item-123', updateWithCategory))
        .rejects.toThrow(MenuNotFoundError);
    });
  });

  describe('deleteMenuItem', () => {
    it('should delete menu item successfully', async () => {
      mockMenuItemRepository.exists.mockResolvedValue(true);
      mockMenuItemRepository.delete.mockResolvedValue(true);

      await menuService.deleteMenuItem('item-123');

      expect(mockMenuItemRepository.exists).toHaveBeenCalledWith({ id: 'item-123' });
      expect(mockMenuItemRepository.delete).toHaveBeenCalledWith('item-123');
    });

    it('should throw error if menu item not found', async () => {
      mockMenuItemRepository.exists.mockResolvedValue(false);

      await expect(menuService.deleteMenuItem('nonexistent'))
        .rejects.toThrow(MenuNotFoundError);
    });
  });

  describe('updateMenuItemAvailability', () => {
    it('should update availability successfully', async () => {
      const updatedItem = { id: 'item-123', isAvailable: false };
      mockMenuItemRepository.updateAvailability.mockResolvedValue(updatedItem as any);

      const result = await menuService.updateMenuItemAvailability('item-123', false);

      expect(mockMenuItemRepository.updateAvailability).toHaveBeenCalledWith('item-123', false);
      expect(result).toEqual(updatedItem);
    });

    it('should throw error if menu item not found', async () => {
      mockMenuItemRepository.updateAvailability.mockResolvedValue(null);

      await expect(menuService.updateMenuItemAvailability('nonexistent', false))
        .rejects.toThrow(MenuNotFoundError);
    });
  });

  describe('getMenuItemsByPriceRange', () => {
    it('should return items in price range', async () => {
      const mockItems = [{ id: 'item-1', price: 15 }, { id: 'item-2', price: 20 }];
      mockMenuItemRepository.findByPriceRange.mockResolvedValue(mockItems as any);

      const result = await menuService.getMenuItemsByPriceRange('restaurant-123', 10, 25);

      expect(mockMenuItemRepository.findByPriceRange).toHaveBeenCalledWith('restaurant-123', 10, 25);
      expect(result).toEqual(mockItems);
    });

    it('should throw validation error for invalid price range', async () => {
      await expect(menuService.getMenuItemsByPriceRange('restaurant-123', -1, 25))
        .rejects.toThrow(MenuValidationError);

      await expect(menuService.getMenuItemsByPriceRange('restaurant-123', 25, 10))
        .rejects.toThrow(MenuValidationError);
    });
  });

  describe('createCategory', () => {
    const validCategoryData = {
      restaurantId: 'restaurant-123',
      name: 'Appetizers',
      description: 'Starter dishes'
    };

    it('should create category successfully', async () => {
      const mockCategory = { id: 'category-123', ...validCategoryData };
      mockCategoryRepository.create.mockResolvedValue(mockCategory as any);

      const result = await menuService.createCategory(validCategoryData);

      expect(mockCategoryRepository.create).toHaveBeenCalledWith(validCategoryData);
      expect(result).toEqual(mockCategory);
    });

    it('should throw validation error for invalid data', async () => {
      const invalidData = { restaurantId: '', name: '' };

      await expect(menuService.createCategory(invalidData as any))
        .rejects.toThrow(MenuValidationError);
    });
  });

  describe('deleteCategory', () => {
    it('should delete category successfully when no menu items exist', async () => {
      mockMenuItemRepository.findByCategory.mockResolvedValue([]);
      mockCategoryRepository.exists.mockResolvedValue(true);
      mockCategoryRepository.delete.mockResolvedValue(true);

      await menuService.deleteCategory('category-123');

      expect(mockMenuItemRepository.findByCategory).toHaveBeenCalledWith('category-123');
      expect(mockCategoryRepository.delete).toHaveBeenCalledWith('category-123');
    });

    it('should throw error if category has menu items', async () => {
      const mockItems = [{ id: 'item-1' }];
      mockMenuItemRepository.findByCategory.mockResolvedValue(mockItems as any);

      await expect(menuService.deleteCategory('category-123'))
        .rejects.toThrow(MenuValidationError);
    });

    it('should throw error if category not found', async () => {
      mockMenuItemRepository.findByCategory.mockResolvedValue([]);
      mockCategoryRepository.exists.mockResolvedValue(false);

      await expect(menuService.deleteCategory('nonexistent'))
        .rejects.toThrow(MenuNotFoundError);
    });
  });

  describe('reorderCategories', () => {
    const categoryOrders = [
      { id: 'category-1', displayOrder: 1 },
      { id: 'category-2', displayOrder: 2 }
    ];

    it('should reorder categories successfully', async () => {
      mockCategoryRepository.findById
        .mockResolvedValueOnce({ id: 'category-1', restaurantId: 'restaurant-123' } as any)
        .mockResolvedValueOnce({ id: 'category-2', restaurantId: 'restaurant-123' } as any);
      
      mockCategoryRepository.reorderCategories.mockResolvedValue();

      await menuService.reorderCategories('restaurant-123', categoryOrders);

      expect(mockCategoryRepository.reorderCategories).toHaveBeenCalledWith('restaurant-123', categoryOrders);
    });

    it('should throw error if category does not belong to restaurant', async () => {
      mockCategoryRepository.findById
        .mockResolvedValueOnce({ id: 'category-1', restaurantId: 'different-restaurant' } as any);

      await expect(menuService.reorderCategories('restaurant-123', categoryOrders))
        .rejects.toThrow(MenuNotFoundError);
    });
  });

  describe('getFullMenu', () => {
    it('should return full menu with categories and items', async () => {
      const mockMenu = {
        categories: [{ id: 'category-1', name: 'Appetizers' }],
        items: [{ id: 'item-1', name: 'Spring Rolls' }]
      };
      mockMenuItemRepository.getMenuWithCategories.mockResolvedValue(mockMenu as any);

      const result = await menuService.getFullMenu('restaurant-123');

      expect(mockMenuItemRepository.getMenuWithCategories).toHaveBeenCalledWith('restaurant-123');
      expect(result).toEqual(mockMenu);
    });
  });
});