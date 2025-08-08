import { DatabaseConnection, PaymentStatus } from '@restaurant/shared';
import { 
  BillNotFoundError, 
  BillValidationError, 
  TaxCalculationError 
} from '../middleware/errorHandler';
import {
  CreateBillRequest,
  UpdateBillRequest,
  GeneratedBill,
  BillItem,
  BillCalculation,
  TaxBreakdown,
  Discount,
  TaxConfiguration,
  PaymentMethod,
  PaymentRequest,
  PaymentResponse,
  RefundRequest,
  RefundResponse,
  BillSplit
} from '../types/billing';
import { validateBillData } from '../utils/validation';

export class BillingService {
  constructor(private db: DatabaseConnection) {}

  async createBill(data: CreateBillRequest): Promise<GeneratedBill> {
    // Validate input data
    const validation = validateBillData(data);
    if (!validation.isValid) {
      throw new BillValidationError(validation.errors.join(', '));
    }

    return await this.db.transaction(async (client) => {
      // Get order details with items
      const orderQuery = `
        SELECT o.*, oi.id as item_id, oi.menu_item_id, oi.quantity, oi.unit_price, 
               oi.special_instructions, mi.name as item_name
        FROM orders o
        LEFT JOIN order_items oi ON o.id = oi.order_id
        LEFT JOIN menu_items mi ON oi.menu_item_id = mi.id
        WHERE o.id = $1 AND o.restaurant_id = $2
      `;
      
      const orderResult = await client.query(orderQuery, [data.orderId, data.restaurantId]);
      
      if (orderResult.rows.length === 0) {
        throw new BillValidationError(`Order not found: ${data.orderId}`);
      }

      // const orderData = orderResult.rows[0]; // Not used currently
      
      // Check if bill already exists for this order
      const existingBillQuery = 'SELECT id FROM bills WHERE order_id = $1';
      const existingBill = await client.query(existingBillQuery, [data.orderId]);
      
      if (existingBill.rows.length > 0) {
        throw new BillValidationError(`Bill already exists for order: ${data.orderId}`);
      }

      // Build bill items
      const billItems: BillItem[] = orderResult.rows
        .filter((row: any) => row.item_id)
        .map((row: any) => ({
          id: row.item_id,
          menuItemId: row.menu_item_id,
          name: row.item_name,
          quantity: row.quantity,
          unitPrice: parseFloat(row.unit_price),
          totalPrice: row.quantity * parseFloat(row.unit_price),
          specialInstructions: row.special_instructions
        }));

      // Get tax configuration for restaurant
      const taxConfig = await this.getTaxConfiguration(data.restaurantId, client);
      
      // Calculate bill totals
      const calculation = this.calculateBillTotals(
        billItems, 
        taxConfig, 
        data.discounts || [],
        data.serviceChargeRate
      );

      // Generate bill number
      const billNumber = await this.generateBillNumber(data.restaurantId, client);

      // Insert bill record
      const billInsertQuery = `
        INSERT INTO bills (
          order_id, bill_number, subtotal, tax_amount, discount_amount, 
          service_charge, total_amount, payment_status, notes, created_at, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW(), NOW())
        RETURNING id, created_at, updated_at
      `;

      const billResult = await client.query(billInsertQuery, [
        data.orderId,
        billNumber,
        calculation.subtotal,
        calculation.totalTax,
        calculation.discountAmount,
        calculation.serviceCharge,
        calculation.totalAmount,
        PaymentStatus.PENDING,
        data.notes
      ]);

      const billId = billResult.rows[0].id;

      // Insert bill items
      for (const item of billItems) {
        await client.query(`
          INSERT INTO bill_items (
            bill_id, menu_item_id, name, quantity, unit_price, total_price, special_instructions
          ) VALUES ($1, $2, $3, $4, $5, $6, $7)
        `, [
          billId, item.menuItemId, item.name, item.quantity, 
          item.unitPrice, item.totalPrice, item.specialInstructions
        ]);
      }

      // Insert discounts if any
      if (data.discounts && data.discounts.length > 0) {
        for (const discount of data.discounts) {
          await client.query(`
            INSERT INTO bill_discounts (
              bill_id, type, name, value, amount, code, conditions
            ) VALUES ($1, $2, $3, $4, $5, $6, $7)
          `, [
            billId, discount.type, discount.name, discount.value, 
            discount.amount, discount.code, JSON.stringify(discount.conditions)
          ]);
        }
      }

      // Insert tax breakdown
      for (const tax of calculation.taxBreakdown) {
        await client.query(`
          INSERT INTO bill_taxes (bill_id, name, rate, amount) 
          VALUES ($1, $2, $3, $4)
        `, [billId, tax.name, tax.rate, tax.amount]);
      }

      return {
        id: billId,
        billNumber,
        orderId: data.orderId,
        restaurantId: data.restaurantId,
        customerId: data.customerId,
        items: billItems,
        calculation,
        discounts: data.discounts || [],
        paymentStatus: PaymentStatus.PENDING,
        notes: data.notes,
        createdAt: billResult.rows[0].created_at,
        updatedAt: billResult.rows[0].updated_at
      };
    });
  }

  async getBillById(billId: string): Promise<GeneratedBill> {
    const query = `
      SELECT b.*, 
             bi.id as item_id, bi.menu_item_id, bi.name as item_name, 
             bi.quantity, bi.unit_price, bi.total_price, bi.special_instructions,
             bd.id as discount_id, bd.type as discount_type, bd.name as discount_name,
             bd.value as discount_value, bd.amount as discount_amount, bd.code as discount_code,
             bd.conditions as discount_conditions,
             bt.name as tax_name, bt.rate as tax_rate, bt.amount as tax_amount
      FROM bills b
      LEFT JOIN bill_items bi ON b.id = bi.bill_id
      LEFT JOIN bill_discounts bd ON b.id = bd.bill_id
      LEFT JOIN bill_taxes bt ON b.id = bt.bill_id
      WHERE b.id = $1
    `;

    const result = await this.db.query(query, [billId]);
    
    if (result.rows.length === 0) {
      throw new BillNotFoundError(billId);
    }

    return this.mapRowsToBill(result.rows);
  }

  async updateBill(billId: string, data: UpdateBillRequest): Promise<GeneratedBill> {
    return await this.db.transaction(async (client) => {
      // Get existing bill
      const existingBill = await this.getBillById(billId);
      
      if (existingBill.paymentStatus !== PaymentStatus.PENDING) {
        throw new BillValidationError('Cannot update bill that has been paid');
      }

      // Recalculate if discounts or service charge changed
      if (data.discounts !== undefined || data.serviceChargeRate !== undefined) {
        const taxConfig = await this.getTaxConfiguration(existingBill.restaurantId, client);
        
        const newCalculation = this.calculateBillTotals(
          existingBill.items,
          taxConfig,
          data.discounts || existingBill.discounts,
          data.serviceChargeRate
        );

        // Update bill totals
        await client.query(`
          UPDATE bills 
          SET subtotal = $1, tax_amount = $2, discount_amount = $3, 
              service_charge = $4, total_amount = $5, notes = $6, updated_at = NOW()
          WHERE id = $7
        `, [
          newCalculation.subtotal,
          newCalculation.totalTax,
          newCalculation.discountAmount,
          newCalculation.serviceCharge,
          newCalculation.totalAmount,
          data.notes || existingBill.notes,
          billId
        ]);

        // Update discounts if changed
        if (data.discounts !== undefined) {
          await client.query('DELETE FROM bill_discounts WHERE bill_id = $1', [billId]);
          
          for (const discount of data.discounts) {
            await client.query(`
              INSERT INTO bill_discounts (
                bill_id, type, name, value, amount, code, conditions
              ) VALUES ($1, $2, $3, $4, $5, $6, $7)
            `, [
              billId, discount.type, discount.name, discount.value,
              discount.amount, discount.code, JSON.stringify(discount.conditions)
            ]);
          }
        }

        // Update tax breakdown
        await client.query('DELETE FROM bill_taxes WHERE bill_id = $1', [billId]);
        for (const tax of newCalculation.taxBreakdown) {
          await client.query(`
            INSERT INTO bill_taxes (bill_id, name, rate, amount) 
            VALUES ($1, $2, $3, $4)
          `, [billId, tax.name, tax.rate, tax.amount]);
        }
      } else if (data.notes !== undefined) {
        // Just update notes
        await client.query(
          'UPDATE bills SET notes = $1, updated_at = NOW() WHERE id = $2',
          [data.notes, billId]
        );
      }

      return await this.getBillById(billId);
    });
  }

  private calculateBillTotals(
    items: BillItem[], 
    taxConfig: TaxConfiguration, 
    discounts: Discount[],
    serviceChargeRate?: number
  ): BillCalculation {
    try {
      // Calculate subtotal
      const subtotal = items.reduce((sum, item) => sum + item.totalPrice, 0);

      // Apply discounts
      let discountAmount = 0;
      for (const discount of discounts) {
        if (discount.type === 'percentage') {
          discountAmount += subtotal * (discount.value / 100);
        } else if (discount.type === 'fixed') {
          discountAmount += discount.value;
        }
      }

      const discountedSubtotal = subtotal - discountAmount;

      // Calculate service charge
      const serviceCharge = serviceChargeRate 
        ? discountedSubtotal * (serviceChargeRate / 100)
        : discountedSubtotal * (taxConfig.serviceChargeRate / 100);

      const taxableAmount = discountedSubtotal + serviceCharge;

      // Calculate taxes
      const taxBreakdown: TaxBreakdown[] = [];
      let totalTax = 0;

      for (const tax of taxConfig.taxes) {
        const taxAmount = taxableAmount * (tax.rate / 100);
        totalTax += taxAmount;
        
        taxBreakdown.push({
          name: tax.name,
          rate: tax.rate,
          amount: this.roundAmount(taxAmount, taxConfig.roundingMethod)
        });
      }

      const totalAmount = taxableAmount + totalTax;

      return {
        subtotal: this.roundAmount(subtotal, taxConfig.roundingMethod),
        taxBreakdown,
        totalTax: this.roundAmount(totalTax, taxConfig.roundingMethod),
        discountAmount: this.roundAmount(discountAmount, taxConfig.roundingMethod),
        serviceCharge: this.roundAmount(serviceCharge, taxConfig.roundingMethod),
        totalAmount: this.roundAmount(totalAmount, taxConfig.roundingMethod)
      };
    } catch (error: any) {
      throw new TaxCalculationError(`Failed to calculate bill totals: ${error.message}`);
    }
  }

  private roundAmount(amount: number, method: 'round' | 'floor' | 'ceil'): number {
    switch (method) {
      case 'floor':
        return Math.floor(amount * 100) / 100;
      case 'ceil':
        return Math.ceil(amount * 100) / 100;
      default:
        return Math.round(amount * 100) / 100;
    }
  }

  private async getTaxConfiguration(restaurantId: string, client: any): Promise<TaxConfiguration> {
    const query = `
      SELECT r.tax_rate, r.currency, 
             COALESCE(tc.taxes, '[]'::jsonb) as taxes,
             COALESCE(tc.service_charge_rate, 10) as service_charge_rate,
             COALESCE(tc.rounding_method, 'round') as rounding_method
      FROM restaurants r
      LEFT JOIN tax_configurations tc ON r.id = tc.restaurant_id
      WHERE r.id = $1
    `;

    const result = await client.query(query, [restaurantId]);
    
    if (result.rows.length === 0) {
      throw new BillValidationError(`Restaurant not found: ${restaurantId}`);
    }

    const row = result.rows[0];
    
    return {
      restaurantId,
      taxes: row.taxes.length > 0 ? row.taxes : [
        { name: 'Tax', rate: row.tax_rate, isInclusive: false }
      ],
      serviceChargeRate: row.service_charge_rate,
      currency: row.currency,
      roundingMethod: row.rounding_method
    };
  }

  private async generateBillNumber(restaurantId: string, client: any): Promise<string> {
    const today = new Date();
    const datePrefix = today.toISOString().slice(0, 10).replace(/-/g, '');
    
    const countQuery = `
      SELECT COUNT(*) as count 
      FROM bills b
      JOIN orders o ON b.order_id = o.id
      WHERE o.restaurant_id = $1 AND DATE(b.created_at) = CURRENT_DATE
    `;
    
    const result = await client.query(countQuery, [restaurantId]);
    const dailyCount = parseInt(result.rows[0].count) + 1;
    
    return `BILL-${datePrefix}-${dailyCount.toString().padStart(4, '0')}`;
  }

  private mapRowsToBill(rows: any[]): GeneratedBill {
    const firstRow = rows[0];
    
    // Group items
    const itemsMap = new Map<string, BillItem>();
    const discountsMap = new Map<string, Discount>();
    const taxBreakdown: TaxBreakdown[] = [];

    for (const row of rows) {
      // Add items
      if (row.item_id && !itemsMap.has(row.item_id)) {
        itemsMap.set(row.item_id, {
          id: row.item_id,
          menuItemId: row.menu_item_id,
          name: row.item_name,
          quantity: row.quantity,
          unitPrice: parseFloat(row.unit_price),
          totalPrice: parseFloat(row.total_price),
          specialInstructions: row.special_instructions
        });
      }

      // Add discounts
      if (row.discount_id && !discountsMap.has(row.discount_id)) {
        discountsMap.set(row.discount_id, {
          id: row.discount_id,
          type: row.discount_type,
          name: row.discount_name,
          value: parseFloat(row.discount_value),
          amount: parseFloat(row.discount_amount),
          code: row.discount_code,
          conditions: row.discount_conditions ? JSON.parse(row.discount_conditions) : undefined
        });
      }

      // Add tax breakdown
      if (row.tax_name && !taxBreakdown.find(t => t.name === row.tax_name)) {
        taxBreakdown.push({
          name: row.tax_name,
          rate: parseFloat(row.tax_rate),
          amount: parseFloat(row.tax_amount)
        });
      }
    }

    return {
      id: firstRow.id,
      billNumber: firstRow.bill_number,
      orderId: firstRow.order_id,
      restaurantId: firstRow.restaurant_id,
      customerId: firstRow.customer_id,
      items: Array.from(itemsMap.values()),
      calculation: {
        subtotal: parseFloat(firstRow.subtotal),
        taxBreakdown,
        totalTax: parseFloat(firstRow.tax_amount),
        discountAmount: parseFloat(firstRow.discount_amount),
        serviceCharge: parseFloat(firstRow.service_charge),
        totalAmount: parseFloat(firstRow.total_amount)
      },
      discounts: Array.from(discountsMap.values()),
      paymentStatus: firstRow.payment_status,
      notes: firstRow.notes,
      createdAt: firstRow.created_at,
      updatedAt: firstRow.updated_at
    };
  }

  // Payment Processing Methods
  async processPayment(request: PaymentRequest): Promise<PaymentResponse> {
    return await this.db.transaction(async (client) => {
      // Get bill details
      const bill = await this.getBillById(request.billId);
      
      if (bill.paymentStatus !== PaymentStatus.PENDING) {
        throw new BillValidationError('Bill is not in pending status');
      }

      // Get payment method
      const paymentMethod = await this.getPaymentMethod(request.paymentMethodId, client);
      
      if (!paymentMethod.isActive) {
        throw new BillValidationError('Payment method is not active');
      }

      // Calculate processing fee
      let processingFee = 0;
      if (paymentMethod.processingFee) {
        processingFee = request.amount * (paymentMethod.processingFee / 100);
      }

      const finalAmount = request.amount + processingFee;

      // Process payment based on method type
      let paymentResult: any;
      try {
        paymentResult = await this.processPaymentGateway(
          paymentMethod, 
          finalAmount, 
          request
        );
      } catch (error: any) {
        // Insert failed payment record
        const failedPayment = await this.insertPaymentRecord(
          client,
          request,
          paymentMethod,
          finalAmount,
          PaymentStatus.FAILED,
          undefined,
          undefined,
          error.message
        );
        return failedPayment;
      }

      // Insert successful payment record
      const payment = await this.insertPaymentRecord(
        client,
        request,
        paymentMethod,
        finalAmount,
        PaymentStatus.COMPLETED,
        paymentResult.transactionId,
        paymentResult.gatewayResponse
      );

      // Update bill status
      await client.query(
        'UPDATE bills SET payment_status = $1, updated_at = NOW() WHERE id = $2',
        [PaymentStatus.COMPLETED, request.billId]
      );

      return payment;
    });
  }

  async getPaymentMethods(restaurantId: string): Promise<PaymentMethod[]> {
    const query = `
      SELECT id, name, type, is_active, processing_fee, gateway_config
      FROM payment_methods 
      WHERE restaurant_id = $1 OR restaurant_id IS NULL
      ORDER BY name ASC
    `;

    const result = await this.db.query(query, [restaurantId]);
    
    return result.rows.map(row => ({
      id: row.id,
      name: row.name,
      type: row.type,
      isActive: row.is_active,
      processingFee: row.processing_fee,
      gatewayConfig: row.gateway_config
    }));
  }

  async addPaymentMethod(restaurantId: string, method: Omit<PaymentMethod, 'id'>): Promise<PaymentMethod> {
    const query = `
      INSERT INTO payment_methods (restaurant_id, name, type, is_active, processing_fee, gateway_config, created_at, updated_at)
      VALUES ($1, $2, $3, $4, $5, $6, NOW(), NOW())
      RETURNING id, name, type, is_active, processing_fee, gateway_config
    `;

    const result = await this.db.query(query, [
      restaurantId,
      method.name,
      method.type,
      method.isActive,
      method.processingFee,
      JSON.stringify(method.gatewayConfig)
    ]);

    return {
      id: result.rows[0].id,
      name: result.rows[0].name,
      type: result.rows[0].type,
      isActive: result.rows[0].is_active,
      processingFee: result.rows[0].processing_fee,
      gatewayConfig: result.rows[0].gateway_config
    };
  }

  async processRefund(request: RefundRequest): Promise<RefundResponse> {
    return await this.db.transaction(async (client) => {
      // Get payment details
      const paymentQuery = 'SELECT * FROM payments WHERE id = $1';
      const paymentResult = await client.query(paymentQuery, [request.paymentId]);
      
      if (paymentResult.rows.length === 0) {
        throw new BillNotFoundError(`Payment not found: ${request.paymentId}`);
      }

      const payment = paymentResult.rows[0];
      const refundAmount = request.amount || payment.amount;

      if (refundAmount > payment.amount) {
        throw new BillValidationError('Refund amount cannot exceed payment amount');
      }

      // Check existing refunds
      const existingRefundsQuery = `
        SELECT COALESCE(SUM(amount), 0) as total_refunded 
        FROM refunds 
        WHERE payment_id = $1 AND status = 'completed'
      `;
      const refundsResult = await client.query(existingRefundsQuery, [request.paymentId]);
      const totalRefunded = parseFloat(refundsResult.rows[0].total_refunded);

      if (totalRefunded + refundAmount > payment.amount) {
        throw new BillValidationError('Total refund amount would exceed payment amount');
      }

      // Process refund through payment gateway
      let refundResult: any;
      try {
        refundResult = await this.processRefundGateway(payment, refundAmount, request.reason);
      } catch (error: any) {
        // Insert failed refund record
        const refundQuery = `
          INSERT INTO refunds (payment_id, amount, status, reason, failure_reason, created_at, updated_at)
          VALUES ($1, $2, 'failed', $3, $4, NOW(), NOW())
          RETURNING id, payment_id, amount, status, reason, failure_reason, created_at as processed_at
        `;
        
        const failedRefund = await client.query(refundQuery, [
          request.paymentId, refundAmount, request.reason, error.message
        ]);

        return {
          id: failedRefund.rows[0].id,
          paymentId: failedRefund.rows[0].payment_id,
          amount: failedRefund.rows[0].amount,
          status: 'failed',
          reason: failedRefund.rows[0].reason,
          failureReason: failedRefund.rows[0].failure_reason,
          processedAt: failedRefund.rows[0].processed_at
        };
      }

      // Insert successful refund record
      const refundQuery = `
        INSERT INTO refunds (payment_id, amount, status, reason, processed_at, created_at, updated_at)
        VALUES ($1, $2, 'completed', $3, NOW(), NOW(), NOW())
        RETURNING id, payment_id, amount, status, reason, processed_at
      `;
      
      const refund = await client.query(refundQuery, [
        request.paymentId, refundAmount, request.reason
      ]);

      // Update bill status if fully refunded
      if (totalRefunded + refundAmount >= payment.amount) {
        await client.query(
          'UPDATE bills SET payment_status = $1, updated_at = NOW() WHERE id = $2',
          [PaymentStatus.REFUNDED, payment.bill_id]
        );
      }

      return {
        id: refund.rows[0].id,
        paymentId: refund.rows[0].payment_id,
        amount: refund.rows[0].amount,
        status: 'completed',
        reason: refund.rows[0].reason,
        processedAt: refund.rows[0].processed_at
      };
    });
  }

  async getBillPayments(billId: string): Promise<PaymentResponse[]> {
    const query = `
      SELECT p.*, pm.name as payment_method_name
      FROM payments p
      JOIN payment_methods pm ON p.payment_method_id = pm.id
      WHERE p.bill_id = $1
      ORDER BY p.created_at DESC
    `;

    const result = await this.db.query(query, [billId]);
    
    return result.rows.map(row => ({
      id: row.id,
      billId: row.bill_id,
      paymentMethod: row.payment_method_name,
      amount: parseFloat(row.amount),
      status: row.status,
      transactionId: row.transaction_id,
      gatewayResponse: row.gateway_response,
      processedAt: row.processed_at,
      failureReason: row.failure_reason
    }));
  }

  private async getPaymentMethod(paymentMethodId: string, client: any): Promise<PaymentMethod> {
    const query = 'SELECT * FROM payment_methods WHERE id = $1';
    const result = await client.query(query, [paymentMethodId]);
    
    if (result.rows.length === 0) {
      throw new BillValidationError(`Payment method not found: ${paymentMethodId}`);
    }

    const row = result.rows[0];
    return {
      id: row.id,
      name: row.name,
      type: row.type,
      isActive: row.is_active,
      processingFee: row.processing_fee,
      gatewayConfig: row.gateway_config
    };
  }

  private async processPaymentGateway(
    paymentMethod: PaymentMethod,
    amount: number,
    request: PaymentRequest
  ): Promise<any> {
    // Simulate payment processing based on payment method type
    switch (paymentMethod.type) {
      case 'cash':
        return {
          transactionId: `CASH_${Date.now()}`,
          gatewayResponse: { method: 'cash', amount }
        };

      case 'card':
        // Simulate card payment processing
        if (Math.random() < 0.95) { // 95% success rate
          return {
            transactionId: `CARD_${Date.now()}`,
            gatewayResponse: { 
              method: 'card', 
              amount,
              last4: '****',
              authCode: Math.random().toString(36).substr(2, 9).toUpperCase()
            }
          };
        } else {
          throw new Error('Card payment declined');
        }

      case 'upi':
        // Simulate UPI payment processing
        if (Math.random() < 0.98) { // 98% success rate
          return {
            transactionId: `UPI_${Date.now()}`,
            gatewayResponse: { 
              method: 'upi', 
              amount,
              upiId: request.customerDetails?.email || 'customer@upi'
            }
          };
        } else {
          throw new Error('UPI payment failed');
        }

      case 'wallet':
        // Simulate wallet payment processing
        return {
          transactionId: `WALLET_${Date.now()}`,
          gatewayResponse: { method: 'wallet', amount }
        };

      case 'bank_transfer':
        // Simulate bank transfer processing
        return {
          transactionId: `BANK_${Date.now()}`,
          gatewayResponse: { method: 'bank_transfer', amount }
        };

      default:
        throw new Error(`Unsupported payment method: ${paymentMethod.type}`);
    }
  }

  private async processRefundGateway(payment: any, amount: number, reason: string): Promise<any> {
    // Simulate refund processing
    // In a real implementation, this would call the actual payment gateway APIs
    return {
      refundTransactionId: `REFUND_${Date.now()}`,
      originalTransactionId: payment.transaction_id,
      refundAmount: amount,
      reason
    };
  }

  private async insertPaymentRecord(
    client: any,
    request: PaymentRequest,
    paymentMethod: PaymentMethod,
    amount: number,
    status: PaymentStatus,
    transactionId?: string,
    gatewayResponse?: any,
    failureReason?: string
  ): Promise<PaymentResponse> {
    const query = `
      INSERT INTO payments (
        bill_id, payment_method_id, amount, status, transaction_id, 
        gateway_response, failure_reason, customer_details, metadata, 
        processed_at, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW(), NOW())
      RETURNING id, bill_id, amount, status, transaction_id, gateway_response, 
               failure_reason, processed_at
    `;

    const result = await client.query(query, [
      request.billId,
      request.paymentMethodId,
      amount,
      status,
      transactionId,
      JSON.stringify(gatewayResponse),
      failureReason,
      JSON.stringify(request.customerDetails),
      JSON.stringify(request.metadata),
      status === PaymentStatus.COMPLETED ? new Date() : null
    ]);

    return {
      id: result.rows[0].id,
      billId: result.rows[0].bill_id,
      paymentMethod: paymentMethod.name,
      amount: parseFloat(result.rows[0].amount),
      status: result.rows[0].status,
      transactionId: result.rows[0].transaction_id,
      gatewayResponse: result.rows[0].gateway_response,
      processedAt: result.rows[0].processed_at,
      failureReason: result.rows[0].failure_reason
    };
  }

  // Split Billing Methods
  async createSplitBill(billId: string, splits: BillSplit[]): Promise<{ splitBills: any[], originalBill: GeneratedBill }> {
    return await this.db.transaction(async (client) => {
      // Get original bill
      const originalBill = await this.getBillById(billId);
      
      if (originalBill.paymentStatus !== PaymentStatus.PENDING) {
        throw new BillValidationError('Cannot split bill that is not pending');
      }

      // Validate splits
      const totalSplitAmount = splits.reduce((sum, split) => sum + split.amount, 0);
      if (Math.abs(totalSplitAmount - originalBill.calculation.totalAmount) > 0.01) {
        throw new BillValidationError('Split amounts must equal the total bill amount');
      }

      // Validate that all items in splits exist in the original bill
      const billItemIds = new Set(originalBill.items.map(item => item.id));
      for (const split of splits) {
        for (const itemId of split.items) {
          if (!billItemIds.has(itemId)) {
            throw new BillValidationError(`Item ${itemId} not found in original bill`);
          }
        }
      }

      const splitBills = [];

      // Create split bills
      for (let i = 0; i < splits.length; i++) {
        const split = splits[i];
        
        // Get items for this split
        const splitItems = originalBill.items.filter(item => split.items.includes(item.id));
        
        if (splitItems.length === 0) {
          throw new BillValidationError(`Split ${i + 1} contains no valid items`);
        }

        // Calculate proportional discounts and taxes
        const itemsSubtotal = splitItems.reduce((sum, item) => sum + item.totalPrice, 0);
        const proportion = itemsSubtotal / originalBill.calculation.subtotal;
        
        const splitDiscount = originalBill.calculation.discountAmount * proportion;
        const splitServiceCharge = originalBill.calculation.serviceCharge * proportion;
        const splitTax = originalBill.calculation.totalTax * proportion;

        // Generate split bill number
        const splitBillNumber = `${originalBill.billNumber}-SPLIT-${i + 1}`;

        // Insert split bill record
        const splitBillQuery = `
          INSERT INTO bills (
            order_id, bill_number, subtotal, tax_amount, discount_amount, 
            service_charge, total_amount, payment_status, notes, 
            parent_bill_id, created_at, updated_at
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW(), NOW())
          RETURNING id, created_at, updated_at
        `;

        const splitBillResult = await client.query(splitBillQuery, [
          originalBill.orderId,
          splitBillNumber,
          itemsSubtotal,
          splitTax,
          splitDiscount,
          splitServiceCharge,
          split.amount,
          PaymentStatus.PENDING,
          `Split from bill ${originalBill.billNumber} for ${split.customerName || `Customer ${i + 1}`}`,
          billId
        ]);

        const splitBillId = splitBillResult.rows[0].id;

        // Insert split bill items
        for (const item of splitItems) {
          await client.query(`
            INSERT INTO bill_items (
              bill_id, menu_item_id, name, quantity, unit_price, total_price, special_instructions
            ) VALUES ($1, $2, $3, $4, $5, $6, $7)
          `, [
            splitBillId, item.menuItemId, item.name, item.quantity, 
            item.unitPrice, item.totalPrice, item.specialInstructions
          ]);
        }

        // Insert proportional taxes
        for (const tax of originalBill.calculation.taxBreakdown) {
          const splitTaxAmount = tax.amount * proportion;
          await client.query(`
            INSERT INTO bill_taxes (bill_id, name, rate, amount) 
            VALUES ($1, $2, $3, $4)
          `, [splitBillId, tax.name, tax.rate, splitTaxAmount]);
        }

        // Insert proportional discounts
        for (const discount of originalBill.discounts) {
          const splitDiscountAmount = discount.amount * proportion;
          await client.query(`
            INSERT INTO bill_discounts (
              bill_id, type, name, value, amount, code, conditions
            ) VALUES ($1, $2, $3, $4, $5, $6, $7)
          `, [
            splitBillId, discount.type, discount.name, discount.value, 
            splitDiscountAmount, discount.code, JSON.stringify(discount.conditions)
          ]);
        }

        // Insert split record
        await client.query(`
          INSERT INTO bill_splits (
            original_bill_id, split_bill_id, customer_id, customer_name, 
            amount, payment_method, created_at
          ) VALUES ($1, $2, $3, $4, $5, $6, NOW())
        `, [
          billId, splitBillId, split.customerId, split.customerName, 
          split.amount, split.paymentMethod
        ]);

        splitBills.push({
          id: splitBillId,
          billNumber: splitBillNumber,
          customerId: split.customerId,
          customerName: split.customerName,
          items: splitItems,
          amount: split.amount,
          paymentMethod: split.paymentMethod,
          createdAt: splitBillResult.rows[0].created_at
        });
      }

      // Mark original bill as split
      await client.query(
        'UPDATE bills SET payment_status = $1, notes = $2, updated_at = NOW() WHERE id = $3',
        [PaymentStatus.SPLIT, `Original bill split into ${splits.length} parts`, billId]
      );

      return {
        splitBills,
        originalBill: await this.getBillById(billId)
      };
    });
  }

  async getSplitBills(originalBillId: string): Promise<any[]> {
    const query = `
      SELECT bs.*, b.bill_number, b.total_amount, b.payment_status, 
             b.created_at, b.updated_at
      FROM bill_splits bs
      JOIN bills b ON bs.split_bill_id = b.id
      WHERE bs.original_bill_id = $1
      ORDER BY bs.created_at ASC
    `;

    const result = await this.db.query(query, [originalBillId]);
    
    return result.rows.map(row => ({
      id: row.split_bill_id,
      billNumber: row.bill_number,
      customerId: row.customer_id,
      customerName: row.customer_name,
      amount: parseFloat(row.total_amount),
      paymentMethod: row.payment_method,
      paymentStatus: row.payment_status,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    }));
  }

  async applyCouponDiscount(billId: string, couponCode: string): Promise<GeneratedBill> {
    return await this.db.transaction(async (client) => {
      // Get bill
      const bill = await this.getBillById(billId);
      
      if (bill.paymentStatus !== PaymentStatus.PENDING) {
        throw new BillValidationError('Cannot apply discount to non-pending bill');
      }

      // Get coupon details
      const couponQuery = `
        SELECT c.*, r.minimum_order_amount, r.maximum_discount_amount, 
               r.valid_from, r.valid_to, r.usage_limit, r.used_count
        FROM coupons c
        JOIN coupon_rules r ON c.id = r.coupon_id
        WHERE c.code = $1 AND c.is_active = true
      `;

      const couponResult = await client.query(couponQuery, [couponCode]);
      
      if (couponResult.rows.length === 0) {
        throw new BillValidationError('Invalid or inactive coupon code');
      }

      const coupon = couponResult.rows[0];

      // Validate coupon conditions
      const now = new Date();
      if (coupon.valid_from && new Date(coupon.valid_from) > now) {
        throw new BillValidationError('Coupon is not yet valid');
      }

      if (coupon.valid_to && new Date(coupon.valid_to) < now) {
        throw new BillValidationError('Coupon has expired');
      }

      if (coupon.usage_limit && coupon.used_count >= coupon.usage_limit) {
        throw new BillValidationError('Coupon usage limit exceeded');
      }

      if (coupon.minimum_order_amount && bill.calculation.subtotal < coupon.minimum_order_amount) {
        throw new BillValidationError(`Minimum order amount of ${coupon.minimum_order_amount} required`);
      }

      // Check if coupon already applied
      const existingDiscount = bill.discounts.find(d => d.code === couponCode);
      if (existingDiscount) {
        throw new BillValidationError('Coupon already applied to this bill');
      }

      // Calculate discount
      let discountAmount = 0;
      if (coupon.discount_type === 'percentage') {
        discountAmount = bill.calculation.subtotal * (coupon.discount_value / 100);
      } else {
        discountAmount = coupon.discount_value;
      }

      // Apply maximum discount limit
      if (coupon.maximum_discount_amount && discountAmount > coupon.maximum_discount_amount) {
        discountAmount = coupon.maximum_discount_amount;
      }

      // Create discount object
      const discount: Discount = {
        type: 'coupon',
        name: coupon.name,
        value: coupon.discount_value,
        amount: discountAmount,
        code: couponCode,
        conditions: {
          minimumAmount: coupon.minimum_order_amount,
          validUntil: coupon.valid_to ? new Date(coupon.valid_to) : undefined
        }
      };

      // Update bill with new discount
      const currentDiscounts = [...bill.discounts, discount];
      
      const updateRequest: UpdateBillRequest = {
        discounts: currentDiscounts
      };

      // Update usage count
      await client.query(
        'UPDATE coupon_rules SET used_count = used_count + 1 WHERE coupon_id = $1',
        [coupon.id]
      );

      return await this.updateBill(billId, updateRequest);
    });
  }

  async removeCouponDiscount(billId: string, couponCode: string): Promise<GeneratedBill> {
    return await this.db.transaction(async (client) => {
      // Get bill
      const bill = await this.getBillById(billId);
      
      if (bill.paymentStatus !== PaymentStatus.PENDING) {
        throw new BillValidationError('Cannot remove discount from non-pending bill');
      }

      // Find and remove the coupon discount
      const updatedDiscounts = bill.discounts.filter(d => d.code !== couponCode);
      
      if (updatedDiscounts.length === bill.discounts.length) {
        throw new BillValidationError('Coupon not found on this bill');
      }

      // Decrement usage count
      await client.query(`
        UPDATE coupon_rules 
        SET used_count = GREATEST(0, used_count - 1) 
        WHERE coupon_id = (
          SELECT id FROM coupons WHERE code = $1
        )
      `, [couponCode]);

      const updateRequest: UpdateBillRequest = {
        discounts: updatedDiscounts
      };

      return await this.updateBill(billId, updateRequest);
    });
  }
}