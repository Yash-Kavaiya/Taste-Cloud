import express from 'express';
import { createServer } from 'http';
import dotenv from 'dotenv';
import { DatabaseConnection } from '@restaurant/shared';
import { orderRoutes } from './routes/orderRoutes';
import { websocketRoutes } from './routes/websocketRoutes';
import { errorHandler } from './middleware/errorHandler';
import { requestLogger } from './middleware/requestLogger';
import { WebSocketService } from './services/websocketService';
import winston from 'winston';

dotenv.config();

const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  defaultMeta: { service: 'order-service' },
  transports: [
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize(),
        winston.format.simple()
      )
    })
  ],
});

const app = express();
const server = createServer(app);
const port = process.env.PORT || 3003;

// Middleware
app.use(express.json());
app.use(requestLogger);

// Database connection
const db = new DatabaseConnection({
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432'),
  database: process.env.DB_NAME || 'restaurant_db',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'password',
});

// Initialize WebSocket service
const websocketService = new WebSocketService(server);

// Make WebSocket service available to routes
app.locals.websocketService = websocketService;

// Routes
app.use('/api/orders', orderRoutes(db));
app.use('/api/websocket', websocketRoutes(websocketService));

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'healthy', service: 'order-service' });
});

// Error handling
app.use(errorHandler);

// Start server
server.listen(port, () => {
  logger.info(`Order service listening on port ${port}`);
  logger.info(`WebSocket server initialized`);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  logger.info('SIGTERM received, shutting down gracefully');
  websocketService.close();
  server.close(() => {
    logger.info('Server closed');
    process.exit(0);
  });
});

export default app;