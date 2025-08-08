import { OrderStatus, DatabaseConnection } from '@restaurant/shared';
import { OrderValidationError, OrderNotFoundError, OrderStatusError } from '../middleware/errorHandler';
import { validateOrderData } from '../utils/validation';
import { WebSocketService, OrderStatusUpdate, OrderNotification, KitchenDisplayUpdate } from './websocketService';

// Enums for priority and workflow
export enum OrderPriority {
  LOW = 'low',
  NORMAL = 'normal',
  HIGH = 'high',
  URGENT = 'urgent'
}

export enum PreparationStation {
  COLD_PREP = 'cold_prep',
  HOT_PREP = 'hot_prep',
  GRILL = 'grill',
  FRYER = 'fryer',
  DESSERT = 'dessert',
  BEVERAGE = 'beverage'
}

// Local interfaces for order service
interface CreateOrderData {
  restaurantId: string;
  tableId?: string | undefined;
  customerId?: string | undefined;
  staffId: string;
  orderNumber: string;
  status?: OrderStatus;
  priority?: OrderPriority;
  specialInstructions?: string | undefined;
  estimatedCompletionTime?: Date;
}

interface UpdateOrderData {
  tableId?: string | undefined;
  customerId?: string | undefined;
  status?: OrderStatus | undefined;
  priority?: OrderPriority | undefined;
  totalAmount?: number;
  specialInstructions?: string | undefined;
  estimatedCompletionTime?: Date | undefined;
  completedAt?: Date;
}

interface CreateOrderItemData {
  orderId: string;
  menuItemId: string;
  quantity: number;
  unitPrice: number;
  specialInstructions?: string | undefined;
}

interface Order {
  id: string;
  restaurantId: string;
  tableId?: string;
  customerId?: string;
  staffId: string;
  orderNumber: string;
  status: OrderStatus;
  priority: OrderPriority;
  totalAmount?: number;
  specialInstructions?: string;
  estimatedCompletionTime?: Date;
  completedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

interface OrderItem {
  id: string;
  orderId: string;
  menuItemId: string;
  quantity: number;
  unitPrice: number;
  specialInstructions?: string;
  preparationStation?: PreparationStation;
  preparationTime?: number;
  createdAt: Date;
}

interface MenuItem {
  id: string;
  restaurantId: string;
  name: string;
  price: number;
  isAvailable: boolean;
  preparationTime?: number;
  categoryId?: string;
  description?: string;
  imageUrl?: string | undefined;
  nutritionalInfo?: any;
  allergenInfo?: string[] | undefined;
  createdAt: Date;
  updatedAt: Date;
}

// Simple repository interfaces
interface OrderRepository {
  create(data: any): Promise<Order>;
  findById(id: string): Promise<Order | null>;
  update(id: string, data: any): Promise<Order | null>;
  findByRestaurant(restaurantId: string, filters?: any): Promise<Order[]>;
  getOrderWithItems(orderId: string): Promise<{ order: Order | null; items: OrderItem[] }>;
  generateOrderNumber(restaurantId: string): Promise<string>;
  findAll(conditions: any, pagination?: any): Promise<any>;
}

interface OrderItemRepository {
  create(data: any): Promise<OrderItem>;
  bulkCreateItems(items: any[]): Promise<OrderItem[]>;
  findByOrder(orderId: string): Promise<OrderItem[]>;
  updateQuantity(id: string, quantity: number): Promise<OrderItem | null>;
  delete(id: string): Promise<boolean>;
  findById(id: string): Promise<OrderItem | null>;
}

interface MenuItemRepository {
  findById(id: string): Promise<MenuItem | null>;
}

export interface CreateOrderRequest {
  restaurantId: string;
  tableId?: string;
  customerId?: string;
  staffId: string;
  items: Array<{
    menuItemId: string;
    quantity: number;
    specialInstructions?: string;
  }>;
  specialInstructions?: string;
}

export interface UpdateOrderRequest {
  tableId?: string;
  customerId?: string;
  status?: OrderStatus;
  priority?: OrderPriority;
  specialInstructions?: string;
  estimatedCompletionTime?: Date;
}

export interface WorkflowQueue {
  station: PreparationStation;
  orders: Array<{
    orderId: string;
    orderNumber: string;
    priority: OrderPriority;
    items: OrderItem[];
    estimatedTime: number;
    waitTime: number;
  }>;
  totalEstimatedTime: number;
  averageWaitTime: number;
}

export interface PriorityUpdateRequest {
  orderId: string;
  priority: OrderPriority;
  reason?: string;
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

export class OrderService {
  private orderRepository: OrderRepository;
  private orderItemRepository: OrderItemRepository;
  private menuItemRepository: MenuItemRepository;
  private websocketService?: WebSocketService | undefined;

  constructor(_db: DatabaseConnection, websocketService?: WebSocketService) {
    // For now, create simple mock implementations
    this.orderRepository = new MockOrderRepository();
    this.orderItemRepository = new MockOrderItemRepository();
    this.menuItemRepository = new MockMenuItemRepository();
    this.websocketService = websocketService;
  }

  async createOrder(data: CreateOrderRequest): Promise<{ order: Order; items: OrderItem[] }> {
    // Validate input data
    const validationErrors = validateOrderData(data);
    if (validationErrors.length > 0) {
      throw new OrderValidationError('Invalid order data', validationErrors);
    }

    // Validate menu items and check availability
    const menuItems = await this.validateMenuItems(data.items);
    
    // Calculate estimated completion time
    const estimatedCompletionTime = this.calculateEstimatedCompletionTime(menuItems, data.items);
    
    // Generate order number
    const orderNumber = await this.orderRepository.generateOrderNumber(data.restaurantId);

    // Create order
    const orderData: CreateOrderData = {
      restaurantId: data.restaurantId,
      tableId: data.tableId,
      customerId: data.customerId,
      staffId: data.staffId,
      orderNumber,
      status: OrderStatus.PENDING,
      specialInstructions: data.specialInstructions,
      estimatedCompletionTime
    };

    const order = await this.orderRepository.create(orderData);

    // Create order items
    const orderItemsData: CreateOrderItemData[] = data.items.map(item => {
      const menuItem = menuItems.find(mi => mi.id === item.menuItemId)!;
      return {
        orderId: order.id,
        menuItemId: item.menuItemId,
        quantity: item.quantity,
        unitPrice: menuItem.price,
        specialInstructions: item.specialInstructions
      };
    });

    const orderItems = await this.orderItemRepository.bulkCreateItems(orderItemsData);

    // Calculate and update total amount
    const totalAmount = orderItems.reduce((sum: number, item: OrderItem) => sum + (item.unitPrice * item.quantity), 0);
    await this.orderRepository.update(order.id, { totalAmount });

    const updatedOrder = await this.orderRepository.findById(order.id) as Order;

    // Send real-time notifications
    if (this.websocketService) {
      // Broadcast order creation
      const statusUpdate: OrderStatusUpdate = {
        orderId: updatedOrder.id,
        restaurantId: updatedOrder.restaurantId,
        tableId: updatedOrder.tableId,
        status: updatedOrder.status,
        estimatedCompletionTime: updatedOrder.estimatedCompletionTime,
        timestamp: new Date()
      };
      this.websocketService.broadcastOrderStatusUpdate(statusUpdate);

      // Send notification to staff
      const notification: OrderNotification = {
        type: 'order_created',
        orderId: updatedOrder.id,
        restaurantId: updatedOrder.restaurantId,
        tableId: updatedOrder.tableId,
        orderNumber: updatedOrder.orderNumber,
        status: updatedOrder.status,
        message: `New order ${updatedOrder.orderNumber} created${updatedOrder.tableId ? ` for table ${updatedOrder.tableId}` : ''}`,
        timestamp: new Date()
      };
      this.websocketService.sendOrderNotification(notification);

      // Update kitchen display
      const kitchenUpdate: KitchenDisplayUpdate = {
        orderId: updatedOrder.id,
        restaurantId: updatedOrder.restaurantId,
        orderNumber: updatedOrder.orderNumber,
        status: updatedOrder.status,
        items: orderItems.map(item => ({
          id: item.id,
          name: `Menu Item ${item.menuItemId}`, // In real implementation, this would be the actual menu item name
          quantity: item.quantity,
          specialInstructions: item.specialInstructions
        })),
        estimatedCompletionTime: updatedOrder.estimatedCompletionTime,
        specialInstructions: updatedOrder.specialInstructions,
        timestamp: new Date()
      };
      this.websocketService.updateKitchenDisplay(kitchenUpdate);
    }

    return {
      order: updatedOrder,
      items: orderItems
    };
  }

  async getOrder(orderId: string): Promise<{ order: Order; items: OrderItem[] }> {
    const result = await this.orderRepository.getOrderWithItems(orderId);
    
    if (!result.order) {
      throw new OrderNotFoundError(`Order with ID ${orderId} not found`);
    }

    return {
      order: result.order,
      items: result.items
    };
  }

  async updateOrder(orderId: string, data: UpdateOrderRequest): Promise<Order> {
    // Verify order exists
    const existingOrder = await this.orderRepository.findById(orderId);
    if (!existingOrder) {
      throw new OrderNotFoundError(`Order with ID ${orderId} not found`);
    }

    // Validate status transition if status is being updated
    if (data.status && !this.isValidStatusTransition(existingOrder.status, data.status)) {
      throw new OrderStatusError(`Invalid status transition from ${existingOrder.status} to ${data.status}`);
    }

    const updateData: UpdateOrderData = {
      tableId: data.tableId,
      customerId: data.customerId,
      status: data.status,
      specialInstructions: data.specialInstructions,
      estimatedCompletionTime: data.estimatedCompletionTime
    };

    // Set completion time if order is being marked as served
    if (data.status === OrderStatus.SERVED) {
      updateData.completedAt = new Date();
    }

    const updatedOrder = await this.orderRepository.update(orderId, updateData);
    if (!updatedOrder) {
      throw new OrderNotFoundError(`Order with ID ${orderId} not found`);
    }

    // Send real-time status update
    if (this.websocketService && data.status) {
      const statusUpdate: OrderStatusUpdate = {
        orderId: updatedOrder.id,
        restaurantId: updatedOrder.restaurantId,
        tableId: updatedOrder.tableId,
        status: updatedOrder.status,
        estimatedCompletionTime: updatedOrder.estimatedCompletionTime,
        completedAt: updatedOrder.completedAt,
        timestamp: new Date()
      };
      this.websocketService.broadcastOrderStatusUpdate(statusUpdate);

      // Send notification for status changes
      const notification: OrderNotification = {
        type: 'order_updated',
        orderId: updatedOrder.id,
        restaurantId: updatedOrder.restaurantId,
        tableId: updatedOrder.tableId,
        orderNumber: updatedOrder.orderNumber,
        status: updatedOrder.status,
        message: `Order ${updatedOrder.orderNumber} status updated to ${updatedOrder.status}`,
        timestamp: new Date()
      };
      this.websocketService.sendOrderNotification(notification);

      // Update kitchen display for status changes
      if ([OrderStatus.PREPARING, OrderStatus.READY].includes(updatedOrder.status)) {
        const kitchenUpdate: KitchenDisplayUpdate = {
          orderId: updatedOrder.id,
          restaurantId: updatedOrder.restaurantId,
          orderNumber: updatedOrder.orderNumber,
          status: updatedOrder.status,
          items: [], // Would be populated from order items in real implementation
          estimatedCompletionTime: updatedOrder.estimatedCompletionTime,
          specialInstructions: updatedOrder.specialInstructions,
          timestamp: new Date()
        };
        this.websocketService.updateKitchenDisplay(kitchenUpdate);
      }
    }

    return updatedOrder;
  }

  async updateOrderStatus(orderId: string, status: OrderStatus): Promise<Order> {
    return this.updateOrder(orderId, { status });
  }

  async cancelOrder(orderId: string, reason?: string): Promise<Order> {
    const existingOrder = await this.orderRepository.findById(orderId);
    if (!existingOrder) {
      throw new OrderNotFoundError(`Order with ID ${orderId} not found`);
    }

    // Only allow cancellation of pending or preparing orders
    if (![OrderStatus.PENDING, OrderStatus.PREPARING].includes(existingOrder.status)) {
      throw new OrderStatusError(`Cannot cancel order with status ${existingOrder.status}`);
    }

    const updateData: UpdateOrderData = {
      status: OrderStatus.CANCELLED,
      specialInstructions: reason ? `${existingOrder.specialInstructions || ''}\nCancellation reason: ${reason}`.trim() : existingOrder.specialInstructions
    };

    const updatedOrder = await this.orderRepository.update(orderId, updateData);
    if (!updatedOrder) {
      throw new OrderNotFoundError(`Order with ID ${orderId} not found`);
    }

    // Send real-time cancellation notification
    if (this.websocketService) {
      const statusUpdate: OrderStatusUpdate = {
        orderId: updatedOrder.id,
        restaurantId: updatedOrder.restaurantId,
        tableId: updatedOrder.tableId,
        status: updatedOrder.status,
        timestamp: new Date()
      };
      this.websocketService.broadcastOrderStatusUpdate(statusUpdate);

      const notification: OrderNotification = {
        type: 'order_cancelled',
        orderId: updatedOrder.id,
        restaurantId: updatedOrder.restaurantId,
        tableId: updatedOrder.tableId,
        orderNumber: updatedOrder.orderNumber,
        status: updatedOrder.status,
        message: `Order ${updatedOrder.orderNumber} has been cancelled${reason ? `: ${reason}` : ''}`,
        timestamp: new Date()
      };
      this.websocketService.sendOrderNotification(notification);
    }

    return updatedOrder;
  }

  async getOrders(filters: OrderFilters = {}): Promise<Order[]> {
    return await this.orderRepository.findByRestaurant(filters.restaurantId!, {
      status: filters.status,
      tableId: filters.tableId,
      customerId: filters.customerId,
      staffId: filters.staffId,
      dateFrom: filters.dateFrom,
      dateTo: filters.dateTo
    });
  }

  async getActiveOrders(restaurantId: string): Promise<Order[]> {
    return await this.orderRepository.findByRestaurant(restaurantId, {
      status: OrderStatus.PENDING
    });
  }

  async getOrdersByTable(tableId: string): Promise<Order[]> {
    return await this.orderRepository.findAll({ table_id: tableId });
  }

  async getOrderHistory(customerId: string, limit: number = 10): Promise<Order[]> {
    return await this.orderRepository.findAll(
      { customer_id: customerId },
      { limit, page: 1 }
    ).then((result: any) => result.data);
  }

  async addItemToOrder(orderId: string, item: {
    menuItemId: string;
    quantity: number;
    specialInstructions?: string;
  }): Promise<OrderItem> {
    // Verify order exists and is modifiable
    const order = await this.orderRepository.findById(orderId);
    if (!order) {
      throw new OrderNotFoundError(`Order with ID ${orderId} not found`);
    }

    if (![OrderStatus.PENDING, OrderStatus.PREPARING].includes(order.status)) {
      throw new OrderStatusError(`Cannot modify order with status ${order.status}`);
    }

    // Validate menu item
    const menuItems = await this.validateMenuItems([item]);
    const menuItem = menuItems[0];

    // Create order item
    const orderItemData: CreateOrderItemData = {
      orderId,
      menuItemId: item.menuItemId,
      quantity: item.quantity,
      unitPrice: menuItem.price,
      specialInstructions: item.specialInstructions
    };

    const orderItem = await this.orderItemRepository.create(orderItemData);

    // Update order total
    await this.updateOrderTotal(orderId);

    return orderItem;
  }

  async removeItemFromOrder(orderId: string, orderItemId: string): Promise<void> {
    // Verify order exists and is modifiable
    const order = await this.orderRepository.findById(orderId);
    if (!order) {
      throw new OrderNotFoundError(`Order with ID ${orderId} not found`);
    }

    if (![OrderStatus.PENDING, OrderStatus.PREPARING].includes(order.status)) {
      throw new OrderStatusError(`Cannot modify order with status ${order.status}`);
    }

    // Verify order item exists and belongs to the order
    const orderItem = await this.orderItemRepository.findById(orderItemId);
    if (!orderItem || orderItem.orderId !== orderId) {
      throw new OrderNotFoundError(`Order item with ID ${orderItemId} not found in order ${orderId}`);
    }

    // Delete order item
    await this.orderItemRepository.delete(orderItemId);

    // Update order total
    await this.updateOrderTotal(orderId);
  }

  async updateOrderItemQuantity(orderId: string, orderItemId: string, quantity: number): Promise<OrderItem> {
    if (quantity <= 0) {
      throw new OrderValidationError('Quantity must be greater than 0');
    }

    // Verify order exists and is modifiable
    const order = await this.orderRepository.findById(orderId);
    if (!order) {
      throw new OrderNotFoundError(`Order with ID ${orderId} not found`);
    }

    if (![OrderStatus.PENDING, OrderStatus.PREPARING].includes(order.status)) {
      throw new OrderStatusError(`Cannot modify order with status ${order.status}`);
    }

    // Update order item quantity
    const updatedItem = await this.orderItemRepository.updateQuantity(orderItemId, quantity);
    if (!updatedItem) {
      throw new OrderNotFoundError(`Order item with ID ${orderItemId} not found`);
    }

    // Update order total
    await this.updateOrderTotal(orderId);

    return updatedItem;
  }

  private async validateMenuItems(items: Array<{ menuItemId: string; quantity: number }>): Promise<MenuItem[]> {
    const menuItems: MenuItem[] = [];
    
    for (const item of items) {
      const menuItem = await this.menuItemRepository.findById(item.menuItemId);
      if (!menuItem) {
        throw new OrderValidationError(`Menu item with ID ${item.menuItemId} not found`);
      }
      
      if (!menuItem.isAvailable) {
        throw new OrderValidationError(`Menu item ${menuItem.name} is not available`);
      }
      
      if (item.quantity <= 0) {
        throw new OrderValidationError(`Quantity must be greater than 0 for item ${menuItem.name}`);
      }
      
      menuItems.push(menuItem);
    }
    
    return menuItems;
  }

  private calculateEstimatedCompletionTime(menuItems: MenuItem[], orderItems: Array<{ menuItemId: string; quantity: number }>): Date {
    let maxPreparationTime = 0;
    
    for (const orderItem of orderItems) {
      const menuItem = menuItems.find(mi => mi.id === orderItem.menuItemId);
      if (menuItem && menuItem.preparationTime) {
        maxPreparationTime = Math.max(maxPreparationTime, menuItem.preparationTime);
      }
    }
    
    // Default to 30 minutes if no preparation time is set
    const estimatedMinutes = maxPreparationTime || 30;
    const estimatedTime = new Date();
    estimatedTime.setMinutes(estimatedTime.getMinutes() + estimatedMinutes);
    
    return estimatedTime;
  }

  private isValidStatusTransition(currentStatus: OrderStatus, newStatus: OrderStatus): boolean {
    const validTransitions: Record<OrderStatus, OrderStatus[]> = {
      [OrderStatus.PENDING]: [OrderStatus.PREPARING, OrderStatus.CANCELLED],
      [OrderStatus.PREPARING]: [OrderStatus.READY, OrderStatus.CANCELLED],
      [OrderStatus.READY]: [OrderStatus.SERVED],
      [OrderStatus.SERVED]: [], // Final state
      [OrderStatus.CANCELLED]: [] // Final state
    };

    return validTransitions[currentStatus].includes(newStatus);
  }

  // Priority Management Methods
  async updateOrderPriority(orderId: string, priority: OrderPriority, reason?: string): Promise<Order> {
    const existingOrder = await this.orderRepository.findById(orderId);
    if (!existingOrder) {
      throw new OrderNotFoundError(`Order with ID ${orderId} not found`);
    }

    // Only allow priority changes for pending or preparing orders
    if (![OrderStatus.PENDING, OrderStatus.PREPARING].includes(existingOrder.status)) {
      throw new OrderStatusError(`Cannot change priority for order with status ${existingOrder.status}`);
    }

    const updatedOrder = await this.orderRepository.update(orderId, { priority });
    if (!updatedOrder) {
      throw new OrderNotFoundError(`Order with ID ${orderId} not found`);
    }

    // Send real-time priority update
    if (this.websocketService) {
      const statusUpdate: OrderStatusUpdate = {
        orderId: updatedOrder.id,
        restaurantId: updatedOrder.restaurantId,
        tableId: updatedOrder.tableId,
        status: updatedOrder.status,
        timestamp: new Date()
      };
      this.websocketService.broadcastOrderStatusUpdate(statusUpdate);

      const notification: OrderNotification = {
        type: 'order_updated',
        orderId: updatedOrder.id,
        restaurantId: updatedOrder.restaurantId,
        tableId: updatedOrder.tableId,
        orderNumber: updatedOrder.orderNumber,
        status: updatedOrder.status,
        message: `Order ${updatedOrder.orderNumber} priority changed to ${priority}${reason ? `: ${reason}` : ''}`,
        timestamp: new Date()
      };
      this.websocketService.sendOrderNotification(notification);
    }

    return updatedOrder;
  }

  async getOrdersByPriority(restaurantId: string, priority: OrderPriority): Promise<Order[]> {
    return await this.orderRepository.findByRestaurant(restaurantId, { priority });
  }

  async getHighPriorityOrders(restaurantId: string): Promise<Order[]> {
    const highPriorityOrders = await this.getOrdersByPriority(restaurantId, OrderPriority.HIGH);
    const urgentOrders = await this.getOrdersByPriority(restaurantId, OrderPriority.URGENT);
    
    return [...urgentOrders, ...highPriorityOrders].sort((a, b) => {
      // Sort by priority first, then by creation time
      const priorityOrder = { [OrderPriority.URGENT]: 4, [OrderPriority.HIGH]: 3, [OrderPriority.NORMAL]: 2, [OrderPriority.LOW]: 1 };
      const priorityDiff = priorityOrder[b.priority] - priorityOrder[a.priority];
      if (priorityDiff !== 0) return priorityDiff;
      return a.createdAt.getTime() - b.createdAt.getTime();
    });
  }

  // Workflow Management Methods
  async getWorkflowQueues(restaurantId: string): Promise<WorkflowQueue[]> {
    const activeOrders = await this.orderRepository.findByRestaurant(restaurantId, {
      status: [OrderStatus.PENDING, OrderStatus.PREPARING]
    });

    const stationQueues: Map<PreparationStation, WorkflowQueue> = new Map();

    // Initialize queues for all stations
    Object.values(PreparationStation).forEach(station => {
      stationQueues.set(station, {
        station,
        orders: [],
        totalEstimatedTime: 0,
        averageWaitTime: 0
      });
    });

    // Group orders by preparation station
    for (const order of activeOrders) {
      const orderItems = await this.orderItemRepository.findByOrder(order.id);
      
      // Group items by station
      const stationItems: Map<PreparationStation, OrderItem[]> = new Map();
      
      for (const item of orderItems) {
        const station = item.preparationStation || PreparationStation.HOT_PREP; // Default station
        if (!stationItems.has(station)) {
          stationItems.set(station, []);
        }
        stationItems.get(station)!.push(item);
      }

      // Add order to each relevant station queue
      stationItems.forEach((items, station) => {
        const queue = stationQueues.get(station)!;
        const estimatedTime = items.reduce((sum, item) => sum + (item.preparationTime || 15), 0);
        const waitTime = this.calculateWaitTime(order.createdAt);

        queue.orders.push({
          orderId: order.id,
          orderNumber: order.orderNumber,
          priority: order.priority,
          items,
          estimatedTime,
          waitTime
        });

        queue.totalEstimatedTime += estimatedTime;
      });
    }

    // Sort orders in each queue by priority and creation time
    stationQueues.forEach(queue => {
      queue.orders.sort((a, b) => {
        const priorityOrder = { [OrderPriority.URGENT]: 4, [OrderPriority.HIGH]: 3, [OrderPriority.NORMAL]: 2, [OrderPriority.LOW]: 1 };
        const priorityDiff = priorityOrder[b.priority] - priorityOrder[a.priority];
        if (priorityDiff !== 0) return priorityDiff;
        return a.waitTime - b.waitTime; // Earlier orders first within same priority
      });

      // Calculate average wait time
      if (queue.orders.length > 0) {
        queue.averageWaitTime = queue.orders.reduce((sum, order) => sum + order.waitTime, 0) / queue.orders.length;
      }
    });

    return Array.from(stationQueues.values()).filter(queue => queue.orders.length > 0);
  }

  async optimizeWorkflow(restaurantId: string): Promise<{
    recommendations: Array<{
      type: 'priority_change' | 'station_rebalance' | 'time_adjustment';
      orderId: string;
      currentValue: any;
      recommendedValue: any;
      reason: string;
      impact: string;
    }>;
    estimatedImprovementMinutes: number;
  }> {
    const queues = await this.getWorkflowQueues(restaurantId);
    const recommendations: any[] = [];
    let estimatedImprovement = 0;

    // Analyze queue imbalances
    const averageQueueTime = queues.reduce((sum, queue) => sum + queue.totalEstimatedTime, 0) / queues.length;
    
    for (const queue of queues) {
      if (queue.totalEstimatedTime > averageQueueTime * 1.5) {
        // Queue is significantly overloaded
        const overloadedOrders = queue.orders.filter(order => order.priority === OrderPriority.NORMAL);
        
        if (overloadedOrders.length > 0) {
          const orderToRebalance = overloadedOrders[overloadedOrders.length - 1]; // Last normal priority order
          
          recommendations.push({
            type: 'station_rebalance',
            orderId: orderToRebalance.orderId,
            currentValue: queue.station,
            recommendedValue: this.findLeastBusyStation(queues, queue.station),
            reason: `${queue.station} station is overloaded with ${queue.totalEstimatedTime} minutes of work`,
            impact: `Could reduce wait time by ${Math.round(queue.totalEstimatedTime * 0.2)} minutes`
          });
          
          estimatedImprovement += queue.totalEstimatedTime * 0.2;
        }
      }

      // Check for orders that have been waiting too long
      const longWaitingOrders = queue.orders.filter(order => 
        order.waitTime > 30 && order.priority === OrderPriority.NORMAL
      );

      for (const order of longWaitingOrders) {
        recommendations.push({
          type: 'priority_change',
          orderId: order.orderId,
          currentValue: OrderPriority.NORMAL,
          recommendedValue: OrderPriority.HIGH,
          reason: `Order has been waiting for ${Math.round(order.waitTime)} minutes`,
          impact: 'Will move order ahead in queue, reducing customer wait time'
        });
      }
    }

    return {
      recommendations,
      estimatedImprovementMinutes: Math.round(estimatedImprovement)
    };
  }

  async getKitchenWorkload(restaurantId: string): Promise<{
    totalActiveOrders: number;
    ordersByStation: Record<PreparationStation, number>;
    averageWaitTime: number;
    priorityBreakdown: Record<OrderPriority, number>;
    estimatedCompletionTime: Date;
  }> {
    const activeOrders = await this.orderRepository.findByRestaurant(restaurantId, {
      status: [OrderStatus.PENDING, OrderStatus.PREPARING]
    });

    const ordersByStation: Record<PreparationStation, number> = {} as any;
    const priorityBreakdown: Record<OrderPriority, number> = {} as any;
    let totalWaitTime = 0;
    let totalEstimatedTime = 0;

    // Initialize counters
    Object.values(PreparationStation).forEach(station => {
      ordersByStation[station] = 0;
    });
    Object.values(OrderPriority).forEach(priority => {
      priorityBreakdown[priority] = 0;
    });

    for (const order of activeOrders) {
      priorityBreakdown[order.priority]++;
      totalWaitTime += this.calculateWaitTime(order.createdAt);
      
      const orderItems = await this.orderItemRepository.findByOrder(order.id);
      for (const item of orderItems) {
        const station = item.preparationStation || PreparationStation.HOT_PREP;
        ordersByStation[station]++;
        totalEstimatedTime += item.preparationTime || 15;
      }
    }

    const averageWaitTime = activeOrders.length > 0 ? totalWaitTime / activeOrders.length : 0;
    const estimatedCompletionTime = new Date();
    estimatedCompletionTime.setMinutes(estimatedCompletionTime.getMinutes() + totalEstimatedTime);

    return {
      totalActiveOrders: activeOrders.length,
      ordersByStation,
      averageWaitTime: Math.round(averageWaitTime),
      priorityBreakdown,
      estimatedCompletionTime
    };
  }

  // Helper methods
  private calculateWaitTime(createdAt: Date): number {
    return (Date.now() - createdAt.getTime()) / (1000 * 60); // Wait time in minutes
  }

  private findLeastBusyStation(queues: WorkflowQueue[], excludeStation: PreparationStation): PreparationStation {
    const availableQueues = queues.filter(queue => queue.station !== excludeStation);
    if (availableQueues.length === 0) return PreparationStation.HOT_PREP;
    
    return availableQueues.reduce((least, current) => 
      current.totalEstimatedTime < least.totalEstimatedTime ? current : least
    ).station;
  }

  private async updateOrderTotal(orderId: string): Promise<void> {
    const orderItems = await this.orderItemRepository.findByOrder(orderId);
    const totalAmount = orderItems.reduce((sum: number, item: OrderItem) => sum + (item.unitPrice * item.quantity), 0);
    await this.orderRepository.update(orderId, { totalAmount });
  }
}

// Mock implementations for testing
class MockOrderRepository implements OrderRepository {
  private orders: Order[] = [];
  private nextId = 1;

  async create(data: any): Promise<Order> {
    const order: Order = {
      id: `order-${this.nextId++}`,
      restaurantId: data.restaurantId,
      tableId: data.tableId,
      customerId: data.customerId,
      staffId: data.staffId,
      orderNumber: data.orderNumber,
      status: data.status || OrderStatus.PENDING,
      priority: data.priority || OrderPriority.NORMAL,
      totalAmount: data.totalAmount,
      specialInstructions: data.specialInstructions,
      estimatedCompletionTime: data.estimatedCompletionTime,
      completedAt: data.completedAt,
      createdAt: new Date(),
      updatedAt: new Date()
    };
    this.orders.push(order);
    return order;
  }

  async findById(id: string): Promise<Order | null> {
    return this.orders.find(order => order.id === id) || null;
  }

  async update(id: string, data: any): Promise<Order | null> {
    const index = this.orders.findIndex(order => order.id === id);
    if (index === -1) return null;
    
    this.orders[index] = { ...this.orders[index], ...data, updatedAt: new Date() };
    return this.orders[index];
  }

  async findByRestaurant(restaurantId: string, filters: any = {}): Promise<Order[]> {
    return this.orders.filter(order => {
      if (order.restaurantId !== restaurantId) return false;
      if (filters.status) {
        if (Array.isArray(filters.status)) {
          if (!filters.status.includes(order.status)) return false;
        } else if (order.status !== filters.status) {
          return false;
        }
      }
      if (filters.priority && order.priority !== filters.priority) return false;
      if (filters.tableId && order.tableId !== filters.tableId) return false;
      return true;
    });
  }

  async getOrderWithItems(orderId: string): Promise<{ order: Order | null; items: OrderItem[] }> {
    const order = await this.findById(orderId);
    // Mock items - in real implementation this would join with order_items table
    const items: OrderItem[] = [];
    return { order, items };
  }

  async generateOrderNumber(restaurantId: string): Promise<string> {
    const today = new Date().toISOString().split('T')[0].replace(/-/g, '');
    const count = this.orders.filter(o => o.restaurantId === restaurantId).length + 1;
    return `ORD-${today}-${count.toString().padStart(4, '0')}`;
  }

  async findAll(conditions: any, pagination?: any): Promise<any> {
    let filtered = this.orders.filter(order => {
      return Object.keys(conditions).every(key => {
        const dbKey = key.replace(/([A-Z])/g, '_$1').toLowerCase();
        return (order as any)[key] === conditions[key] || (order as any)[dbKey] === conditions[key];
      });
    });

    if (pagination) {
      const { limit = 10, page = 1 } = pagination;
      const offset = (page - 1) * limit;
      filtered = filtered.slice(offset, offset + limit);
      return { data: filtered };
    }

    return filtered;
  }
}

class MockOrderItemRepository implements OrderItemRepository {
  private items: OrderItem[] = [];
  private nextId = 1;

  async create(data: any): Promise<OrderItem> {
    const item: OrderItem = {
      id: `item-${this.nextId++}`,
      orderId: data.orderId,
      menuItemId: data.menuItemId,
      quantity: data.quantity,
      unitPrice: data.unitPrice,
      specialInstructions: data.specialInstructions,
      preparationStation: this.getPreparationStation(data.menuItemId),
      preparationTime: this.getPreparationTime(data.menuItemId),
      createdAt: new Date()
    };
    this.items.push(item);
    return item;
  }

  private getPreparationStation(menuItemId: string): PreparationStation {
    // Simple logic to assign stations based on menu item ID
    const hash = menuItemId.split('').reduce((a, b) => a + b.charCodeAt(0), 0);
    const stations = Object.values(PreparationStation);
    return stations[hash % stations.length];
  }

  private getPreparationTime(menuItemId: string): number {
    // Simple logic to assign preparation times (5-30 minutes)
    const hash = menuItemId.split('').reduce((a, b) => a + b.charCodeAt(0), 0);
    return 5 + (hash % 26); // 5-30 minutes
  }

  async bulkCreateItems(items: any[]): Promise<OrderItem[]> {
    const results: OrderItem[] = [];
    for (const item of items) {
      results.push(await this.create(item));
    }
    return results;
  }

  async findByOrder(orderId: string): Promise<OrderItem[]> {
    return this.items.filter(item => item.orderId === orderId);
  }

  async updateQuantity(id: string, quantity: number): Promise<OrderItem | null> {
    const index = this.items.findIndex(item => item.id === id);
    if (index === -1) return null;
    
    this.items[index].quantity = quantity;
    return this.items[index];
  }

  async delete(id: string): Promise<boolean> {
    const index = this.items.findIndex(item => item.id === id);
    if (index === -1) return false;
    
    this.items.splice(index, 1);
    return true;
  }

  async findById(id: string): Promise<OrderItem | null> {
    return this.items.find(item => item.id === id) || null;
  }
}

class MockMenuItemRepository implements MenuItemRepository {
  private menuItems: MenuItem[] = [];

  constructor() {
    // Initialize with multiple menu items for testing
    for (let i = 0; i < 10; i++) {
      this.menuItems.push({
        id: `menu-item-${i}`,
        restaurantId: 'restaurant-1',
        name: `Test Item ${i}`,
        price: 10.99 + i,
        isAvailable: true,
        preparationTime: 15 + (i * 2),
        categoryId: 'category-1',
        description: `Test description ${i}`,
        imageUrl: undefined,
        nutritionalInfo: undefined,
        allergenInfo: undefined,
        createdAt: new Date(),
        updatedAt: new Date()
      });
    }
  }

  async findById(id: string): Promise<MenuItem | null> {
    return this.menuItems.find(item => item.id === id) || null;
  }
}