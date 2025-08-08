import { Router } from 'express';
import { WebSocketService } from '../services/websocketService';
import { ApiResponse } from '@restaurant/shared';

export function websocketRoutes(websocketService: WebSocketService): Router {
  const router = Router();

  // Get WebSocket connection statistics
  router.get('/stats', (req, res) => {
    const stats = {
      connectedClients: websocketService.getConnectedClientsCount(),
      timestamp: new Date()
    };

    const response: ApiResponse = {
      success: true,
      data: stats,
      timestamp: new Date().toISOString(),
      requestId: req.headers['x-request-id'] as string || 'unknown'
    };

    res.json(response);
  });

  // Get clients by restaurant
  router.get('/clients/:restaurantId', (req, res) => {
    const { restaurantId } = req.params;
    const clients = websocketService.getClientsByRestaurant(restaurantId);

    const response: ApiResponse = {
      success: true,
      data: {
        restaurantId,
        clients,
        count: clients.length
      },
      timestamp: new Date().toISOString(),
      requestId: req.headers['x-request-id'] as string || 'unknown'
    };

    res.json(response);
  });

  // Send system announcement
  router.post('/announcement', (req, res) => {
    const { message, restaurantId } = req.body;

    if (!message) {
      const response: ApiResponse = {
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Message is required'
        },
        timestamp: new Date().toISOString(),
        requestId: req.headers['x-request-id'] as string || 'unknown'
      };
      return res.status(400).json(response);
    }

    websocketService.broadcastSystemAnnouncement(message, restaurantId);

    const response: ApiResponse = {
      success: true,
      data: {
        message: 'Announcement sent successfully',
        targetRestaurant: restaurantId || 'all'
      },
      timestamp: new Date().toISOString(),
      requestId: req.headers['x-request-id'] as string || 'unknown'
    };

    res.json(response);
  });

  // Manually trigger estimated time update (for testing)
  router.post('/estimated-time-update', (req, res) => {
    const { orderId, restaurantId, tableId, estimatedCompletionTime } = req.body;

    if (!orderId || !restaurantId || !estimatedCompletionTime) {
      const response: ApiResponse = {
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'orderId, restaurantId, and estimatedCompletionTime are required'
        },
        timestamp: new Date().toISOString(),
        requestId: req.headers['x-request-id'] as string || 'unknown'
      };
      return res.status(400).json(response);
    }

    websocketService.broadcastEstimatedTimeUpdate({
      orderId,
      restaurantId,
      tableId,
      estimatedCompletionTime: new Date(estimatedCompletionTime)
    });

    const response: ApiResponse = {
      success: true,
      data: {
        message: 'Estimated time update sent successfully'
      },
      timestamp: new Date().toISOString(),
      requestId: req.headers['x-request-id'] as string || 'unknown'
    };

    res.json(response);
  });

  return router;
}