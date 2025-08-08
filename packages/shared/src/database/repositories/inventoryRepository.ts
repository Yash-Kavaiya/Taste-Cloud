import { BaseRepository } from '../baseRepository';
import { DatabaseConnection } from '../config';
import { StockItem, StockMovement, Supplier, PurchaseOrder, PurchaseOrderItem, RecipeIngredient, StockUnit, PurchaseOrderStatus } from '../../types/database';

export interface CreateStockItemData {
  restaurantId: string;
  supplierId?: string;
  name: string;
  description?: string;
  sku?: string;
  currentQuantity?: number;
  minimumQuantity?: number;
  maximumQuantity?: number;
  unit: StockUnit;
  costPerUnit?: number;
  expiryDate?: Date;
  storageLocation?: string;
}

export interface UpdateStockItemData {
  supplierId?: string;
  name?: string;
  description?: string;
  sku?: string;
  currentQuantity?: number;
  minimumQuantity?: number;
  maximumQuantity?: number;
  unit?: StockUnit;
  costPerUnit?: number;
  expiryDate?: Date;
  storageLocation?: string;
}

export interface CreateStockMovementData {
  stockItemId: string;
  movementType: 'in' | 'out' | 'adjustment' | 'waste';
  quantity: number;
  referenceType?: string;
  referenceId?: string;
  notes?: string;
  createdBy?: string;
}

export interface CreateSupplierData {
  restaurantId: string;
  name: string;
  contactPerson?: string;
  email?: string;
  phone?: string;
  address?: string;
  paymentTerms?: string;
  isActive?: boolean;
}

export interface UpdateSupplierData {
  name?: string;
  contactPerson?: string;
  email?: string;
  phone?: string;
  address?: string;
  paymentTerms?: string;
  isActive?: boolean;
}

export class StockItemRepository extends BaseRepository {
  constructor(db: DatabaseConnection) {
    super(db, 'stock_items');
  }

  async create(data: CreateStockItemData): Promise<StockItem> {
    const stockData = {
      restaurant_id: data.restaurantId,
      supplier_id: data.supplierId,
      name: data.name,
      description: data.description,
      sku: data.sku,
      current_quantity: data.currentQuantity ?? 0,
      minimum_quantity: data.minimumQuantity ?? 0,
      maximum_quantity: data.maximumQuantity,
      unit: data.unit,
      cost_per_unit: data.costPerUnit,
      expiry_date: data.expiryDate,
      storage_location: data.storageLocation,
      created_at: new Date(),
      updated_at: new Date()
    };
    
    return super.create<StockItem>(stockData);
  }

  async update(id: string, data: UpdateStockItemData): Promise<StockItem | null> {
    const updateData = {
      supplier_id: data.supplierId,
      name: data.name,
      description: data.description,
      sku: data.sku,
      current_quantity: data.currentQuantity,
      minimum_quantity: data.minimumQuantity,
      maximum_quantity: data.maximumQuantity,
      unit: data.unit,
      cost_per_unit: data.costPerUnit,
      expiry_date: data.expiryDate,
      storage_location: data.storageLocation,
      updated_at: new Date()
    };
    
    return super.update<StockItem>(id, updateData);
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

  async findBySku(sku: string): Promise<StockItem | null> {
    const query = 'SELECT * FROM stock_items WHERE sku = $1';
    const result = await this.query<StockItem>(query, [sku]);
    return result.rows[0] || null;
  }

  async findLowStockItems(restaurantId: string): Promise<StockItem[]> {
    const query = `
      SELECT si.*, s.name as supplier_name
      FROM stock_items si
      LEFT JOIN suppliers s ON si.supplier_id = s.id
      WHERE si.restaurant_id = $1 AND si.current_quantity <= si.minimum_quantity
      ORDER BY (si.current_quantity / si.minimum_quantity) ASC
    `;
    
    const result = await this.query<StockItem>(query, [restaurantId]);
    return result.rows;
  }

  async findExpiringItems(restaurantId: string, daysAhead: number = 7): Promise<StockItem[]> {
    const query = `
      SELECT si.*, s.name as supplier_name
      FROM stock_items si
      LEFT JOIN suppliers s ON si.supplier_id = s.id
      WHERE si.restaurant_id = $1 
        AND si.expiry_date IS NOT NULL 
        AND si.expiry_date <= CURRENT_DATE + INTERVAL '${daysAhead} days'
      ORDER BY si.expiry_date ASC
    `;
    
    const result = await this.query<StockItem>(query, [restaurantId]);
    return result.rows;
  }

  async updateQuantity(id: string, newQuantity: number, movementType: 'in' | 'out' | 'adjustment' | 'waste', notes?: string, createdBy?: string): Promise<StockItem | null> {
    return this.transaction(async (client) => {
      // Get current quantity
      const currentResult = await client.query('SELECT current_quantity FROM stock_items WHERE id = $1', [id]);
      if (currentResult.rows.length === 0) {
        throw new Error('Stock item not found');
      }
      
      const currentQuantity = parseFloat(currentResult.rows[0].current_quantity);
      const quantityDifference = newQuantity - currentQuantity;

      // Update stock quantity
      const updateResult = await client.query(
        'UPDATE stock_items SET current_quantity = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 RETURNING *',
        [newQuantity, id]
      );

      // Record stock movement
      await client.query(
        `INSERT INTO stock_movements (stock_item_id, movement_type, quantity, notes, created_by, created_at)
         VALUES ($1, $2, $3, $4, $5, CURRENT_TIMESTAMP)`,
        [id, movementType, quantityDifference, notes, createdBy]
      );

      return updateResult.rows[0];
    });
  }

  async deductStock(stockItemId: string, quantity: number, referenceType?: string, referenceId?: string, createdBy?: string): Promise<void> {
    await this.transaction(async (client) => {
      // Check current stock
      const stockResult = await client.query('SELECT current_quantity FROM stock_items WHERE id = $1', [stockItemId]);
      if (stockResult.rows.length === 0) {
        throw new Error('Stock item not found');
      }

      const currentQuantity = parseFloat(stockResult.rows[0].current_quantity);
      if (currentQuantity < quantity) {
        throw new Error('Insufficient stock');
      }

      // Update stock
      await client.query(
        'UPDATE stock_items SET current_quantity = current_quantity - $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
        [quantity, stockItemId]
      );

      // Record movement
      await client.query(
        `INSERT INTO stock_movements (stock_item_id, movement_type, quantity, reference_type, reference_id, created_by, created_at)
         VALUES ($1, 'out', $2, $3, $4, $5, CURRENT_TIMESTAMP)`,
        [stockItemId, -quantity, referenceType, referenceId, createdBy]
      );
    });
  }

  async getStockValue(restaurantId: string): Promise<number> {
    const query = `
      SELECT COALESCE(SUM(current_quantity * COALESCE(cost_per_unit, 0)), 0) as total_value
      FROM stock_items 
      WHERE restaurant_id = $1
    `;
    
    const result = await this.query(query, [restaurantId]);
    return parseFloat(result.rows[0].total_value);
  }
}

export class StockMovementRepository extends BaseRepository {
  constructor(db: DatabaseConnection) {
    super(db, 'stock_movements');
  }

  async create(data: CreateStockMovementData): Promise<StockMovement> {
    const movementData = {
      stock_item_id: data.stockItemId,
      movement_type: data.movementType,
      quantity: data.quantity,
      reference_type: data.referenceType,
      reference_id: data.referenceId,
      notes: data.notes,
      created_by: data.createdBy,
      created_at: new Date()
    };
    
    return super.create<StockMovement>(movementData);
  }

  async findByStockItem(stockItemId: string): Promise<StockMovement[]> {
    const query = `
      SELECT sm.*, si.name as stock_item_name, u.first_name, u.last_name
      FROM stock_movements sm
      JOIN stock_items si ON sm.stock_item_id = si.id
      LEFT JOIN users u ON sm.created_by = u.id
      WHERE sm.stock_item_id = $1
      ORDER BY sm.created_at DESC
    `;
    
    const result = await this.query<StockMovement>(query, [stockItemId]);
    return result.rows;
  }

  async findByDateRange(restaurantId: string, dateFrom: Date, dateTo: Date): Promise<StockMovement[]> {
    const query = `
      SELECT sm.*, si.name as stock_item_name, u.first_name, u.last_name
      FROM stock_movements sm
      JOIN stock_items si ON sm.stock_item_id = si.id
      LEFT JOIN users u ON sm.created_by = u.id
      WHERE si.restaurant_id = $1 AND sm.created_at BETWEEN $2 AND $3
      ORDER BY sm.created_at DESC
    `;
    
    const result = await this.query<StockMovement>(query, [restaurantId, dateFrom, dateTo]);
    return result.rows;
  }
}

export class SupplierRepository extends BaseRepository {
  constructor(db: DatabaseConnection) {
    super(db, 'suppliers');
  }

  async create(data: CreateSupplierData): Promise<Supplier> {
    const supplierData = {
      restaurant_id: data.restaurantId,
      name: data.name,
      contact_person: data.contactPerson,
      email: data.email,
      phone: data.phone,
      address: data.address,
      payment_terms: data.paymentTerms,
      is_active: data.isActive ?? true,
      created_at: new Date(),
      updated_at: new Date()
    };
    
    return super.create<Supplier>(supplierData);
  }

  async update(id: string, data: UpdateSupplierData): Promise<Supplier | null> {
    const updateData = {
      name: data.name,
      contact_person: data.contactPerson,
      email: data.email,
      phone: data.phone,
      address: data.address,
      payment_terms: data.paymentTerms,
      is_active: data.isActive,
      updated_at: new Date()
    };
    
    return super.update<Supplier>(id, updateData);
  }

  async findByRestaurant(restaurantId: string): Promise<Supplier[]> {
    return this.findAll<Supplier>({ restaurant_id: restaurantId });
  }

  async findActiveSuppliers(restaurantId: string): Promise<Supplier[]> {
    return this.findAll<Supplier>({ 
      restaurant_id: restaurantId, 
      is_active: true 
    });
  }

  async findByEmail(email: string): Promise<Supplier | null> {
    const query = 'SELECT * FROM suppliers WHERE email = $1';
    const result = await this.query<Supplier>(query, [email]);
    return result.rows[0] || null;
  }
}

export class RecipeIngredientRepository extends BaseRepository {
  constructor(db: DatabaseConnection) {
    super(db, 'recipe_ingredients');
  }

  async create(menuItemId: string, stockItemId: string, quantityRequired: number): Promise<RecipeIngredient> {
    const recipeData = {
      menu_item_id: menuItemId,
      stock_item_id: stockItemId,
      quantity_required: quantityRequired,
      created_at: new Date()
    };
    
    return super.create<RecipeIngredient>(recipeData);
  }

  async findByMenuItem(menuItemId: string): Promise<RecipeIngredient[]> {
    const query = `
      SELECT ri.*, si.name as stock_item_name, si.unit, si.current_quantity
      FROM recipe_ingredients ri
      JOIN stock_items si ON ri.stock_item_id = si.id
      WHERE ri.menu_item_id = $1
      ORDER BY si.name ASC
    `;
    
    const result = await this.query<RecipeIngredient>(query, [menuItemId]);
    return result.rows;
  }

  async updateQuantityRequired(menuItemId: string, stockItemId: string, quantityRequired: number): Promise<RecipeIngredient | null> {
    const query = `
      UPDATE recipe_ingredients 
      SET quantity_required = $1 
      WHERE menu_item_id = $2 AND stock_item_id = $3 
      RETURNING *
    `;
    
    const result = await this.query<RecipeIngredient>(query, [quantityRequired, menuItemId, stockItemId]);
    return result.rows[0] || null;
  }

  async deleteByMenuItem(menuItemId: string): Promise<void> {
    const query = 'DELETE FROM recipe_ingredients WHERE menu_item_id = $1';
    await this.query(query, [menuItemId]);
  }

  async checkAvailability(menuItemId: string, quantity: number = 1): Promise<{
    available: boolean;
    missingIngredients: Array<{
      stockItemId: string;
      name: string;
      required: number;
      available: number;
      shortage: number;
    }>;
  }> {
    const query = `
      SELECT ri.stock_item_id, si.name, ri.quantity_required, si.current_quantity
      FROM recipe_ingredients ri
      JOIN stock_items si ON ri.stock_item_id = si.id
      WHERE ri.menu_item_id = $1
    `;
    
    const result = await this.query(query, [menuItemId]);
    const missingIngredients: any[] = [];
    
    for (const ingredient of result.rows) {
      const required = ingredient.quantity_required * quantity;
      const available = ingredient.current_quantity;
      
      if (available < required) {
        missingIngredients.push({
          stockItemId: ingredient.stock_item_id,
          name: ingredient.name,
          required,
          available,
          shortage: required - available
        });
      }
    }
    
    return {
      available: missingIngredients.length === 0,
      missingIngredients
    };
  }
}