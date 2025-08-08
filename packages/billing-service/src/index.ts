import express from 'express';
import dotenv from 'dotenv';
import { DatabaseConnection } from '@restaurant/shared';
import { billingRoutes } from './routes/billingRoutes';
import { errorHandler } from './middleware/errorHandler';
import { requestLogger } from './middleware/requestLogger';
import winston from 'winston';

dotenv.config();

const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  defaultMeta: { service: 'billing-service' },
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
const port = process.env.PORT || 3004;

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

// Routes
app.use('/api/billing', billingRoutes);

// Error handling middleware
app.use(errorHandler);

// Health check endpoint
app.get('/health', async (req, res) => {
  try {
    const dbHealthy = await db.healthCheck();
    res.status(dbHealthy ? 200 : 503).json({
      status: dbHealthy ? 'healthy' : 'unhealthy',
      service: 'billing-service',
      timestamp: new Date().toISOString(),
      database: dbHealthy ? 'connected' : 'disconnected'
    });
  } catch (error) {
    res.status(503).json({
      status: 'unhealthy',
      service: 'billing-service',
      timestamp: new Date().toISOString(),
      error: 'Health check failed'
    });
  }
});

// Start server
const startServer = async () => {
  try {
    await db.connect();
    
    app.listen(port, () => {
      logger.info(`Billing service running on port ${port}`);
    });
  } catch (error) {
    logger.error('Failed to start billing service:', error);
    process.exit(1);
  }
};

// Graceful shutdown
process.on('SIGTERM', async () => {
  logger.info('SIGTERM received, shutting down gracefully');
  await db.disconnect();
  process.exit(0);
});

process.on('SIGINT', async () => {
  logger.info('SIGINT received, shutting down gracefully');
  await db.disconnect();
  process.exit(0);
});

startServer();