import { Server as SocketIOServer } from 'socket.io';
import { Server as HttpServer } from 'http';
import { OrderStatus } from '@restaurant/shared';
import winston from 'winston';

const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  defaultMeta: { service: 'websocket-service' },
  transports: [
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize(),
        winston.format.simple()
      )
    })
  ],
});

export interface OrderStatusUpdate {
  orderId: string;
  restaurantId: string;
  tableId?: string | undefined;
  status: OrderStatus;
  estimatedCompletionTime?: Date | undefined;
  completedAt?: Date | undefined;
  timestamp: Date;
}

export interface OrderNotification {
  type: 'order_created' | 'order_updated' | 'order_cancelled' | 'order_completed';
  orderId: string;
  restaurantId: string;
  tableId?: string | undefined;
  orderNumber: string;
  status: OrderStatus;
  message: string;
  timestamp: Date;
}

export interface KitchenDisplayUpdate {
  orderId: string;
  restaurantId: string;
  orderNumber: string;
  status: OrderStatus;
  items: Array<{
    id: string;
    name: string;
    quantity: number;
    specialInstructions?: string | undefined;
  }>;
  estimatedCompletionTime?: Date | undefined;
  specialInstructions?: string | undefined;
  timestamp: Date;
}

export class WebSocketService {
  private io: SocketIOServer;
  private connectedClients: Map<string, { socketId: string; restaurantId: string; role: string }> = new Map();

  constructor(server: HttpServer) {
    this.io = new SocketIOServer(server, {
      cors: {
        origin: process.env.CORS_ORIGIN || "*",
        methods: ["GET", "POST"]
      },
      transports: ['websocket', 'polling']
    });

    this.setupEventHandlers();
  }

  private setupEventHandlers(): void {
    this.io.on('connection', (socket) => {
      logger.info('Client connected', { socketId: socket.id });

      // Handle client authentication and room joining
      socket.on('authenticate', (data: { restaurantId: string; role: string; userId?: string }) => {
        const { restaurantId, role, userId } = data;
        
        // Store client information
        this.connectedClients.set(socket.id, { socketId: socket.id, restaurantId, role });
        
        // Join restaurant-specific room
        socket.join(`restaurant:${restaurantId}`);
        
        // Join role-specific rooms
        if (role === 'kitchen') {
          socket.join(`kitchen:${restaurantId}`);
        } else if (role === 'staff' || role === 'manager') {
          socket.join(`staff:${restaurantId}`);
        }

        logger.info('Client authenticated', { 
          socketId: socket.id, 
          restaurantId, 
          role, 
          userId 
        });

        socket.emit('authenticated', { success: true, restaurantId, role });
      });

      // Handle table-specific subscriptions
      socket.on('subscribe_table', (data: { tableId: string }) => {
        const client = this.connectedClients.get(socket.id);
        if (client) {
          socket.join(`table:${data.tableId}`);
          logger.info('Client subscribed to table', { 
            socketId: socket.id, 
            tableId: data.tableId,
            restaurantId: client.restaurantId 
          });
        }
      });

      // Handle order-specific subscriptions
      socket.on('subscribe_order', (data: { orderId: string }) => {
        const client = this.connectedClients.get(socket.id);
        if (client) {
          socket.join(`order:${data.orderId}`);
          logger.info('Client subscribed to order', { 
            socketId: socket.id, 
            orderId: data.orderId,
            restaurantId: client.restaurantId 
          });
        }
      });

      socket.on('disconnect', () => {
        this.connectedClients.delete(socket.id);
        logger.info('Client disconnected', { socketId: socket.id });
      });

      socket.on('error', (error) => {
        logger.error('Socket error', { socketId: socket.id, error });
      });
    });
  }

  // Broadcast order status updates to relevant clients
  public broadcastOrderStatusUpdate(update: OrderStatusUpdate): void {
    const { orderId, restaurantId, tableId } = update;

    // Broadcast to restaurant room (all staff)
    this.io.to(`restaurant:${restaurantId}`).emit('order_status_update', update);

    // Broadcast to specific table if applicable
    if (tableId) {
      this.io.to(`table:${tableId}`).emit('order_status_update', update);
    }

    // Broadcast to specific order subscribers
    this.io.to(`order:${orderId}`).emit('order_status_update', update);

    logger.info('Order status update broadcasted', { 
      orderId, 
      restaurantId, 
      tableId, 
      status: update.status 
    });
  }

  // Send notifications to specific roles
  public sendOrderNotification(notification: OrderNotification): void {
    const { restaurantId, type } = notification;

    // Send to all staff for general notifications
    this.io.to(`staff:${restaurantId}`).emit('order_notification', notification);

    // Send to kitchen for order-related notifications
    if (['order_created', 'order_updated'].includes(type)) {
      this.io.to(`kitchen:${restaurantId}`).emit('order_notification', notification);
    }

    logger.info('Order notification sent', { 
      type, 
      orderId: notification.orderId, 
      restaurantId 
    });
  }

  // Update kitchen display with order information
  public updateKitchenDisplay(update: KitchenDisplayUpdate): void {
    const { restaurantId } = update;

    this.io.to(`kitchen:${restaurantId}`).emit('kitchen_display_update', update);

    logger.info('Kitchen display updated', { 
      orderId: update.orderId, 
      restaurantId, 
      status: update.status 
    });
  }

  // Send estimated completion time updates
  public broadcastEstimatedTimeUpdate(data: {
    orderId: string;
    restaurantId: string;
    tableId?: string;
    estimatedCompletionTime: Date;
  }): void {
    const { orderId, restaurantId, tableId, estimatedCompletionTime } = data;

    const update = {
      orderId,
      estimatedCompletionTime,
      timestamp: new Date()
    };

    // Broadcast to restaurant and table
    this.io.to(`restaurant:${restaurantId}`).emit('estimated_time_update', update);
    
    if (tableId) {
      this.io.to(`table:${tableId}`).emit('estimated_time_update', update);
    }

    logger.info('Estimated time update broadcasted', { 
      orderId, 
      restaurantId, 
      tableId, 
      estimatedCompletionTime 
    });
  }

  // Get connected clients count for monitoring
  public getConnectedClientsCount(): number {
    return this.connectedClients.size;
  }

  // Get clients by restaurant for monitoring
  public getClientsByRestaurant(restaurantId: string): Array<{ socketId: string; role: string }> {
    return Array.from(this.connectedClients.values())
      .filter(client => client.restaurantId === restaurantId)
      .map(client => ({ socketId: client.socketId, role: client.role }));
  }

  // Broadcast system-wide announcements
  public broadcastSystemAnnouncement(message: string, restaurantId?: string): void {
    const announcement = {
      message,
      timestamp: new Date(),
      type: 'system_announcement'
    };

    if (restaurantId) {
      this.io.to(`restaurant:${restaurantId}`).emit('system_announcement', announcement);
    } else {
      this.io.emit('system_announcement', announcement);
    }

    logger.info('System announcement broadcasted', { message, restaurantId });
  }

  // Close WebSocket server
  public close(): void {
    this.io.close();
    logger.info('WebSocket server closed');
  }
}