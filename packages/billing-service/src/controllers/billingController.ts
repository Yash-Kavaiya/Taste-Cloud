import { Request, Response, NextFunction } from 'express';
import { BillingService } from '../services/billingService';
import { DatabaseConnection, ApiResponse } from '@restaurant/shared';
import { 
  CreateBillRequest, 
  UpdateBillRequest, 
  GeneratedBill,
  PaymentRequest,
  PaymentResponse,
  RefundRequest,
  RefundResponse,
  PaymentMethod,
  BillSplit
} from '../types/billing';
import { validateUUID } from '../utils/validation';
import { BillValidationError } from '../middleware/errorHandler';

export class BillingController {
  private billingService: BillingService;

  constructor(db: DatabaseConnection) {
    this.billingService = new BillingService(db);
  }

  createBill = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const billData: CreateBillRequest = req.body;
      const requestId = req.headers['x-request-id'] as string;

      const bill = await this.billingService.createBill(billData);

      const response: ApiResponse<GeneratedBill> = {
        success: true,
        data: bill,
        timestamp: new Date().toISOString(),
        requestId
      };

      res.status(201).json(response);
    } catch (error) {
      next(error);
    }
  };

  getBill = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { billId } = req.params;
      const requestId = req.headers['x-request-id'] as string;

      if (!validateUUID(billId)) {
        throw new BillValidationError('Invalid bill ID format');
      }

      const bill = await this.billingService.getBillById(billId);

      const response: ApiResponse<GeneratedBill> = {
        success: true,
        data: bill,
        timestamp: new Date().toISOString(),
        requestId
      };

      res.json(response);
    } catch (error) {
      next(error);
    }
  };

  updateBill = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { billId } = req.params;
      const updateData: UpdateBillRequest = req.body;
      const requestId = req.headers['x-request-id'] as string;

      if (!validateUUID(billId)) {
        throw new BillValidationError('Invalid bill ID format');
      }

      const bill = await this.billingService.updateBill(billId, updateData);

      const response: ApiResponse<GeneratedBill> = {
        success: true,
        data: bill,
        timestamp: new Date().toISOString(),
        requestId
      };

      res.json(response);
    } catch (error) {
      next(error);
    }
  };

  getBillsByOrder = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { orderId } = req.params;
      const requestId = req.headers['x-request-id'] as string;

      if (!validateUUID(orderId)) {
        throw new BillValidationError('Invalid order ID format');
      }

      // For now, we'll get the bill by querying with order ID
      // In a real implementation, you might want a dedicated method
      const query = 'SELECT id FROM bills WHERE order_id = $1';
      const result = await this.billingService['db'].query(query, [orderId]);
      
      if (result.rows.length === 0) {
        const response: ApiResponse<null> = {
          success: true,
          data: null,
          timestamp: new Date().toISOString(),
          requestId
        };
        res.json(response);
        return;
      }

      const bill = await this.billingService.getBillById(result.rows[0].id);

      const response: ApiResponse<GeneratedBill> = {
        success: true,
        data: bill,
        timestamp: new Date().toISOString(),
        requestId
      };

      res.json(response);
    } catch (error) {
      next(error);
    }
  };

  getBillsByRestaurant = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { restaurantId } = req.params;
      const { page = '1', limit = '10', status, startDate, endDate } = req.query;
      const requestId = req.headers['x-request-id'] as string;

      if (!validateUUID(restaurantId)) {
        throw new BillValidationError('Invalid restaurant ID format');
      }

      const pageNum = parseInt(page as string);
      const limitNum = parseInt(limit as string);
      const offset = (pageNum - 1) * limitNum;

      let whereClause = 'WHERE o.restaurant_id = $1';
      const queryParams: any[] = [restaurantId];
      let paramIndex = 2;

      if (status) {
        whereClause += ` AND b.payment_status = $${paramIndex}`;
        queryParams.push(status);
        paramIndex++;
      }

      if (startDate) {
        whereClause += ` AND b.created_at >= $${paramIndex}`;
        queryParams.push(startDate);
        paramIndex++;
      }

      if (endDate) {
        whereClause += ` AND b.created_at <= $${paramIndex}`;
        queryParams.push(endDate);
        paramIndex++;
      }

      const query = `
        SELECT b.id, b.bill_number, b.order_id, b.total_amount, 
               b.payment_status, b.created_at, b.updated_at,
               o.table_id, o.order_number
        FROM bills b
        JOIN orders o ON b.order_id = o.id
        ${whereClause}
        ORDER BY b.created_at DESC
        LIMIT $${paramIndex} OFFSET $${paramIndex + 1}
      `;

      queryParams.push(limitNum, offset);

      const result = await this.billingService['db'].query(query, queryParams);

      // Get total count
      const countQuery = `
        SELECT COUNT(*) as total
        FROM bills b
        JOIN orders o ON b.order_id = o.id
        ${whereClause}
      `;

      const countResult = await this.billingService['db'].query(
        countQuery, 
        queryParams.slice(0, -2) // Remove limit and offset
      );

      const response: ApiResponse<{
        bills: any[];
        pagination: {
          page: number;
          limit: number;
          total: number;
          totalPages: number;
        };
      }> = {
        success: true,
        data: {
          bills: result.rows,
          pagination: {
            page: pageNum,
            limit: limitNum,
            total: parseInt(countResult.rows[0].total),
            totalPages: Math.ceil(parseInt(countResult.rows[0].total) / limitNum)
          }
        },
        timestamp: new Date().toISOString(),
        requestId
      };

      res.json(response);
    } catch (error) {
      next(error);
    }
  };

  // Payment Processing Methods
  processPayment = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const paymentRequest: PaymentRequest = req.body;
      const requestId = req.headers['x-request-id'] as string;

      const payment = await this.billingService.processPayment(paymentRequest);

      const response: ApiResponse<PaymentResponse> = {
        success: true,
        data: payment,
        timestamp: new Date().toISOString(),
        requestId
      };

      res.status(201).json(response);
    } catch (error) {
      next(error);
    }
  };

  getPaymentMethods = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { restaurantId } = req.params;
      const requestId = req.headers['x-request-id'] as string;

      if (!validateUUID(restaurantId)) {
        throw new BillValidationError('Invalid restaurant ID format');
      }

      const paymentMethods = await this.billingService.getPaymentMethods(restaurantId);

      const response: ApiResponse<PaymentMethod[]> = {
        success: true,
        data: paymentMethods,
        timestamp: new Date().toISOString(),
        requestId
      };

      res.json(response);
    } catch (error) {
      next(error);
    }
  };

  addPaymentMethod = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { restaurantId } = req.params;
      const methodData = req.body;
      const requestId = req.headers['x-request-id'] as string;

      if (!validateUUID(restaurantId)) {
        throw new BillValidationError('Invalid restaurant ID format');
      }

      const paymentMethod = await this.billingService.addPaymentMethod(restaurantId, methodData);

      const response: ApiResponse<PaymentMethod> = {
        success: true,
        data: paymentMethod,
        timestamp: new Date().toISOString(),
        requestId
      };

      res.status(201).json(response);
    } catch (error) {
      next(error);
    }
  };

  processRefund = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const refundRequest: RefundRequest = req.body;
      const requestId = req.headers['x-request-id'] as string;

      const refund = await this.billingService.processRefund(refundRequest);

      const response: ApiResponse<RefundResponse> = {
        success: true,
        data: refund,
        timestamp: new Date().toISOString(),
        requestId
      };

      res.status(201).json(response);
    } catch (error) {
      next(error);
    }
  };

  getBillPayments = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { billId } = req.params;
      const requestId = req.headers['x-request-id'] as string;

      if (!validateUUID(billId)) {
        throw new BillValidationError('Invalid bill ID format');
      }

      const payments = await this.billingService.getBillPayments(billId);

      const response: ApiResponse<PaymentResponse[]> = {
        success: true,
        data: payments,
        timestamp: new Date().toISOString(),
        requestId
      };

      res.json(response);
    } catch (error) {
      next(error);
    }
  };

  // Split Billing Methods
  createSplitBill = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { billId } = req.params;
      const { splits }: { splits: BillSplit[] } = req.body;
      const requestId = req.headers['x-request-id'] as string;

      if (!validateUUID(billId)) {
        throw new BillValidationError('Invalid bill ID format');
      }

      if (!Array.isArray(splits) || splits.length === 0) {
        throw new BillValidationError('Splits array is required and cannot be empty');
      }

      const result = await this.billingService.createSplitBill(billId, splits);

      const response: ApiResponse<{ splitBills: any[], originalBill: GeneratedBill }> = {
        success: true,
        data: result,
        timestamp: new Date().toISOString(),
        requestId
      };

      res.status(201).json(response);
    } catch (error) {
      next(error);
    }
  };

  getSplitBills = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { billId } = req.params;
      const requestId = req.headers['x-request-id'] as string;

      if (!validateUUID(billId)) {
        throw new BillValidationError('Invalid bill ID format');
      }

      const splitBills = await this.billingService.getSplitBills(billId);

      const response: ApiResponse<any[]> = {
        success: true,
        data: splitBills,
        timestamp: new Date().toISOString(),
        requestId
      };

      res.json(response);
    } catch (error) {
      next(error);
    }
  };

  applyCouponDiscount = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { billId } = req.params;
      const { couponCode } = req.body;
      const requestId = req.headers['x-request-id'] as string;

      if (!validateUUID(billId)) {
        throw new BillValidationError('Invalid bill ID format');
      }

      if (!couponCode || typeof couponCode !== 'string') {
        throw new BillValidationError('Coupon code is required');
      }

      const bill = await this.billingService.applyCouponDiscount(billId, couponCode);

      const response: ApiResponse<GeneratedBill> = {
        success: true,
        data: bill,
        timestamp: new Date().toISOString(),
        requestId
      };

      res.json(response);
    } catch (error) {
      next(error);
    }
  };

  removeCouponDiscount = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { billId } = req.params;
      const { couponCode } = req.body;
      const requestId = req.headers['x-request-id'] as string;

      if (!validateUUID(billId)) {
        throw new BillValidationError('Invalid bill ID format');
      }

      if (!couponCode || typeof couponCode !== 'string') {
        throw new BillValidationError('Coupon code is required');
      }

      const bill = await this.billingService.removeCouponDiscount(billId, couponCode);

      const response: ApiResponse<GeneratedBill> = {
        success: true,
        data: bill,
        timestamp: new Date().toISOString(),
        requestId
      };

      res.json(response);
    } catch (error) {
      next(error);
    }
  };
}