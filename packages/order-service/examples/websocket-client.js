const io = require('socket.io-client');

// Example WebSocket client for testing real-time order updates
class OrderWebSocketClient {
  constructor(serverUrl = 'http://localhost:3003') {
    this.socket = io(serverUrl);
    this.setupEventHandlers();
  }

  setupEventHandlers() {
    this.socket.on('connect', () => {
      console.log('Connected to order service WebSocket');
      
      // Authenticate as kitchen staff
      this.authenticate('restaurant-1', 'kitchen', 'user-123');
    });

    this.socket.on('authenticated', (data) => {
      console.log('Authenticated:', data);
      
      // Subscribe to specific table updates
      this.subscribeToTable('table-1');
      
      // Subscribe to specific order updates
      this.subscribeToOrder('order-123');
    });

    this.socket.on('order_status_update', (update) => {
      console.log('Order Status Update:', {
        orderId: update.orderId,
        status: update.status,
        estimatedTime: update.estimatedCompletionTime,
        timestamp: update.timestamp
      });
    });

    this.socket.on('order_notification', (notification) => {
      console.log('Order Notification:', {
        type: notification.type,
        orderId: notification.orderId,
        message: notification.message,
        timestamp: notification.timestamp
      });
    });

    this.socket.on('kitchen_display_update', (update) => {
      console.log('Kitchen Display Update:', {
        orderNumber: update.orderNumber,
        status: update.status,
        items: update.items,
        specialInstructions: update.specialInstructions
      });
    });

    this.socket.on('estimated_time_update', (update) => {
      console.log('Estimated Time Update:', {
        orderId: update.orderId,
        estimatedTime: update.estimatedCompletionTime
      });
    });

    this.socket.on('system_announcement', (announcement) => {
      console.log('System Announcement:', announcement.message);
    });

    this.socket.on('disconnect', () => {
      console.log('Disconnected from order service WebSocket');
    });

    this.socket.on('error', (error) => {
      console.error('WebSocket error:', error);
    });
  }

  authenticate(restaurantId, role, userId) {
    this.socket.emit('authenticate', {
      restaurantId,
      role,
      userId
    });
  }

  subscribeToTable(tableId) {
    this.socket.emit('subscribe_table', { tableId });
    console.log(`Subscribed to table: ${tableId}`);
  }

  subscribeToOrder(orderId) {
    this.socket.emit('subscribe_order', { orderId });
    console.log(`Subscribed to order: ${orderId}`);
  }

  disconnect() {
    this.socket.disconnect();
  }
}

// Example usage
if (require.main === module) {
  console.log('Starting WebSocket client example...');
  
  const client = new OrderWebSocketClient();
  
  // Keep the client running
  process.on('SIGINT', () => {
    console.log('\nShutting down WebSocket client...');
    client.disconnect();
    process.exit(0);
  });
  
  // Simulate some activity after connection
  setTimeout(() => {
    console.log('Client has been running for 5 seconds...');
  }, 5000);
}

module.exports = OrderWebSocketClient;