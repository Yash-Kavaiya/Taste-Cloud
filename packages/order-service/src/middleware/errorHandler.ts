import { Request, Response, NextFunction } from 'express';
import { ApiResponse, ERROR_CODES } from '@restaurant/shared';
import winston from 'winston';

const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  defaultMeta: { service: 'order-service-error-handler' },
  transports: [
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize(),
        winston.format.simple()
      )
    })
  ],
});

export class OrderValidationError extends Error {
  public details: any;
  
  constructor(message: string, details?: any) {
    super(message);
    this.name = 'OrderValidationError';
    this.details = details;
  }
}

export class OrderNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OrderNotFoundError';
  }
}

export class OrderStatusError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OrderStatusError';
  }
}

export class InsufficientInventoryError extends Error {
  public details: any;
  
  constructor(message: string, details?: any) {
    super(message);
    this.name = 'InsufficientInventoryError';
    this.details = details;
  }
}

export const errorHandler = (
  error: Error,
  req: Request,
  res: Response,
  _next: NextFunction
): void => {
  logger.error('Order service error', {
    error: error.message,
    stack: error.stack,
    path: req.path,
    method: req.method,
    body: req.body,
    params: req.params,
    query: req.query
  });

  const response: ApiResponse = {
    success: false,
    timestamp: new Date().toISOString(),
    requestId: req.headers['x-request-id'] as string || 'unknown'
  };

  if (error instanceof OrderValidationError) {
    response.error = {
      code: ERROR_CODES.VALIDATION_ERROR,
      message: error.message,
      details: error.details
    };
    res.status(400).json(response);
    return;
  }

  if (error instanceof OrderNotFoundError) {
    response.error = {
      code: ERROR_CODES.RESOURCE_NOT_FOUND,
      message: error.message
    };
    res.status(404).json(response);
    return;
  }

  if (error instanceof OrderStatusError) {
    response.error = {
      code: ERROR_CODES.INVALID_ORDER_STATUS,
      message: error.message
    };
    res.status(400).json(response);
    return;
  }

  if (error instanceof InsufficientInventoryError) {
    response.error = {
      code: ERROR_CODES.INSUFFICIENT_INVENTORY,
      message: error.message,
      details: error.details
    };
    res.status(400).json(response);
    return;
  }

  // Default server error
  response.error = {
    code: 'INTERNAL_SERVER_ERROR',
    message: 'An unexpected error occurred'
  };
  res.status(500).json(response);
};