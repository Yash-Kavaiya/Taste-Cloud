import { Router } from 'express';
import { DatabaseConnection } from '@restaurant/shared';
import { OrderService } from '../services/orderService';
import { OrderController } from '../controllers/orderController';

export function orderRoutes(db: DatabaseConnection): Router {
  const router = Router();
  
  // Middleware to inject WebSocket service
  router.use((req, res, next) => {
    const websocketService = req.app.locals.websocketService;
    const orderService = new OrderService(db, websocketService);
    req.orderService = orderService;
    next();
  });
  
  const orderService = new OrderService(db);
  const orderController = new OrderController(orderService);

  // Order CRUD operations
  router.post('/', orderController.createOrder);
  router.get('/:orderId', orderController.getOrder);
  router.put('/:orderId', orderController.updateOrder);
  router.patch('/:orderId/status', orderController.updateOrderStatus);
  router.patch('/:orderId/cancel', orderController.cancelOrder);

  // Order listing and filtering
  router.get('/restaurant/:restaurantId', orderController.getOrders);
  router.get('/restaurant/:restaurantId/active', orderController.getActiveOrders);
  router.get('/table/:tableId', orderController.getOrdersByTable);
  router.get('/customer/:customerId/history', orderController.getOrderHistory);

  // Order item management
  router.post('/:orderId/items', orderController.addItemToOrder);
  router.delete('/:orderId/items/:itemId', orderController.removeItemFromOrder);
  router.patch('/:orderId/items/:itemId/quantity', orderController.updateOrderItemQuantity);

  // Priority management
  router.patch('/:orderId/priority', orderController.updateOrderPriority);
  router.get('/restaurant/:restaurantId/high-priority', orderController.getHighPriorityOrders);

  // Workflow management
  router.get('/restaurant/:restaurantId/workflow/queues', orderController.getWorkflowQueues);
  router.get('/restaurant/:restaurantId/workflow/optimize', orderController.optimizeWorkflow);
  router.get('/restaurant/:restaurantId/kitchen/workload', orderController.getKitchenWorkload);

  return router;
}