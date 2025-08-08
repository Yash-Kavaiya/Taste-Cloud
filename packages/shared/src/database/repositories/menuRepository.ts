import { BaseRepository } from '../baseRepository';
import { DatabaseConnection } from '../config';
import { MenuItem, MenuCategory } from '../../types/database';

export interface CreateMenuItemData {
  restaurantId: string;
  categoryId?: string;
  name: string;
  description?: string;
  price: number;
  preparationTime?: number;
  isAvailable?: boolean;
  imageUrl?: string;
  nutritionalInfo?: Record<string, any>;
  allergenInfo?: string[];
}

export interface UpdateMenuItemData {
  categoryId?: string;
  name?: string;
  description?: string;
  price?: number;
  preparationTime?: number;
  isAvailable?: boolean;
  imageUrl?: string;
  nutritionalInfo?: Record<string, any>;
  allergenInfo?: string[];
}

export interface CreateMenuCategoryData {
  restaurantId: string;
  name: string;
  description?: string;
  displayOrder?: number;
  isActive?: boolean;
}

export interface UpdateMenuCategoryData {
  name?: string;
  description?: string;
  displayOrder?: number;
  isActive?: boolean;
}

export class MenuItemRepository extends BaseRepository {
  constructor(db: DatabaseConnection) {
    super(db, 'menu_items');
  }

  async create(data: CreateMenuItemData): Promise<MenuItem> {
    const itemData = {
      ...data,
      restaurant_id: data.restaurantId,
      category_id: data.categoryId,
      is_available: data.isAvailable ?? true,
      preparation_time: data.preparationTime,
      image_url: data.imageUrl,
      nutritional_info: data.nutritionalInfo ? JSON.stringify(data.nutritionalInfo) : null,
      allergen_info: data.allergenInfo,
      created_at: new Date(),
      updated_at: new Date()
    };
    
    return super.create<MenuItem>(itemData);
  }

  async update(id: string, data: UpdateMenuItemData): Promise<MenuItem | null> {
    const updateData = {
      ...data,
      category_id: data.categoryId,
      is_available: data.isAvailable,
      preparation_time: data.preparationTime,
      image_url: data.imageUrl,
      nutritional_info: data.nutritionalInfo ? JSON.stringify(data.nutritionalInfo) : undefined,
      allergen_info: data.allergenInfo,
      updated_at: new Date()
    };
    
    return super.update<MenuItem>(id, updateData);
  }

  async findByRestaurant(restaurantId: string): Promise<MenuItem[]> {
    return this.findAll<MenuItem>({ restaurant_id: restaurantId });
  }

  async findByCategory(categoryId: string): Promise<MenuItem[]> {
    return this.findAll<MenuItem>({ category_id: categoryId });
  }

  async findAvailableItems(restaurantId: string): Promise<MenuItem[]> {
    return this.findAll<MenuItem>({ 
      restaurant_id: restaurantId, 
      is_available: true 
    });
  }

  async updateAvailability(id: string, isAvailable: boolean): Promise<MenuItem | null> {
    return this.update(id, { isAvailable });
  }

  async findByPriceRange(restaurantId: string, minPrice: number, maxPrice: number): Promise<MenuItem[]> {
    const query = `
      SELECT * FROM menu_items 
      WHERE restaurant_id = $1 AND price BETWEEN $2 AND $3 
      ORDER BY price ASC
    `;
    const result = await this.query<MenuItem>(query, [restaurantId, minPrice, maxPrice]);
    return result.rows;
  }

  async searchByName(restaurantId: string, searchTerm: string): Promise<MenuItem[]> {
    const query = `
      SELECT * FROM menu_items 
      WHERE restaurant_id = $1 AND name ILIKE $2 
      ORDER BY name ASC
    `;
    const result = await this.query<MenuItem>(query, [restaurantId, `%${searchTerm}%`]);
    return result.rows;
  }

  async getMenuWithCategories(restaurantId: string): Promise<{
    categories: MenuCategory[];
    items: MenuItem[];
  }> {
    const categoriesQuery = `
      SELECT * FROM menu_categories 
      WHERE restaurant_id = $1 AND is_active = true 
      ORDER BY display_order ASC, name ASC
    `;
    
    const itemsQuery = `
      SELECT mi.*, mc.name as category_name 
      FROM menu_items mi
      LEFT JOIN menu_categories mc ON mi.category_id = mc.id
      WHERE mi.restaurant_id = $1
      ORDER BY mc.display_order ASC, mi.name ASC
    `;

    const [categoriesResult, itemsResult] = await Promise.all([
      this.query<MenuCategory>(categoriesQuery, [restaurantId]),
      this.query<MenuItem>(itemsQuery, [restaurantId])
    ]);

    return {
      categories: categoriesResult.rows,
      items: itemsResult.rows
    };
  }

  async findAll<T>(conditions: Record<string, any>): Promise<T[]> {
    return super.findAll<T>(conditions);
  }
}

export class MenuCategoryRepository extends BaseRepository {
  constructor(db: DatabaseConnection) {
    super(db, 'menu_categories');
  }

  async create(data: CreateMenuCategoryData): Promise<MenuCategory> {
    const categoryData = {
      ...data,
      restaurant_id: data.restaurantId,
      display_order: data.displayOrder ?? 0,
      is_active: data.isActive ?? true,
      created_at: new Date(),
      updated_at: new Date()
    };
    
    return super.create<MenuCategory>(categoryData);
  }

  async update(id: string, data: UpdateMenuCategoryData): Promise<MenuCategory | null> {
    const updateData = {
      ...data,
      display_order: data.displayOrder,
      is_active: data.isActive,
      updated_at: new Date()
    };
    
    return super.update<MenuCategory>(id, updateData);
  }

  async findByRestaurant(restaurantId: string): Promise<MenuCategory[]> {
    return this.findAll<MenuCategory>({ 
      restaurant_id: restaurantId 
    });
  }

  async findActiveCategories(restaurantId: string): Promise<MenuCategory[]> {
    const query = `
      SELECT * FROM menu_categories 
      WHERE restaurant_id = $1 AND is_active = true 
      ORDER BY display_order ASC, name ASC
    `;
    const result = await this.query<MenuCategory>(query, [restaurantId]);
    return result.rows;
  }

  async reorderCategories(restaurantId: string, categoryOrders: Array<{ id: string; displayOrder: number }>): Promise<void> {
    await this.transaction(async (client) => {
      for (const { id, displayOrder } of categoryOrders) {
        await client.query(
          'UPDATE menu_categories SET display_order = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 AND restaurant_id = $3',
          [displayOrder, id, restaurantId]
        );
      }
    });
  }
}