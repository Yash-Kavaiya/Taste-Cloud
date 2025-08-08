import { BaseRepository } from '../baseRepository';
import { DatabaseConnection } from '../config';
import { Order, OrderItem, OrderStatus } from '../../types/database';

export interface CreateOrderData {
  restaurantId: string;
  tableId?: string;
  customerId?: string;
  staffId: string;
  orderNumber: string;
  status?: OrderStatus;
  specialInstructions?: string;
  estimatedCompletionTime?: Date;
}

export interface UpdateOrderData {
  tableId?: string;
  customerId?: string;
  status?: OrderStatus;
  totalAmount?: number;
  specialInstructions?: string;
  estimatedCompletionTime?: Date;
  completedAt?: Date;
}

export interface CreateOrderItemData {
  orderId: string;
  menuItemId: string;
  quantity: number;
  unitPrice: number;
  specialInstructions?: string;
}

export interface OrderFilters {
  restaurantId?: string;
  status?: OrderStatus;
  tableId?: string;
  customerId?: string;
  staffId?: string;
  dateFrom?: Date;
  dateTo?: Date;
}

export class OrderRepository extends BaseRepository {
  constructor(db: DatabaseConnection) {
    super(db, 'orders');
  }

  async create(data: CreateOrderData): Promise<Order> {
    const orderData = {
      ...data,
      restaurant_id: data.restaurantId,
      table_id: data.tableId,
      customer_id: data.customerId,
      staff_id: data.staffId,
      order_number: data.orderNumber,
      status: data.status ?? OrderStatus.PENDING,
      special_instructions: data.specialInstructions,
      estimated_completion_time: data.estimatedCompletionTime,
      created_at: new Date(),
      updated_at: new Date()
    };
    
    return super.create<Order>(orderData);
  }

  async update(id: string, data: UpdateOrderData): Promise<Order | null> {
    const updateData = {
      ...data,
      table_id: data.tableId,
      customer_id: data.customerId,
      total_amount: data.totalAmount,
      special_instructions: data.specialInstructions,
      estimated_completion_time: data.estimatedCompletionTime,
      completed_at: data.completedAt,
      updated_at: new Date()
    };
    
    return super.update<Order>(id, updateData);
  }

  async findByRestaurant(restaurantId: string, filters: Omit<OrderFilters, 'restaurantId'> = {}): Promise<Order[]> {
    let query = `
      SELECT o.*, t.table_number, u.first_name as staff_first_name, u.last_name as staff_last_name
      FROM orders o
      LEFT JOIN tables t ON o.table_id = t.id
      LEFT JOIN users u ON o.staff_id = u.id
      WHERE o.restaurant_id = $1
    `;
    
    const params: any[] = [restaurantId];
    let paramIndex = 2;

    if (filters.status) {
      query += ` AND o.status = $${paramIndex}`;
      params.push(filters.status);
      paramIndex++;
    }

    if (filters.tableId) {
      query += ` AND o.table_id = $${paramIndex}`;
      params.push(filters.tableId);
      paramIndex++;
    }

    if (filters.customerId) {
      query += ` AND o.customer_id = $${paramIndex}`;
      params.push(filters.customerId);
      paramIndex++;
    }

    if (filters.staffId) {
      query += ` AND o.staff_id = $${paramIndex}`;
      params.push(filters.staffId);
      paramIndex++;
    }

    if (filters.dateFrom) {
      query += ` AND o.created_at >= $${paramIndex}`;
      params.push(filters.dateFrom);
      paramIndex++;
    }

    if (filters.dateTo) {
      query += ` AND o.created_at <= $${paramIndex}`;
      params.push(filters.dateTo);
      paramIndex++;
    }

    query += ' ORDER BY o.created_at DESC';

    const result = await this.query<Order>(query, params);
    return result.rows;
  }

  async findActiveOrders(restaurantId: string): Promise<Order[]> {
    return this.findByRestaurant(restaurantId, {
      status: OrderStatus.PENDING
    });
  }

  async findByOrderNumber(orderNumber: string): Promise<Order | null> {
    const query = 'SELECT * FROM orders WHERE order_number = $1';
    const result = await this.query<Order>(query, [orderNumber]);
    return result.rows[0] || null;
  }

  async updateStatus(id: string, status: OrderStatus): Promise<Order | null> {
    const updateData: UpdateOrderData = { status };
    
    if (status === OrderStatus.SERVED) {
      updateData.completedAt = new Date();
    }
    
    return this.update(id, updateData);
  }

  async getOrderWithItems(orderId: string): Promise<{
    order: Order | null;
    items: OrderItem[];
  }> {
    const orderQuery = `
      SELECT o.*, t.table_number, u.first_name as staff_first_name, u.last_name as staff_last_name
      FROM orders o
      LEFT JOIN tables t ON o.table_id = t.id
      LEFT JOIN users u ON o.staff_id = u.id
      WHERE o.id = $1
    `;

    const itemsQuery = `
      SELECT oi.*, mi.name as menu_item_name, mi.description as menu_item_description
      FROM order_items oi
      JOIN menu_items mi ON oi.menu_item_id = mi.id
      WHERE oi.order_id = $1
      ORDER BY oi.created_at ASC
    `;

    const [orderResult, itemsResult] = await Promise.all([
      this.query<Order>(orderQuery, [orderId]),
      this.query<OrderItem>(itemsQuery, [orderId])
    ]);

    return {
      order: orderResult.rows[0] || null,
      items: itemsResult.rows
    };
  }

  async getOrderStats(restaurantId: string, dateFrom?: Date, dateTo?: Date): Promise<{
    total: number;
    byStatus: Record<OrderStatus, number>;
    totalRevenue: number;
    averageOrderValue: number;
  }> {
    let query = `
      SELECT 
        COUNT(*) as total,
        COUNT(*) FILTER (WHERE status = 'pending') as pending,
        COUNT(*) FILTER (WHERE status = 'preparing') as preparing,
        COUNT(*) FILTER (WHERE status = 'ready') as ready,
        COUNT(*) FILTER (WHERE status = 'served') as served,
        COUNT(*) FILTER (WHERE status = 'cancelled') as cancelled,
        COALESCE(SUM(total_amount), 0) as total_revenue,
        COALESCE(AVG(total_amount), 0) as average_order_value
      FROM orders 
      WHERE restaurant_id = $1
    `;

    const params: any[] = [restaurantId];
    let paramIndex = 2;

    if (dateFrom) {
      query += ` AND created_at >= $${paramIndex}`;
      params.push(dateFrom);
      paramIndex++;
    }

    if (dateTo) {
      query += ` AND created_at <= $${paramIndex}`;
      params.push(dateTo);
      paramIndex++;
    }

    const result = await this.query(query, params);
    const row = result.rows[0];

    return {
      total: parseInt(row.total),
      byStatus: {
        [OrderStatus.PENDING]: parseInt(row.pending),
        [OrderStatus.PREPARING]: parseInt(row.preparing),
        [OrderStatus.READY]: parseInt(row.ready),
        [OrderStatus.SERVED]: parseInt(row.served),
        [OrderStatus.CANCELLED]: parseInt(row.cancelled)
      },
      totalRevenue: parseFloat(row.total_revenue),
      averageOrderValue: parseFloat(row.average_order_value)
    };
  }

  async generateOrderNumber(restaurantId: string): Promise<string> {
    const today = new Date().toISOString().split('T')[0].replace(/-/g, '');
    
    const query = `
      SELECT COUNT(*) as count 
      FROM orders 
      WHERE restaurant_id = $1 AND DATE(created_at) = CURRENT_DATE
    `;
    
    const result = await this.query(query, [restaurantId]);
    const dailyCount = parseInt(result.rows[0].count) + 1;
    
    return `ORD-${today}-${dailyCount.toString().padStart(4, '0')}`;
  }
}

export class OrderItemRepository extends BaseRepository {
  constructor(db: DatabaseConnection) {
    super(db, 'order_items');
  }

  async create(data: CreateOrderItemData): Promise<OrderItem> {
    const itemData = {
      order_id: data.orderId,
      menu_item_id: data.menuItemId,
      quantity: data.quantity,
      unit_price: data.unitPrice,
      special_instructions: data.specialInstructions,
      created_at: new Date()
    };
    
    return super.create<OrderItem>(itemData);
  }

  async findByOrder(orderId: string): Promise<OrderItem[]> {
    const query = `
      SELECT oi.*, mi.name as menu_item_name, mi.description as menu_item_description
      FROM order_items oi
      JOIN menu_items mi ON oi.menu_item_id = mi.id
      WHERE oi.order_id = $1
      ORDER BY oi.created_at ASC
    `;
    
    const result = await this.query<OrderItem>(query, [orderId]);
    return result.rows;
  }

  async bulkCreateItems(items: CreateOrderItemData[]): Promise<OrderItem[]> {
    return this.transaction(async (client) => {
      const results: OrderItem[] = [];
      
      for (const item of items) {
        const query = `
          INSERT INTO order_items (order_id, menu_item_id, quantity, unit_price, special_instructions, created_at)
          VALUES ($1, $2, $3, $4, $5, $6)
          RETURNING *
        `;
        
        const result = await client.query(query, [
          item.orderId,
          item.menuItemId,
          item.quantity,
          item.unitPrice,
          item.specialInstructions,
          new Date()
        ]);
        
        results.push(result.rows[0]);
      }
      
      return results;
    });
  }

  async updateQuantity(id: string, quantity: number): Promise<OrderItem | null> {
    const query = `
      UPDATE order_items 
      SET quantity = $1 
      WHERE id = $2 
      RETURNING *
    `;
    
    const result = await this.query<OrderItem>(query, [quantity, id]);
    return result.rows[0] || null;
  }

  async deleteByOrder(orderId: string): Promise<void> {
    const query = 'DELETE FROM order_items WHERE order_id = $1';
    await this.query(query, [orderId]);
  }
}