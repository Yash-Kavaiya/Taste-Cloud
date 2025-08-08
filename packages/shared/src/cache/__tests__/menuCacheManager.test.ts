import { MenuCacheManager } from '../managers/menuCacheManager';
import { CacheService } from '../cacheService';
import { MenuItem, MenuCategory } from '../../types/database';

// Mock CacheService
class MockCacheService {
  private data: Map<string, any> = new Map();

  async get<T>(key: string): Promise<T | null> {
    return this.data.get(key) || null;
  }

  async set<T>(key: string, value: T): Promise<void> {
    this.data.set(key, value);
  }

  async del(key: string): Promise<number> {
    const existed = this.data.has(key);
    this.data.delete(key);
    return existed ? 1 : 0;
  }

  async invalidatePattern(pattern: string): Promise<number> {
    const regex = new RegExp(pattern.replace(/\*/g, '.*'));
    let count = 0;
    
    for (const key of this.data.keys()) {
      if (regex.test(key)) {
        this.data.delete(key);
        count++;
      }
    }
    
    return count;
  }

  clear(): void {
    this.data.clear();
  }

  getKeys(): string[] {
    return Array.from(this.data.keys());
  }
}

describe('MenuCacheManager', () => {
  let mockCache: MockCacheService;
  let menuCacheManager: MenuCacheManager;
  
  const restaurantId = 'restaurant-123';
  const mockMenuItem: MenuItem = {
    id: 'item-123',
    restaurantId,
    categoryId: 'category-123',
    name: 'Test Burger',
    description: 'A delicious test burger',
    price: 12.99,
    preparationTime: 15,
    isAvailable: true,
    imageUrl: 'https://example.com/burger.jpg',
    nutritionalInfo: { calories: 500 },
    allergenInfo: ['gluten'],
    createdAt: new Date(),
    updatedAt: new Date()
  };

  const mockCategory: MenuCategory = {
    id: 'category-123',
    restaurantId,
    name: 'Burgers',
    description: 'Delicious burgers',
    displayOrder: 1,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date()
  };

  beforeEach(() => {
    mockCache = new MockCacheService();
    menuCacheManager = new MenuCacheManager(mockCache as any);
  });

  afterEach(() => {
    mockCache.clear();
  });

  describe('menu item operations', () => {
    it('should cache and retrieve menu items', async () => {
      await menuCacheManager.setMenuItem(restaurantId, mockMenuItem);
      const retrieved = await menuCacheManager.getMenuItem(restaurantId, mockMenuItem.id);
      
      expect(retrieved).toEqual(mockMenuItem);
    });

    it('should return null for non-existent menu items', async () => {
      const retrieved = await menuCacheManager.getMenuItem(restaurantId, 'non-existent');
      expect(retrieved).toBeNull();
    });

    it('should delete menu items and invalidate related caches', async () => {
      await menuCacheManager.setMenuItem(restaurantId, mockMenuItem);
      await menuCacheManager.setFullMenu(restaurantId, {
        categories: [mockCategory],
        items: [mockMenuItem]
      });
      
      await menuCacheManager.deleteMenuItem(restaurantId, mockMenuItem.id);
      
      const retrieved = await menuCacheManager.getMenuItem(restaurantId, mockMenuItem.id);
      const fullMenu = await menuCacheManager.getFullMenu(restaurantId);
      
      expect(retrieved).toBeNull();
      expect(fullMenu).toBeNull();
    });
  });

  describe('menu category operations', () => {
    it('should cache and retrieve menu categories', async () => {
      await menuCacheManager.setMenuCategory(restaurantId, mockCategory);
      const retrieved = await menuCacheManager.getMenuCategory(restaurantId, mockCategory.id);
      
      expect(retrieved).toEqual(mockCategory);
    });

    it('should delete menu categories and invalidate related caches', async () => {
      await menuCacheManager.setMenuCategory(restaurantId, mockCategory);
      await menuCacheManager.setFullMenu(restaurantId, {
        categories: [mockCategory],
        items: [mockMenuItem]
      });
      
      await menuCacheManager.deleteMenuCategory(restaurantId, mockCategory.id);
      
      const retrieved = await menuCacheManager.getMenuCategory(restaurantId, mockCategory.id);
      const fullMenu = await menuCacheManager.getFullMenu(restaurantId);
      
      expect(retrieved).toBeNull();
      expect(fullMenu).toBeNull();
    });
  });

  describe('menu availability operations', () => {
    it('should cache and retrieve menu item availability', async () => {
      await menuCacheManager.setMenuItemAvailability(restaurantId, mockMenuItem.id, true);
      const availability = await menuCacheManager.getMenuItemAvailability(restaurantId, mockMenuItem.id);
      
      expect(availability).toBe(true);
    });

    it('should update menu item availability and related caches', async () => {
      await menuCacheManager.setMenuItem(restaurantId, mockMenuItem);
      
      await menuCacheManager.updateMenuItemAvailability(restaurantId, mockMenuItem.id, false);
      
      const availability = await menuCacheManager.getMenuItemAvailability(restaurantId, mockMenuItem.id);
      const cachedItem = await menuCacheManager.getMenuItem(restaurantId, mockMenuItem.id);
      
      expect(availability).toBe(false);
      expect(cachedItem?.isAvailable).toBe(false);
    });
  });

  describe('full menu operations', () => {
    it('should cache and retrieve full menu', async () => {
      const fullMenu = {
        categories: [mockCategory],
        items: [mockMenuItem]
      };
      
      await menuCacheManager.setFullMenu(restaurantId, fullMenu);
      const retrieved = await menuCacheManager.getFullMenu(restaurantId);
      
      expect(retrieved).toEqual(fullMenu);
    });
  });

  describe('available items operations', () => {
    it('should cache and retrieve available items', async () => {
      const availableItems = [mockMenuItem];
      
      await menuCacheManager.setAvailableItems(restaurantId, availableItems);
      const retrieved = await menuCacheManager.getAvailableItems(restaurantId);
      
      expect(retrieved).toEqual(availableItems);
    });
  });

  describe('category items operations', () => {
    it('should cache and retrieve items by category', async () => {
      const categoryItems = [mockMenuItem];
      
      await menuCacheManager.setCategoryItems(restaurantId, mockCategory.id, categoryItems);
      const retrieved = await menuCacheManager.getCategoryItems(restaurantId, mockCategory.id);
      
      expect(retrieved).toEqual(categoryItems);
    });
  });

  describe('search operations', () => {
    it('should cache and retrieve search results', async () => {
      const searchTerm = 'burger';
      const searchResults = [mockMenuItem];
      
      await menuCacheManager.setSearchResults(restaurantId, searchTerm, searchResults);
      const retrieved = await menuCacheManager.getSearchResults(restaurantId, searchTerm);
      
      expect(retrieved).toEqual(searchResults);
    });

    it('should handle case-insensitive search terms', async () => {
      const searchResults = [mockMenuItem];
      
      await menuCacheManager.setSearchResults(restaurantId, 'BURGER', searchResults);
      const retrieved = await menuCacheManager.getSearchResults(restaurantId, 'burger');
      
      expect(retrieved).toEqual(searchResults);
    });
  });

  describe('popular items operations', () => {
    it('should cache and retrieve popular items', async () => {
      const popularItems = [mockMenuItem];
      
      await menuCacheManager.setPopularItems(restaurantId, popularItems);
      const retrieved = await menuCacheManager.getPopularItems(restaurantId);
      
      expect(retrieved).toEqual(popularItems);
    });
  });

  describe('cache warming', () => {
    it('should warm all menu-related caches', async () => {
      const menu = {
        categories: [mockCategory],
        items: [mockMenuItem]
      };
      
      await menuCacheManager.warmMenuCache(restaurantId, menu);
      
      // Check that all caches are populated
      const fullMenu = await menuCacheManager.getFullMenu(restaurantId);
      const category = await menuCacheManager.getMenuCategory(restaurantId, mockCategory.id);
      const item = await menuCacheManager.getMenuItem(restaurantId, mockMenuItem.id);
      const availableItems = await menuCacheManager.getAvailableItems(restaurantId);
      const categoryItems = await menuCacheManager.getCategoryItems(restaurantId, mockCategory.id);
      
      expect(fullMenu).toEqual(menu);
      expect(category).toEqual(mockCategory);
      expect(item).toEqual(mockMenuItem);
      expect(availableItems).toEqual([mockMenuItem]);
      expect(categoryItems).toEqual([mockMenuItem]);
    });
  });

  describe('cache invalidation', () => {
    it('should invalidate all menu caches for restaurant', async () => {
      await menuCacheManager.setFullMenu(restaurantId, {
        categories: [mockCategory],
        items: [mockMenuItem]
      });
      await menuCacheManager.setMenuItem(restaurantId, mockMenuItem);
      await menuCacheManager.setMenuCategory(restaurantId, mockCategory);
      
      await menuCacheManager.invalidateMenuCache(restaurantId);
      
      const fullMenu = await menuCacheManager.getFullMenu(restaurantId);
      const item = await menuCacheManager.getMenuItem(restaurantId, mockMenuItem.id);
      const category = await menuCacheManager.getMenuCategory(restaurantId, mockCategory.id);
      
      expect(fullMenu).toBeNull();
      expect(item).toBeNull();
      expect(category).toBeNull();
    });

    it('should invalidate item-specific caches', async () => {
      await menuCacheManager.setMenuItem(restaurantId, mockMenuItem);
      await menuCacheManager.setFullMenu(restaurantId, {
        categories: [mockCategory],
        items: [mockMenuItem]
      });
      
      await menuCacheManager.invalidateItemCache(restaurantId, mockMenuItem.id);
      
      const item = await menuCacheManager.getMenuItem(restaurantId, mockMenuItem.id);
      const fullMenu = await menuCacheManager.getFullMenu(restaurantId);
      
      expect(item).toBeNull();
      expect(fullMenu).toBeNull();
    });

    it('should invalidate category-specific caches', async () => {
      await menuCacheManager.setMenuCategory(restaurantId, mockCategory);
      await menuCacheManager.setFullMenu(restaurantId, {
        categories: [mockCategory],
        items: [mockMenuItem]
      });
      
      await menuCacheManager.invalidateCategoryCache(restaurantId, mockCategory.id);
      
      const category = await menuCacheManager.getMenuCategory(restaurantId, mockCategory.id);
      const fullMenu = await menuCacheManager.getFullMenu(restaurantId);
      
      expect(category).toBeNull();
      expect(fullMenu).toBeNull();
    });
  });
});