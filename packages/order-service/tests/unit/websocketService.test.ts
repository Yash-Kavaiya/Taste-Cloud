import { createServer } from 'http';
import { WebSocketService, OrderStatusUpdate, OrderNotification } from '../../src/services/websocketService';
import { OrderStatus } from '@restaurant/shared';

describe('WebSocketService', () => {
  let server: any;
  let websocketService: WebSocketService;

  beforeEach(() => {
    server = createServer();
    websocketService = new WebSocketService(server);
  });

  afterEach(() => {
    websocketService.close();
    server.close();
  });

  describe('initialization', () => {
    it('should initialize WebSocket service', () => {
      expect(websocketService).toBeDefined();
      expect(websocketService.getConnectedClientsCount()).toBe(0);
    });
  });

  describe('client management', () => {
    it('should track connected clients count', () => {
      expect(websocketService.getConnectedClientsCount()).toBe(0);
    });

    it('should get clients by restaurant', () => {
      const clients = websocketService.getClientsByRestaurant('restaurant-1');
      expect(clients).toEqual([]);
    });
  });

  describe('order status updates', () => {
    it('should broadcast order status update', () => {
      const update: OrderStatusUpdate = {
        orderId: 'order-1',
        restaurantId: 'restaurant-1',
        tableId: 'table-1',
        status: OrderStatus.PREPARING,
        timestamp: new Date()
      };

      // This would normally emit to connected clients
      // In a real test, we'd mock the socket.io server
      expect(() => {
        websocketService.broadcastOrderStatusUpdate(update);
      }).not.toThrow();
    });

    it('should send order notification', () => {
      const notification: OrderNotification = {
        type: 'order_created',
        orderId: 'order-1',
        restaurantId: 'restaurant-1',
        tableId: 'table-1',
        orderNumber: 'ORD-001',
        status: OrderStatus.PENDING,
        message: 'New order created',
        timestamp: new Date()
      };

      expect(() => {
        websocketService.sendOrderNotification(notification);
      }).not.toThrow();
    });

    it('should update kitchen display', () => {
      const update = {
        orderId: 'order-1',
        restaurantId: 'restaurant-1',
        orderNumber: 'ORD-001',
        status: OrderStatus.PREPARING,
        items: [
          {
            id: 'item-1',
            name: 'Test Item',
            quantity: 2,
            specialInstructions: 'No onions'
          }
        ],
        timestamp: new Date()
      };

      expect(() => {
        websocketService.updateKitchenDisplay(update);
      }).not.toThrow();
    });

    it('should broadcast estimated time update', () => {
      const data = {
        orderId: 'order-1',
        restaurantId: 'restaurant-1',
        tableId: 'table-1',
        estimatedCompletionTime: new Date()
      };

      expect(() => {
        websocketService.broadcastEstimatedTimeUpdate(data);
      }).not.toThrow();
    });
  });

  describe('system announcements', () => {
    it('should broadcast system announcement to all', () => {
      expect(() => {
        websocketService.broadcastSystemAnnouncement('System maintenance in 10 minutes');
      }).not.toThrow();
    });

    it('should broadcast system announcement to specific restaurant', () => {
      expect(() => {
        websocketService.broadcastSystemAnnouncement('Kitchen equipment update', 'restaurant-1');
      }).not.toThrow();
    });
  });

  describe('service lifecycle', () => {
    it('should close WebSocket service', () => {
      expect(() => {
        websocketService.close();
      }).not.toThrow();
    });
  });
});