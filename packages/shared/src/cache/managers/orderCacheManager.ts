import { CacheService } from '../cacheService';
import { Order, OrderItem, OrderStatus } from '../../types/database';

export interface OrderWithItems {
  order: Order;
  items: OrderItem[];
}

export class OrderCacheManager {
  private cache: CacheService;
  private readonly TTL = {
    ACTIVE_ORDERS: 300, // 5 minutes
    ORDER_DETAILS: 1800, // 30 minutes
    ORDER_STATS: 600, // 10 minutes
    KITCHEN_QUEUE: 60, // 1 minute
    TABLE_ORDERS: 300 // 5 minutes
  };

  constructor(cache: CacheService) {
    this.cache = cache;
  }

  // Active Orders Cache
  async getActiveOrders(restaurantId: string): Promise<Order[] | null> {
    const key = `orders:active:${restaurantId}`;
    return this.cache.get<Order[]>(key, { ttl: this.TTL.ACTIVE_ORDERS });
  }

  async setActiveOrders(restaurantId: string, orders: Order[]): Promise<void> {
    const key = `orders:active:${restaurantId}`;
    await this.cache.set(key, orders, { ttl: this.TTL.ACTIVE_ORDERS });
  }

  async addActiveOrder(restaurantId: string, order: Order): Promise<void> {
    const activeOrders = await this.getActiveOrders(restaurantId) || [];
    
    // Remove existing order if present (for updates)
    const filteredOrders = activeOrders.filter(o => o.id !== order.id);
    
    // Add the new/updated order
    filteredOrders.push(order);
    
    await this.setActiveOrders(restaurantId, filteredOrders);
  }

  async removeActiveOrder(restaurantId: string, orderId: string): Promise<void> {
    const activeOrders = await this.getActiveOrders(restaurantId) || [];
    const filteredOrders = activeOrders.filter(o => o.id !== orderId);
    
    await this.setActiveOrders(restaurantId, filteredOrders);
  }

  // Order Details Cache
  async getOrderWithItems(orderId: string): Promise<OrderWithItems | null> {
    const key = `order:details:${orderId}`;
    return this.cache.get<OrderWithItems>(key, { ttl: this.TTL.ORDER_DETAILS });
  }

  async setOrderWithItems(orderId: string, orderData: OrderWithItems): Promise<void> {
    const key = `order:details:${orderId}`;
    await this.cache.set(key, orderData, { ttl: this.TTL.ORDER_DETAILS });
  }

  async deleteOrderDetails(orderId: string): Promise<void> {
    const key = `order:details:${orderId}`;
    await this.cache.del(key);
  }

  // Kitchen Queue Cache
  async getKitchenQueue(restaurantId: string): Promise<Order[] | null> {
    const key = `kitchen:queue:${restaurantId}`;
    return this.cache.get<Order[]>(key, { ttl: this.TTL.KITCHEN_QUEUE });
  }

  async setKitchenQueue(restaurantId: string, orders: Order[]): Promise<void> {
    const key = `kitchen:queue:${restaurantId}`;
    await this.cache.set(key, orders, { ttl: this.TTL.KITCHEN_QUEUE });
  }

  async updateKitchenQueue(restaurantId: string, order: Order): Promise<void> {
    const queue = await this.getKitchenQueue(restaurantId) || [];
    
    // Remove existing order
    const filteredQueue = queue.filter(o => o.id !== order.id);
    
    // Add order to queue if it's in preparing status
    if (order.status === OrderStatus.PREPARING) {
      filteredQueue.push(order);
      // Sort by estimated completion time
      filteredQueue.sort((a, b) => {
        if (!a.estimatedCompletionTime) return 1;
        if (!b.estimatedCompletionTime) return -1;
        return new Date(a.estimatedCompletionTime).getTime() - new Date(b.estimatedCompletionTime).getTime();
      });
    }
    
    await this.setKitchenQueue(restaurantId, filteredQueue);
  }

  // Table Orders Cache
  async getTableOrders(restaurantId: string, tableId: string): Promise<Order[] | null> {
    const key = `table:orders:${restaurantId}:${tableId}`;
    return this.cache.get<Order[]>(key, { ttl: this.TTL.TABLE_ORDERS });
  }

  async setTableOrders(restaurantId: string, tableId: string, orders: Order[]): Promise<void> {
    const key = `table:orders:${restaurantId}:${tableId}`;
    await this.cache.set(key, orders, { ttl: this.TTL.TABLE_ORDERS });
  }

  async addTableOrder(restaurantId: string, tableId: string, order: Order): Promise<void> {
    const tableOrders = await this.getTableOrders(restaurantId, tableId) || [];
    
    // Remove existing order if present
    const filteredOrders = tableOrders.filter(o => o.id !== order.id);
    
    // Add the new/updated order
    filteredOrders.push(order);
    
    await this.setTableOrders(restaurantId, tableId, filteredOrders);
  }

  async removeTableOrder(restaurantId: string, tableId: string, orderId: string): Promise<void> {
    const tableOrders = await this.getTableOrders(restaurantId, tableId) || [];
    const filteredOrders = tableOrders.filter(o => o.id !== orderId);
    
    if (filteredOrders.length > 0) {
      await this.setTableOrders(restaurantId, tableId, filteredOrders);
    } else {
      const key = `table:orders:${restaurantId}:${tableId}`;
      await this.cache.del(key);
    }
  }

  // Order Status Updates
  async updateOrderStatus(restaurantId: string, orderId: string, newStatus: OrderStatus): Promise<void> {
    // Update order details cache
    const orderDetails = await this.getOrderWithItems(orderId);
    if (orderDetails) {
      orderDetails.order.status = newStatus;
      if (newStatus === OrderStatus.SERVED) {
        orderDetails.order.completedAt = new Date();
      }
      await this.setOrderWithItems(orderId, orderDetails);
    }

    // Update active orders cache
    const activeOrders = await this.getActiveOrders(restaurantId) || [];
    const orderIndex = activeOrders.findIndex(o => o.id === orderId);
    if (orderIndex !== -1) {
      activeOrders[orderIndex].status = newStatus;
      if (newStatus === OrderStatus.SERVED) {
        activeOrders[orderIndex].completedAt = new Date();
      }
      await this.setActiveOrders(restaurantId, activeOrders);
    }

    // Update kitchen queue
    if (orderDetails) {
      await this.updateKitchenQueue(restaurantId, orderDetails.order);
    }

    // Update table orders if applicable
    if (orderDetails?.order.tableId) {
      const tableOrders = await this.getTableOrders(restaurantId, orderDetails.order.tableId) || [];
      const tableOrderIndex = tableOrders.findIndex(o => o.id === orderId);
      if (tableOrderIndex !== -1) {
        tableOrders[tableOrderIndex].status = newStatus;
        if (newStatus === OrderStatus.SERVED) {
          tableOrders[tableOrderIndex].completedAt = new Date();
        }
        await this.setTableOrders(restaurantId, orderDetails.order.tableId, tableOrders);
      }
    }
  }

  // Order Statistics Cache
  async getOrderStats(restaurantId: string, date: string): Promise<{
    total: number;
    byStatus: Record<OrderStatus, number>;
    totalRevenue: number;
    averageOrderValue: number;
  } | null> {
    const key = `orders:stats:${restaurantId}:${date}`;
    return this.cache.get(key, { ttl: this.TTL.ORDER_STATS });
  }

  async setOrderStats(restaurantId: string, date: string, stats: {
    total: number;
    byStatus: Record<OrderStatus, number>;
    totalRevenue: number;
    averageOrderValue: number;
  }): Promise<void> {
    const key = `orders:stats:${restaurantId}:${date}`;
    await this.cache.set(key, stats, { ttl: this.TTL.ORDER_STATS });
  }

  // Order Search Cache
  async getOrderSearchResults(restaurantId: string, searchTerm: string): Promise<Order[] | null> {
    const key = `orders:search:${restaurantId}:${searchTerm.toLowerCase()}`;
    return this.cache.get<Order[]>(key, { ttl: 300 }); // 5 minutes
  }

  async setOrderSearchResults(restaurantId: string, searchTerm: string, results: Order[]): Promise<void> {
    const key = `orders:search:${restaurantId}:${searchTerm.toLowerCase()}`;
    await this.cache.set(key, results, { ttl: 300 }); // 5 minutes
  }

  // Staff Orders Cache
  async getStaffOrders(restaurantId: string, staffId: string): Promise<Order[] | null> {
    const key = `staff:orders:${restaurantId}:${staffId}`;
    return this.cache.get<Order[]>(key, { ttl: this.TTL.TABLE_ORDERS });
  }

  async setStaffOrders(restaurantId: string, staffId: string, orders: Order[]): Promise<void> {
    const key = `staff:orders:${restaurantId}:${staffId}`;
    await this.cache.set(key, orders, { ttl: this.TTL.TABLE_ORDERS });
  }

  // Order Number Cache (for uniqueness checking)
  async isOrderNumberUsed(orderNumber: string): Promise<boolean> {
    const key = `order:number:${orderNumber}`;
    return await this.cache.exists(key);
  }

  async markOrderNumberUsed(orderNumber: string, orderId: string): Promise<void> {
    const key = `order:number:${orderNumber}`;
    await this.cache.set(key, orderId, { ttl: 86400 }); // 24 hours
  }

  // Bulk Cache Operations
  async warmOrderCache(restaurantId: string, orders: Order[]): Promise<void> {
    // Cache active orders
    const activeOrders = orders.filter(order => 
      [OrderStatus.PENDING, OrderStatus.PREPARING, OrderStatus.READY].includes(order.status)
    );
    await this.setActiveOrders(restaurantId, activeOrders);

    // Cache kitchen queue
    const kitchenOrders = orders.filter(order => order.status === OrderStatus.PREPARING);
    await this.setKitchenQueue(restaurantId, kitchenOrders);

    // Cache orders by table
    const ordersByTable = orders.reduce((acc, order) => {
      if (order.tableId) {
        if (!acc[order.tableId]) {
          acc[order.tableId] = [];
        }
        acc[order.tableId].push(order);
      }
      return acc;
    }, {} as Record<string, Order[]>);

    for (const [tableId, tableOrders] of Object.entries(ordersByTable)) {
      await this.setTableOrders(restaurantId, tableId, tableOrders);
    }
  }

  // Cache Invalidation
  async invalidateOrderCache(restaurantId: string, orderId?: string): Promise<void> {
    if (orderId) {
      // Invalidate specific order
      await this.deleteOrderDetails(orderId);
      
      // Invalidate related caches
      const patterns = [
        `orders:active:${restaurantId}`,
        `kitchen:queue:${restaurantId}`,
        `table:orders:${restaurantId}:*`,
        `staff:orders:${restaurantId}:*`,
        `orders:search:${restaurantId}:*`,
        `orders:stats:${restaurantId}:*`
      ];

      for (const pattern of patterns) {
        await this.cache.invalidatePattern(pattern);
      }
    } else {
      // Invalidate all order caches for restaurant
      const patterns = [
        `orders:*:${restaurantId}*`,
        `kitchen:queue:${restaurantId}`,
        `table:orders:${restaurantId}:*`,
        `staff:orders:${restaurantId}:*`
      ];

      for (const pattern of patterns) {
        await this.cache.invalidatePattern(pattern);
      }
    }
  }

  async invalidateTableOrderCache(restaurantId: string, tableId: string): Promise<void> {
    const key = `table:orders:${restaurantId}:${tableId}`;
    await this.cache.del(key);
  }

  async invalidateStaffOrderCache(restaurantId: string, staffId: string): Promise<void> {
    const key = `staff:orders:${restaurantId}:${staffId}`;
    await this.cache.del(key);
  }

  // Real-time Order Updates
  async publishOrderUpdate(restaurantId: string, orderId: string, updateType: 'created' | 'updated' | 'status_changed' | 'deleted'): Promise<void> {
    // This would integrate with a pub/sub system for real-time updates
    // For now, we'll just invalidate relevant caches
    await this.invalidateOrderCache(restaurantId, orderId);
  }
}