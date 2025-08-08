import { Request, Response, NextFunction } from 'express';
import winston from 'winston';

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

// Custom error classes
export class BillingError extends Error {
  public statusCode: number;
  public code: string;

  constructor(message: string, statusCode: number = 500, code: string = 'BILLING_ERROR') {
    super(message);
    this.name = 'BillingError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export class BillNotFoundError extends BillingError {
  constructor(billId: string) {
    super(`Bill not found: ${billId}`, 404, 'BILL_NOT_FOUND');
  }
}

export class BillValidationError extends BillingError {
  constructor(message: string) {
    super(message, 400, 'BILL_VALIDATION_ERROR');
  }
}

export class PaymentProcessingError extends BillingError {
  constructor(message: string) {
    super(message, 400, 'PAYMENT_PROCESSING_ERROR');
  }
}

export class TaxCalculationError extends BillingError {
  constructor(message: string) {
    super(message, 500, 'TAX_CALCULATION_ERROR');
  }
}

export class DiscountError extends BillingError {
  constructor(message: string) {
    super(message, 400, 'DISCOUNT_ERROR');
  }
}

export const errorHandler = (
  error: Error,
  req: Request,
  res: Response,
  next: NextFunction
) => {
  const requestId = req.headers['x-request-id'] as string || 'unknown';
  
  logger.error('Error occurred:', {
    error: error.message,
    stack: error.stack,
    requestId,
    url: req.url,
    method: req.method,
    body: req.body
  });

  if (error instanceof BillingError) {
    return res.status(error.statusCode).json({
      error: {
        code: error.code,
        message: error.message,
        timestamp: new Date().toISOString(),
        requestId
      }
    });
  }

  // Handle validation errors
  if (error.name === 'ValidationError') {
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: error.message,
        timestamp: new Date().toISOString(),
        requestId
      }
    });
  }

  // Handle database errors
  if (error.message.includes('duplicate key')) {
    return res.status(409).json({
      error: {
        code: 'DUPLICATE_RESOURCE',
        message: 'Resource already exists',
        timestamp: new Date().toISOString(),
        requestId
      }
    });
  }

  // Default error response
  res.status(500).json({
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected error occurred',
      timestamp: new Date().toISOString(),
      requestId
    }
  });
};