import { OrderService, OrderPriority } from '../../src/services/orderService';
import { OrderStatus } from '@restaurant/shared';

// Mock the shared module
jest.mock('@restaurant/shared');

describe('Workflow Management', () => {
  let orderService: OrderService;
  let mockDb: any;

  beforeEach(() => {
    const { DatabaseConnection } = require('@restaurant/shared');
    mockDb = new DatabaseConnection({} as any);
    orderService = new OrderService(mockDb);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('Priority Management', () => {
    it('should update order priority successfully', async () => {
      // First create an order
      const orderData = {
        restaurantId: 'restaurant-1',
        staffId: 'staff-1',
        items: [
          {
            menuItemId: 'menu-item-1',
            quantity: 2,
            specialInstructions: 'No onions'
          }
        ],
        specialInstructions: 'Test order'
      };

      const { order } = await orderService.createOrder(orderData);
      
      // Update priority
      const updatedOrder = await orderService.updateOrderPriority(order.id, OrderPriority.HIGH, 'Customer complaint');
      
      expect(updatedOrder.priority).toBe(OrderPriority.HIGH);
      expect(updatedOrder.id).toBe(order.id);
    });

    it('should get high priority orders', async () => {
      // Create orders with different priorities
      await orderService.createOrder({
        restaurantId: 'restaurant-1',
        staffId: 'staff-1',
        items: [{ menuItemId: 'menu-item-1', quantity: 1 }]
      });

      const highOrder = await orderService.createOrder({
        restaurantId: 'restaurant-1',
        staffId: 'staff-1',
        items: [{ menuItemId: 'menu-item-2', quantity: 1 }]
      });

      await orderService.updateOrderPriority(highOrder.order.id, OrderPriority.HIGH);

      const urgentOrder = await orderService.createOrder({
        restaurantId: 'restaurant-1',
        staffId: 'staff-1',
        items: [{ menuItemId: 'menu-item-3', quantity: 1 }]
      });

      await orderService.updateOrderPriority(urgentOrder.order.id, OrderPriority.URGENT);

      const highPriorityOrders = await orderService.getHighPriorityOrders('restaurant-1');
      
      expect(highPriorityOrders).toHaveLength(2);
      expect(highPriorityOrders[0].priority).toBe(OrderPriority.URGENT);
      expect(highPriorityOrders[1].priority).toBe(OrderPriority.HIGH);
    });

    it('should not allow priority change for completed orders', async () => {
      const { order } = await orderService.createOrder({
        restaurantId: 'restaurant-1',
        staffId: 'staff-1',
        items: [{ menuItemId: 'menu-item-1', quantity: 1 }]
      });

      // Mark order as served (need to go through proper status transitions)
      await orderService.updateOrderStatus(order.id, OrderStatus.PREPARING);
      await orderService.updateOrderStatus(order.id, OrderStatus.READY);
      await orderService.updateOrderStatus(order.id, OrderStatus.SERVED);

      // Try to change priority
      await expect(
        orderService.updateOrderPriority(order.id, OrderPriority.HIGH)
      ).rejects.toThrow('Cannot change priority for order with status served');
    });
  });

  describe('Workflow Queue Management', () => {
    it('should get workflow queues by preparation station', async () => {
      // Create multiple orders
      await orderService.createOrder({
        restaurantId: 'restaurant-1',
        staffId: 'staff-1',
        items: [
          { menuItemId: 'menu-item-1', quantity: 2 },
          { menuItemId: 'menu-item-2', quantity: 1 }
        ]
      });

      await orderService.createOrder({
        restaurantId: 'restaurant-1',
        staffId: 'staff-1',
        items: [
          { menuItemId: 'menu-item-3', quantity: 1 }
        ]
      });

      const queues = await orderService.getWorkflowQueues('restaurant-1');
      
      expect(queues).toBeDefined();
      expect(Array.isArray(queues)).toBe(true);
      
      // Should have queues with orders
      const nonEmptyQueues = queues.filter(queue => queue.orders.length > 0);
      expect(nonEmptyQueues.length).toBeGreaterThan(0);
      
      // Each queue should have proper structure
      nonEmptyQueues.forEach(queue => {
        expect(queue).toHaveProperty('station');
        expect(queue).toHaveProperty('orders');
        expect(queue).toHaveProperty('totalEstimatedTime');
        expect(queue).toHaveProperty('averageWaitTime');
        expect(queue.orders.length).toBeGreaterThan(0);
      });
    });

    it('should optimize workflow and provide recommendations', async () => {
      // Create several orders to generate optimization recommendations
      for (let i = 0; i < 5; i++) {
        await orderService.createOrder({
          restaurantId: 'restaurant-1',
          staffId: 'staff-1',
          items: [
            { menuItemId: `menu-item-${i}`, quantity: 2 }
          ]
        });
      }

      const optimization = await orderService.optimizeWorkflow('restaurant-1');
      
      expect(optimization).toHaveProperty('recommendations');
      expect(optimization).toHaveProperty('estimatedImprovementMinutes');
      expect(Array.isArray(optimization.recommendations)).toBe(true);
      expect(typeof optimization.estimatedImprovementMinutes).toBe('number');
      
      // Each recommendation should have proper structure
      optimization.recommendations.forEach(rec => {
        expect(rec).toHaveProperty('type');
        expect(rec).toHaveProperty('orderId');
        expect(rec).toHaveProperty('reason');
        expect(rec).toHaveProperty('impact');
        expect(['priority_change', 'station_rebalance', 'time_adjustment']).toContain(rec.type);
      });
    });

    it('should get kitchen workload statistics', async () => {
      // Create orders with different priorities
      await orderService.createOrder({
        restaurantId: 'restaurant-1',
        staffId: 'staff-1',
        items: [{ menuItemId: 'menu-item-1', quantity: 1 }]
      });

      const { order: highPriorityOrder } = await orderService.createOrder({
        restaurantId: 'restaurant-1',
        staffId: 'staff-1',
        items: [{ menuItemId: 'menu-item-2', quantity: 2 }]
      });

      await orderService.updateOrderPriority(highPriorityOrder.id, OrderPriority.HIGH);

      const workload = await orderService.getKitchenWorkload('restaurant-1');
      
      expect(workload).toHaveProperty('totalActiveOrders');
      expect(workload).toHaveProperty('ordersByStation');
      expect(workload).toHaveProperty('averageWaitTime');
      expect(workload).toHaveProperty('priorityBreakdown');
      expect(workload).toHaveProperty('estimatedCompletionTime');
      
      expect(workload.totalActiveOrders).toBe(2);
      expect(typeof workload.averageWaitTime).toBe('number');
      expect(workload.estimatedCompletionTime).toBeInstanceOf(Date);
      
      // Priority breakdown should include our high priority order
      expect(workload.priorityBreakdown[OrderPriority.HIGH]).toBe(1);
      expect(workload.priorityBreakdown[OrderPriority.NORMAL]).toBe(1);
    });
  });

  describe('Order Status Transitions with Priority', () => {
    it('should maintain priority through status changes', async () => {
      const { order } = await orderService.createOrder({
        restaurantId: 'restaurant-1',
        staffId: 'staff-1',
        items: [{ menuItemId: 'menu-item-1', quantity: 1 }]
      });

      // Set high priority
      await orderService.updateOrderPriority(order.id, OrderPriority.HIGH);

      // Change status
      const updatedOrder = await orderService.updateOrderStatus(order.id, OrderStatus.PREPARING);

      expect(updatedOrder.priority).toBe(OrderPriority.HIGH);
      expect(updatedOrder.status).toBe(OrderStatus.PREPARING);
    });

    it('should sort orders by priority in workflow queues', async () => {
      // Create orders and set different priorities
      const { order: order1 } = await orderService.createOrder({
        restaurantId: 'restaurant-1',
        staffId: 'staff-1',
        items: [{ menuItemId: 'menu-item-1', quantity: 1 }]
      });

      await orderService.createOrder({
        restaurantId: 'restaurant-1',
        staffId: 'staff-1',
        items: [{ menuItemId: 'menu-item-1', quantity: 1 }]
      });

      const { order: order3 } = await orderService.createOrder({
        restaurantId: 'restaurant-1',
        staffId: 'staff-1',
        items: [{ menuItemId: 'menu-item-1', quantity: 1 }]
      });

      // Set priorities (order3 = urgent, order1 = high, order2 = normal)
      await orderService.updateOrderPriority(order3.id, OrderPriority.URGENT);
      await orderService.updateOrderPriority(order1.id, OrderPriority.HIGH);
      // order2 remains normal priority

      const queues = await orderService.getWorkflowQueues('restaurant-1');
      const queueWithOrders = queues.find(queue => queue.orders.length >= 3);
      
      if (queueWithOrders) {
        // Orders should be sorted by priority: urgent, high, normal
        expect(queueWithOrders.orders[0].priority).toBe(OrderPriority.URGENT);
        expect(queueWithOrders.orders[1].priority).toBe(OrderPriority.HIGH);
        expect(queueWithOrders.orders[2].priority).toBe(OrderPriority.NORMAL);
      }
    });
  });
});