import { CacheService } from '../cacheService';
import { MenuItem, MenuCategory } from '../../types/database';

export class MenuCacheManager {
  private cache: CacheService;
  private readonly TTL = {
    MENU_ITEMS: 3600, // 1 hour
    MENU_CATEGORIES: 7200, // 2 hours
    MENU_AVAILABILITY: 300, // 5 minutes
    FULL_MENU: 1800 // 30 minutes
  };

  constructor(cache: CacheService) {
    this.cache = cache;
  }

  // Menu Items
  async getMenuItem(restaurantId: string, itemId: string): Promise<MenuItem | null> {
    const key = `menu:item:${restaurantId}:${itemId}`;
    return this.cache.get<MenuItem>(key, { ttl: this.TTL.MENU_ITEMS });
  }

  async setMenuItem(restaurantId: string, item: MenuItem): Promise<void> {
    const key = `menu:item:${restaurantId}:${item.id}`;
    await this.cache.set(key, item, { ttl: this.TTL.MENU_ITEMS });
  }

  async deleteMenuItem(restaurantId: string, itemId: string): Promise<void> {
    const key = `menu:item:${restaurantId}:${itemId}`;
    await this.cache.del(key);
    
    // Also invalidate related caches
    await this.invalidateMenuCache(restaurantId);
  }

  // Menu Categories
  async getMenuCategory(restaurantId: string, categoryId: string): Promise<MenuCategory | null> {
    const key = `menu:category:${restaurantId}:${categoryId}`;
    return this.cache.get<MenuCategory>(key, { ttl: this.TTL.MENU_CATEGORIES });
  }

  async setMenuCategory(restaurantId: string, category: MenuCategory): Promise<void> {
    const key = `menu:category:${restaurantId}:${category.id}`;
    await this.cache.set(key, category, { ttl: this.TTL.MENU_CATEGORIES });
  }

  async deleteMenuCategory(restaurantId: string, categoryId: string): Promise<void> {
    const key = `menu:category:${restaurantId}:${categoryId}`;
    await this.cache.del(key);
    
    // Invalidate related caches
    await this.invalidateMenuCache(restaurantId);
  }

  // Menu Availability
  async getMenuItemAvailability(restaurantId: string, itemId: string): Promise<boolean | null> {
    const key = `menu:availability:${restaurantId}:${itemId}`;
    return this.cache.get<boolean>(key, { ttl: this.TTL.MENU_AVAILABILITY });
  }

  async setMenuItemAvailability(restaurantId: string, itemId: string, available: boolean): Promise<void> {
    const key = `menu:availability:${restaurantId}:${itemId}`;
    await this.cache.set(key, available, { ttl: this.TTL.MENU_AVAILABILITY });
  }

  async updateMenuItemAvailability(restaurantId: string, itemId: string, available: boolean): Promise<void> {
    // Update availability cache
    await this.setMenuItemAvailability(restaurantId, itemId, available);
    
    // Update the menu item cache if it exists
    const cachedItem = await this.getMenuItem(restaurantId, itemId);
    if (cachedItem) {
      cachedItem.isAvailable = available;
      await this.setMenuItem(restaurantId, cachedItem);
    }
  }

  // Full Menu Cache
  async getFullMenu(restaurantId: string): Promise<{
    categories: MenuCategory[];
    items: MenuItem[];
  } | null> {
    const key = `menu:full:${restaurantId}`;
    return this.cache.get(key, { ttl: this.TTL.FULL_MENU });
  }

  async setFullMenu(restaurantId: string, menu: {
    categories: MenuCategory[];
    items: MenuItem[];
  }): Promise<void> {
    const key = `menu:full:${restaurantId}`;
    await this.cache.set(key, menu, { ttl: this.TTL.FULL_MENU });
  }

  // Available Items Cache
  async getAvailableItems(restaurantId: string): Promise<MenuItem[] | null> {
    const key = `menu:available:${restaurantId}`;
    return this.cache.get<MenuItem[]>(key, { ttl: this.TTL.MENU_AVAILABILITY });
  }

  async setAvailableItems(restaurantId: string, items: MenuItem[]): Promise<void> {
    const key = `menu:available:${restaurantId}`;
    await this.cache.set(key, items, { ttl: this.TTL.MENU_AVAILABILITY });
  }

  // Category Items Cache
  async getCategoryItems(restaurantId: string, categoryId: string): Promise<MenuItem[] | null> {
    const key = `menu:category:items:${restaurantId}:${categoryId}`;
    return this.cache.get<MenuItem[]>(key, { ttl: this.TTL.MENU_ITEMS });
  }

  async setCategoryItems(restaurantId: string, categoryId: string, items: MenuItem[]): Promise<void> {
    const key = `menu:category:items:${restaurantId}:${categoryId}`;
    await this.cache.set(key, items, { ttl: this.TTL.MENU_ITEMS });
  }

  // Bulk operations
  async warmMenuCache(restaurantId: string, menu: {
    categories: MenuCategory[];
    items: MenuItem[];
  }): Promise<void> {
    // Cache full menu
    await this.setFullMenu(restaurantId, menu);

    // Cache individual categories
    for (const category of menu.categories) {
      await this.setMenuCategory(restaurantId, category);
    }

    // Cache individual items
    for (const item of menu.items) {
      await this.setMenuItem(restaurantId, item);
    }

    // Cache available items
    const availableItems = menu.items.filter(item => item.isAvailable);
    await this.setAvailableItems(restaurantId, availableItems);

    // Cache items by category
    const itemsByCategory = menu.items.reduce((acc, item) => {
      if (item.categoryId) {
        if (!acc[item.categoryId]) {
          acc[item.categoryId] = [];
        }
        acc[item.categoryId].push(item);
      }
      return acc;
    }, {} as Record<string, MenuItem[]>);

    for (const [categoryId, items] of Object.entries(itemsByCategory)) {
      await this.setCategoryItems(restaurantId, categoryId, items);
    }
  }

  // Cache invalidation
  async invalidateMenuCache(restaurantId: string): Promise<void> {
    const patterns = [
      `menu:full:${restaurantId}`,
      `menu:available:${restaurantId}`,
      `menu:item:${restaurantId}:*`,
      `menu:category:${restaurantId}:*`,
      `menu:category:items:${restaurantId}:*`,
      `menu:availability:${restaurantId}:*`
    ];

    for (const pattern of patterns) {
      await this.cache.invalidatePattern(pattern);
    }
  }

  async invalidateItemCache(restaurantId: string, itemId: string): Promise<void> {
    const patterns = [
      `menu:item:${restaurantId}:${itemId}`,
      `menu:availability:${restaurantId}:${itemId}`,
      `menu:full:${restaurantId}`,
      `menu:available:${restaurantId}`,
      `menu:category:items:${restaurantId}:*`
    ];

    for (const pattern of patterns) {
      await this.cache.invalidatePattern(pattern);
    }
  }

  async invalidateCategoryCache(restaurantId: string, categoryId: string): Promise<void> {
    const patterns = [
      `menu:category:${restaurantId}:${categoryId}`,
      `menu:category:items:${restaurantId}:${categoryId}`,
      `menu:full:${restaurantId}`
    ];

    for (const pattern of patterns) {
      await this.cache.invalidatePattern(pattern);
    }
  }

  // Search cache
  async getSearchResults(restaurantId: string, searchTerm: string): Promise<MenuItem[] | null> {
    const key = `menu:search:${restaurantId}:${searchTerm.toLowerCase()}`;
    return this.cache.get<MenuItem[]>(key, { ttl: 600 }); // 10 minutes
  }

  async setSearchResults(restaurantId: string, searchTerm: string, results: MenuItem[]): Promise<void> {
    const key = `menu:search:${restaurantId}:${searchTerm.toLowerCase()}`;
    await this.cache.set(key, results, { ttl: 600 }); // 10 minutes
  }

  // Popular items cache
  async getPopularItems(restaurantId: string): Promise<MenuItem[] | null> {
    const key = `menu:popular:${restaurantId}`;
    return this.cache.get<MenuItem[]>(key, { ttl: 3600 }); // 1 hour
  }

  async setPopularItems(restaurantId: string, items: MenuItem[]): Promise<void> {
    const key = `menu:popular:${restaurantId}`;
    await this.cache.set(key, items, { ttl: 3600 }); // 1 hour
  }
}