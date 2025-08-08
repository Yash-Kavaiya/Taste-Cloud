import { Request, Response, NextFunction } from 'express';
import { OrderService, CreateOrderRequest, UpdateOrderRequest, OrderFilters } from '../services/orderService';
import { ApiResponse, OrderStatus } from '@restaurant/shared';
import { validateOrderId, validateRestaurantId } from '../utils/validation';
import { OrderValidationError } from '../middleware/errorHandler';

export class OrderController {
  private orderService: OrderService;

  constructor(orderService: OrderService) {
    this.orderService = orderService;
  }

  createOrder = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const orderData: CreateOrderRequest = req.body;
      
      const result = await this.orderService.createOrder(orderData);

      const response: ApiResponse = {
        success: true,
        data: result,
        timestamp: new Date().toISOString(),
        requestId: req.headers['x-request-id'] as string || 'unknown'
      };

      res.status(201).json(response);
    } catch (error) {
      next(error);
    }
  };

  getOrder = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { orderId } = req.params;
      
      const validationErrors = validateOrderId(orderId);
      if (validationErrors.length > 0) {
        throw new OrderValidationError('Invalid order ID', validationErrors);
      }

      const result = await this.orderService.getOrder(orderId);

      const response: ApiResponse = {
        success: true,
        data: result,
        timestamp: new Date().toISOString(),
        requestId: req.headers['x-request-id'] as string || 'unknown'
      };

      res.json(response);
    } catch (error) {
      next(error);
    }
  };

  updateOrder = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { orderId } = req.params;
      const updateData: UpdateOrderRequest = req.body;
      
      const validationErrors = validateOrderId(orderId);
      if (validationErrors.length > 0) {
        throw new OrderValidationError('Invalid order ID', validationErrors);
      }

      const order = await this.orderService.updateOrder(orderId, updateData);

      const response: ApiResponse = {
        success: true,
        data: order,
        timestamp: new Date().toISOString(),
        requestId: req.headers['x-request-id'] as string || 'unknown'
      };

      res.json(response);
    } catch (error) {
      next(error);
    }
  };

  updateOrderStatus = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { orderId } = req.params;
      const { status } = req.body;
      
      const validationErrors = validateOrderId(orderId);
      if (validationErrors.length > 0) {
        throw new OrderValidationError('Invalid order ID', validationErrors);
      }

      if (!status || !Object.values(OrderStatus).includes(status)) {
        throw new OrderValidationError('Invalid order status', [
          { field: 'status', message: 'Valid status is required' }
        ]);
      }

      const order = await this.orderService.updateOrderStatus(orderId, status);

      const response: ApiResponse = {
        success: true,
        data: order,
        timestamp: new Date().toISOString(),
        requestId: req.headers['x-request-id'] as string || 'unknown'
      };

      res.json(response);
    } catch (error) {
      next(error);
    }
  };

  cancelOrder = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { orderId } = req.params;
      const { reason } = req.body;
      
      const validationErrors = validateOrderId(orderId);
      if (validationErrors.length > 0) {
        throw new OrderValidationError('Invalid order ID', validationErrors);
      }

      const order = await this.orderService.cancelOrder(orderId, reason);

      const response: ApiResponse = {
        success: true,
        data: order,
        timestamp: new Date().toISOString(),
        requestId: req.headers['x-request-id'] as string || 'unknown'
      };

      res.json(response);
    } catch (error) {
      next(error);
    }
  };

  getOrders = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { restaurantId } = req.params;
      const { status, tableId, customerId, staffId, dateFrom, dateTo } = req.query;
      
      const validationErrors = validateRestaurantId(restaurantId);
      if (validationErrors.length > 0) {
        throw new OrderValidationError('Invalid restaurant ID', validationErrors);
      }

      const filters: OrderFilters = {
        restaurantId,
        status: status as OrderStatus,
        tableId: tableId as string,
        customerId: customerId as string,
        staffId: staffId as string,
        dateFrom: dateFrom ? new Date(dateFrom as string) : undefined,
        dateTo: dateTo ? new Date(dateTo as string) : undefined
      };

      const orders = await this.orderService.getOrders(filters);

      const response: ApiResponse = {
        success: true,
        data: orders,
        timestamp: new Date().toISOString(),
        requestId: req.headers['x-request-id'] as string || 'unknown'
      };

      res.json(response);
    } catch (error) {
      next(error);
    }
  };

  getActiveOrders = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { restaurantId } = req.params;
      
      const validationErrors = validateRestaurantId(restaurantId);
      if (validationErrors.length > 0) {
        throw new OrderValidationError('Invalid restaurant ID', validationErrors);
      }

      const orders = await this.orderService.getActiveOrders(restaurantId);

      const response: ApiResponse = {
        success: true,
        data: orders,
        timestamp: new Date().toISOString(),
        requestId: req.headers['x-request-id'] as string || 'unknown'
      };

      res.json(response);
    } catch (error) {
      next(error);
    }
  };

  getOrdersByTable = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { tableId } = req.params;
      
      if (!tableId) {
        throw new OrderValidationError('Table ID is required');
      }

      const orders = await this.orderService.getOrdersByTable(tableId);

      const response: ApiResponse = {
        success: true,
        data: orders,
        timestamp: new Date().toISOString(),
        requestId: req.headers['x-request-id'] as string || 'unknown'
      };

      res.json(response);
    } catch (error) {
      next(error);
    }
  };

  getOrderHistory = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { customerId } = req.params;
      const { limit } = req.query;
      
      if (!customerId) {
        throw new OrderValidationError('Customer ID is required');
      }

      const parsedLimit = limit ? parseInt(limit as string, 10) : 10;
      if (isNaN(parsedLimit) || parsedLimit < 1 || parsedLimit > 50) {
        throw new OrderValidationError('Limit must be between 1 and 50');
      }

      const orders = await this.orderService.getOrderHistory(customerId, parsedLimit);

      const response: ApiResponse = {
        success: true,
        data: orders,
        timestamp: new Date().toISOString(),
        requestId: req.headers['x-request-id'] as string || 'unknown'
      };

      res.json(response);
    } catch (error) {
      next(error);
    }
  };

  addItemToOrder = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { orderId } = req.params;
      const itemData = req.body;
      
      const validationErrors = validateOrderId(orderId);
      if (validationErrors.length > 0) {
        throw new OrderValidationError('Invalid order ID', validationErrors);
      }

      const orderItem = await this.orderService.addItemToOrder(orderId, itemData);

      const response: ApiResponse = {
        success: true,
        data: orderItem,
        timestamp: new Date().toISOString(),
        requestId: req.headers['x-request-id'] as string || 'unknown'
      };

      res.status(201).json(response);
    } catch (error) {
      next(error);
    }
  };

  removeItemFromOrder = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { orderId, itemId } = req.params;
      
      const orderIdErrors = validateOrderId(orderId);
      const itemIdErrors = validateOrderId(itemId);
      
      if (orderIdErrors.length > 0 || itemIdErrors.length > 0) {
        throw new OrderValidationError('Invalid ID format', [...orderIdErrors, ...itemIdErrors]);
      }

      await this.orderService.removeItemFromOrder(orderId, itemId);

      const response: ApiResponse = {
        success: true,
        data: { message: 'Item removed successfully' },
        timestamp: new Date().toISOString(),
        requestId: req.headers['x-request-id'] as string || 'unknown'
      };

      res.json(response);
    } catch (error) {
      next(error);
    }
  };

  updateOrderItemQuantity = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { orderId, itemId } = req.params;
      const { quantity } = req.body;
      
      const orderIdErrors = validateOrderId(orderId);
      const itemIdErrors = validateOrderId(itemId);
      
      if (orderIdErrors.length > 0 || itemIdErrors.length > 0) {
        throw new OrderValidationError('Invalid ID format', [...orderIdErrors, ...itemIdErrors]);
      }

      if (!quantity || quantity <= 0) {
        throw new OrderValidationError('Invalid quantity', [
          { field: 'quantity', message: 'Quantity must be greater than 0' }
        ]);
      }

      const orderItem = await this.orderService.updateOrderItemQuantity(orderId, itemId, quantity);

      const response: ApiResponse = {
        success: true,
        data: orderItem,
        timestamp: new Date().toISOString(),
        requestId: req.headers['x-request-id'] as string || 'unknown'
      };

      res.json(response);
    } catch (error) {
      next(error);
    }
  };

  // Priority Management Endpoints
  updateOrderPriority = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { orderId } = req.params;
      const { priority, reason } = req.body;
      
      const validationErrors = validateOrderId(orderId);
      if (validationErrors.length > 0) {
        throw new OrderValidationError('Invalid order ID', validationErrors);
      }

      if (!priority || !['low', 'normal', 'high', 'urgent'].includes(priority)) {
        throw new OrderValidationError('Invalid priority', [
          { field: 'priority', message: 'Priority must be one of: low, normal, high, urgent' }
        ]);
      }

      const order = await this.orderService.updateOrderPriority(orderId, priority, reason);

      const response: ApiResponse = {
        success: true,
        data: order,
        timestamp: new Date().toISOString(),
        requestId: req.headers['x-request-id'] as string || 'unknown'
      };

      res.json(response);
    } catch (error) {
      next(error);
    }
  };

  getHighPriorityOrders = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { restaurantId } = req.params;
      
      const validationErrors = validateRestaurantId(restaurantId);
      if (validationErrors.length > 0) {
        throw new OrderValidationError('Invalid restaurant ID', validationErrors);
      }

      const orders = await this.orderService.getHighPriorityOrders(restaurantId);

      const response: ApiResponse = {
        success: true,
        data: orders,
        timestamp: new Date().toISOString(),
        requestId: req.headers['x-request-id'] as string || 'unknown'
      };

      res.json(response);
    } catch (error) {
      next(error);
    }
  };

  // Workflow Management Endpoints
  getWorkflowQueues = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { restaurantId } = req.params;
      
      const validationErrors = validateRestaurantId(restaurantId);
      if (validationErrors.length > 0) {
        throw new OrderValidationError('Invalid restaurant ID', validationErrors);
      }

      const queues = await this.orderService.getWorkflowQueues(restaurantId);

      const response: ApiResponse = {
        success: true,
        data: queues,
        timestamp: new Date().toISOString(),
        requestId: req.headers['x-request-id'] as string || 'unknown'
      };

      res.json(response);
    } catch (error) {
      next(error);
    }
  };

  optimizeWorkflow = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { restaurantId } = req.params;
      
      const validationErrors = validateRestaurantId(restaurantId);
      if (validationErrors.length > 0) {
        throw new OrderValidationError('Invalid restaurant ID', validationErrors);
      }

      const optimization = await this.orderService.optimizeWorkflow(restaurantId);

      const response: ApiResponse = {
        success: true,
        data: optimization,
        timestamp: new Date().toISOString(),
        requestId: req.headers['x-request-id'] as string || 'unknown'
      };

      res.json(response);
    } catch (error) {
      next(error);
    }
  };

  getKitchenWorkload = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { restaurantId } = req.params;
      
      const validationErrors = validateRestaurantId(restaurantId);
      if (validationErrors.length > 0) {
        throw new OrderValidationError('Invalid restaurant ID', validationErrors);
      }

      const workload = await this.orderService.getKitchenWorkload(restaurantId);

      const response: ApiResponse = {
        success: true,
        data: workload,
        timestamp: new Date().toISOString(),
        requestId: req.headers['x-request-id'] as string || 'unknown'
      };

      res.json(response);
    } catch (error) {
      next(error);
    }
  };
}