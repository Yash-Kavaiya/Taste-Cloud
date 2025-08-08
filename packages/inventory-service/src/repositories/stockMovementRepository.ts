import { BaseRepository, DatabaseConnection } from '@restaurant/shared';
import { StockMovement } from '../types/inventory';

export class StockMovementRepository extends BaseRepository {
  constructor(db: DatabaseConnection) {
    super(db, 'stock_movements');
  }

  async findByStockItem(stockItemId: string, limit: number = 50): Promise<StockMovement[]> {
    const query = `
      SELECT sm.*, si.name as stock_item_name
      FROM stock_movements sm
      JOIN stock_items si ON sm.stock_item_id = si.id
      WHERE sm.stock_item_id = $1
      ORDER BY sm.created_at DESC
      LIMIT $2
    `;
    const result = await this.query<StockMovement>(query, [stockItemId, limit]);
    return result.rows;
  }

  async findByRestaurant(restaurantId: string, limit: number = 100): Promise<StockMovement[]> {
    const query = `
      SELECT sm.*, si.name as stock_item_name
      FROM stock_movements sm
      JOIN stock_items si ON sm.stock_item_id = si.id
      WHERE si.restaurant_id = $1
      ORDER BY sm.created_at DESC
      LIMIT $2
    `;
    const result = await this.query<StockMovement>(query, [restaurantId, limit]);
    return result.rows;
  }

  async findByMovementType(
    restaurantId: string, 
    movementType: string, 
    startDate?: Date, 
    endDate?: Date
  ): Promise<StockMovement[]> {
    let whereConditions = ['si.restaurant_id = $1', 'sm.movement_type = $2'];
    let values: any[] = [restaurantId, movementType];
    let paramIndex = 3;

    if (startDate) {
      whereConditions.push(`sm.created_at >= $${paramIndex}`);
      values.push(startDate);
      paramIndex++;
    }

    if (endDate) {
      whereConditions.push(`sm.created_at <= $${paramIndex}`);
      values.push(endDate);
      paramIndex++;
    }

    const query = `
      SELECT sm.*, si.name as stock_item_name, si.unit, si.cost_per_unit
      FROM stock_movements sm
      JOIN stock_items si ON sm.stock_item_id = si.id
      WHERE ${whereConditions.join(' AND ')}
      ORDER BY sm.created_at DESC
    `;

    const result = await this.query<StockMovement>(query, values);
    return result.rows;
  }

  async createMovement(movement: Omit<StockMovement, 'id' | 'createdAt'>): Promise<StockMovement> {
    const query = `
      INSERT INTO stock_movements (
        stock_item_id, movement_type, quantity, reference_type, 
        reference_id, notes, created_by, created_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, CURRENT_TIMESTAMP)
      RETURNING *
    `;

    const values = [
      movement.stockItemId,
      movement.movementType,
      movement.quantity,
      movement.referenceType,
      movement.referenceId,
      movement.notes,
      movement.createdBy
    ];

    const result = await this.query<StockMovement>(query, values);
    return result.rows[0];
  }

  async getConsumptionReport(
    restaurantId: string, 
    startDate: Date, 
    endDate: Date
  ): Promise<Array<{
    stockItemId: string;
    stockItemName: string;
    totalConsumed: number;
    unit: string;
    totalValue: number;
  }>> {
    const query = `
      SELECT 
        si.id as stock_item_id,
        si.name as stock_item_name,
        si.unit,
        COALESCE(SUM(CASE WHEN sm.movement_type = 'out' THEN sm.quantity ELSE 0 END), 0) as total_consumed,
        COALESCE(SUM(CASE WHEN sm.movement_type = 'out' THEN sm.quantity * si.cost_per_unit ELSE 0 END), 0) as total_value
      FROM stock_items si
      LEFT JOIN stock_movements sm ON si.id = sm.stock_item_id 
        AND sm.created_at >= $2 
        AND sm.created_at <= $3
      WHERE si.restaurant_id = $1
      GROUP BY si.id, si.name, si.unit
      HAVING SUM(CASE WHEN sm.movement_type = 'out' THEN sm.quantity ELSE 0 END) > 0
      ORDER BY total_consumed DESC
    `;

    const result = await this.query(query, [restaurantId, startDate, endDate]);
    return result.rows.map(row => ({
      stockItemId: row.stock_item_id,
      stockItemName: row.stock_item_name,
      totalConsumed: parseFloat(row.total_consumed) || 0,
      unit: row.unit,
      totalValue: parseFloat(row.total_value) || 0,
    }));
  }

  async getWasteReport(
    restaurantId: string, 
    startDate: Date, 
    endDate: Date
  ): Promise<Array<{
    stockItemId: string;
    stockItemName: string;
    totalWasted: number;
    unit: string;
    wasteValue: number;
  }>> {
    const query = `
      SELECT 
        si.id as stock_item_id,
        si.name as stock_item_name,
        si.unit,
        COALESCE(SUM(sm.quantity), 0) as total_wasted,
        COALESCE(SUM(sm.quantity * si.cost_per_unit), 0) as waste_value
      FROM stock_movements sm
      JOIN stock_items si ON sm.stock_item_id = si.id
      WHERE si.restaurant_id = $1 
        AND sm.movement_type = 'waste'
        AND sm.created_at >= $2 
        AND sm.created_at <= $3
      GROUP BY si.id, si.name, si.unit
      ORDER BY waste_value DESC
    `;

    const result = await this.query(query, [restaurantId, startDate, endDate]);
    return result.rows.map(row => ({
      stockItemId: row.stock_item_id,
      stockItemName: row.stock_item_name,
      totalWasted: parseFloat(row.total_wasted) || 0,
      unit: row.unit,
      wasteValue: parseFloat(row.waste_value) || 0,
    }));
  }
}