import { BaseRepository, DatabaseConnection } from '@restaurant/shared';
import { StockItem, StockMovement, InventoryFilters, LowStockAlert } from '../types/inventory';

export class StockRepository extends BaseRepository {
  constructor(db: DatabaseConnection) {
    super(db, 'stock_items');
  }

  async findByRestaurant(restaurantId: string): Promise<StockItem[]> {
    const query = `
      SELECT si.*, s.name as supplier_name
      FROM stock_items si
      LEFT JOIN suppliers s ON si.supplier_id = s.id
      WHERE si.restaurant_id = $1
      ORDER BY si.name ASC
    `;
    const result = await this.query<StockItem>(query, [restaurantId]);
    return result.rows;
  }

  async findWithFilters(filters: InventoryFilters): Promise<StockItem[]> {
    let whereConditions = ['si.restaurant_id = $1'];
    let values: any[] = [filters.restaurantId];
    let paramIndex = 2;

    if (filters.supplierId) {
      whereConditions.push(`si.supplier_id = $${paramIndex}`);
      values.push(filters.supplierId);
      paramIndex++;
    }

    if (filters.lowStock) {
      whereConditions.push('si.current_quantity <= si.minimum_quantity');
    }

    if (filters.outOfStock) {
      whereConditions.push('si.current_quantity = 0');
    }

    if (filters.expiringWithinDays) {
      whereConditions.push(`si.expiry_date <= CURRENT_DATE + INTERVAL '${filters.expiringWithinDays} days'`);
    }

    if (filters.searchTerm) {
      whereConditions.push(`(si.name ILIKE $${paramIndex} OR si.description ILIKE $${paramIndex} OR si.sku ILIKE $${paramIndex})`);
      values.push(`%${filters.searchTerm}%`);
      paramIndex++;
    }

    const query = `
      SELECT si.*, s.name as supplier_name
      FROM stock_items si
      LEFT JOIN suppliers s ON si.supplier_id = s.id
      WHERE ${whereConditions.join(' AND ')}
      ORDER BY si.name ASC
    `;

    const result = await this.query<StockItem>(query, values);
    return result.rows;
  }

  async findLowStockItems(restaurantId: string): Promise<LowStockAlert[]> {
    const query = `
      SELECT 
        si.id as stock_item_id,
        si.name as stock_item_name,
        si.current_quantity,
        si.minimum_quantity,
        si.unit,
        si.supplier_id,
        s.name as supplier_name,
        CASE 
          WHEN si.current_quantity = 0 THEN 'out_of_stock'
          WHEN si.current_quantity <= (si.minimum_quantity * 0.5) THEN 'critical'
          ELSE 'low'
        END as alert_level
      FROM stock_items si
      LEFT JOIN suppliers s ON si.supplier_id = s.id
      WHERE si.restaurant_id = $1 
        AND si.current_quantity <= si.minimum_quantity
      ORDER BY 
        CASE 
          WHEN si.current_quantity = 0 THEN 1
          WHEN si.current_quantity <= (si.minimum_quantity * 0.5) THEN 2
          ELSE 3
        END,
        si.name ASC
    `;

    const result = await this.query<LowStockAlert>(query, [restaurantId]);
    return result.rows;
  }

  async findExpiringItems(restaurantId: string, withinDays: number = 7): Promise<StockItem[]> {
    const query = `
      SELECT si.*, s.name as supplier_name
      FROM stock_items si
      LEFT JOIN suppliers s ON si.supplier_id = s.id
      WHERE si.restaurant_id = $1 
        AND si.expiry_date IS NOT NULL
        AND si.expiry_date <= CURRENT_DATE + INTERVAL '${withinDays} days'
        AND si.current_quantity > 0
      ORDER BY si.expiry_date ASC
    `;

    const result = await this.query<StockItem>(query, [restaurantId]);
    return result.rows;
  }

  async updateQuantity(stockItemId: string, newQuantity: number): Promise<StockItem | null> {
    const query = `
      UPDATE stock_items 
      SET current_quantity = $1, updated_at = CURRENT_TIMESTAMP
      WHERE id = $2
      RETURNING *
    `;
    const result = await this.query<StockItem>(query, [newQuantity, stockItemId]);
    return result.rows[0] || null;
  }

  async adjustQuantity(stockItemId: string, quantityChange: number): Promise<StockItem | null> {
    const query = `
      UPDATE stock_items 
      SET current_quantity = current_quantity + $1, updated_at = CURRENT_TIMESTAMP
      WHERE id = $2
      RETURNING *
    `;
    const result = await this.query<StockItem>(query, [quantityChange, stockItemId]);
    return result.rows[0] || null;
  }

  async getTotalValue(restaurantId: string): Promise<number> {
    const query = `
      SELECT COALESCE(SUM(current_quantity * COALESCE(cost_per_unit, 0)), 0) as total_value
      FROM stock_items
      WHERE restaurant_id = $1
    `;
    const result = await this.query(query, [restaurantId]);
    return parseFloat(result.rows[0].total_value) || 0;
  }

  async getStockCounts(restaurantId: string): Promise<{
    totalItems: number;
    lowStockItems: number;
    outOfStockItems: number;
  }> {
    const query = `
      SELECT 
        COUNT(*) as total_items,
        COUNT(CASE WHEN current_quantity <= minimum_quantity AND current_quantity > 0 THEN 1 END) as low_stock_items,
        COUNT(CASE WHEN current_quantity = 0 THEN 1 END) as out_of_stock_items
      FROM stock_items
      WHERE restaurant_id = $1
    `;
    const result = await this.query(query, [restaurantId]);
    return {
      totalItems: parseInt(result.rows[0].total_items) || 0,
      lowStockItems: parseInt(result.rows[0].low_stock_items) || 0,
      outOfStockItems: parseInt(result.rows[0].out_of_stock_items) || 0,
    };
  }
}