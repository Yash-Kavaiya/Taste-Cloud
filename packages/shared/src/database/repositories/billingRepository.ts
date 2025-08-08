import { BaseRepository } from '../baseRepository';
import { DatabaseConnection } from '../config';
import { Bill, Payment, PaymentStatus } from '../../types/database';

export interface CreateBillData {
  orderId: string;
  billNumber: string;
  subtotal: number;
  taxAmount: number;
  discountAmount?: number;
  serviceCharge?: number;
  totalAmount: number;
  paymentStatus?: PaymentStatus;
}

export interface UpdateBillData {
  subtotal?: number;
  taxAmount?: number;
  discountAmount?: number;
  serviceCharge?: number;
  totalAmount?: number;
  paymentStatus?: PaymentStatus;
}

export interface CreatePaymentData {
  billId: string;
  paymentMethod: string;
  amount: number;
  transactionId?: string;
  gatewayResponse?: Record<string, any>;
  status?: PaymentStatus;
  processedAt?: Date;
}

export interface UpdatePaymentData {
  transactionId?: string;
  gatewayResponse?: Record<string, any>;
  status?: PaymentStatus;
  processedAt?: Date;
}

export class BillRepository extends BaseRepository {
  constructor(db: DatabaseConnection) {
    super(db, 'bills');
  }

  async create(data: CreateBillData): Promise<Bill> {
    const billData = {
      order_id: data.orderId,
      bill_number: data.billNumber,
      subtotal: data.subtotal,
      tax_amount: data.taxAmount,
      discount_amount: data.discountAmount ?? 0,
      service_charge: data.serviceCharge ?? 0,
      total_amount: data.totalAmount,
      payment_status: data.paymentStatus ?? PaymentStatus.PENDING,
      created_at: new Date(),
      updated_at: new Date()
    };
    
    return super.create<Bill>(billData);
  }

  async update(id: string, data: UpdateBillData): Promise<Bill | null> {
    const updateData = {
      subtotal: data.subtotal,
      tax_amount: data.taxAmount,
      discount_amount: data.discountAmount,
      service_charge: data.serviceCharge,
      total_amount: data.totalAmount,
      payment_status: data.paymentStatus,
      updated_at: new Date()
    };
    
    return super.update<Bill>(id, updateData);
  }

  async findByOrder(orderId: string): Promise<Bill | null> {
    const query = 'SELECT * FROM bills WHERE order_id = $1';
    const result = await this.query<Bill>(query, [orderId]);
    return result.rows[0] || null;
  }

  async findByBillNumber(billNumber: string): Promise<Bill | null> {
    const query = 'SELECT * FROM bills WHERE bill_number = $1';
    const result = await this.query<Bill>(query, [billNumber]);
    return result.rows[0] || null;
  }

  async findByPaymentStatus(paymentStatus: PaymentStatus): Promise<Bill[]> {
    return this.findAll<Bill>({ payment_status: paymentStatus });
  }

  async updatePaymentStatus(id: string, status: PaymentStatus): Promise<Bill | null> {
    return this.update(id, { paymentStatus: status });
  }

  async getBillWithPayments(billId: string): Promise<{
    bill: Bill | null;
    payments: Payment[];
  }> {
    const billQuery = `
      SELECT b.*, o.order_number, o.table_id, t.table_number
      FROM bills b
      JOIN orders o ON b.order_id = o.id
      LEFT JOIN tables t ON o.table_id = t.id
      WHERE b.id = $1
    `;

    const paymentsQuery = `
      SELECT * FROM payments 
      WHERE bill_id = $1 
      ORDER BY created_at ASC
    `;

    const [billResult, paymentsResult] = await Promise.all([
      this.query<Bill>(billQuery, [billId]),
      this.query<Payment>(paymentsQuery, [billId])
    ]);

    return {
      bill: billResult.rows[0] || null,
      payments: paymentsResult.rows
    };
  }

  async generateBillNumber(): Promise<string> {
    const today = new Date().toISOString().split('T')[0].replace(/-/g, '');
    
    const query = `
      SELECT COUNT(*) as count 
      FROM bills 
      WHERE DATE(created_at) = CURRENT_DATE
    `;
    
    const result = await this.query(query);
    const dailyCount = parseInt(result.rows[0].count) + 1;
    
    return `BILL-${today}-${dailyCount.toString().padStart(4, '0')}`;
  }

  async getDailySalesReport(date: Date): Promise<{
    totalBills: number;
    totalRevenue: number;
    paidBills: number;
    pendingBills: number;
    averageBillAmount: number;
  }> {
    const query = `
      SELECT 
        COUNT(*) as total_bills,
        COALESCE(SUM(total_amount), 0) as total_revenue,
        COUNT(*) FILTER (WHERE payment_status = 'completed') as paid_bills,
        COUNT(*) FILTER (WHERE payment_status = 'pending') as pending_bills,
        COALESCE(AVG(total_amount), 0) as average_bill_amount
      FROM bills 
      WHERE DATE(created_at) = $1
    `;

    const result = await this.query(query, [date]);
    const row = result.rows[0];

    return {
      totalBills: parseInt(row.total_bills),
      totalRevenue: parseFloat(row.total_revenue),
      paidBills: parseInt(row.paid_bills),
      pendingBills: parseInt(row.pending_bills),
      averageBillAmount: parseFloat(row.average_bill_amount)
    };
  }
}

export class PaymentRepository extends BaseRepository {
  constructor(db: DatabaseConnection) {
    super(db, 'payments');
  }

  async create(data: CreatePaymentData): Promise<Payment> {
    const paymentData = {
      bill_id: data.billId,
      payment_method: data.paymentMethod,
      amount: data.amount,
      transaction_id: data.transactionId,
      gateway_response: data.gatewayResponse ? JSON.stringify(data.gatewayResponse) : null,
      status: data.status ?? PaymentStatus.PENDING,
      processed_at: data.processedAt,
      created_at: new Date()
    };
    
    return super.create<Payment>(paymentData);
  }

  async update(id: string, data: UpdatePaymentData): Promise<Payment | null> {
    const updateData = {
      transaction_id: data.transactionId,
      gateway_response: data.gatewayResponse ? JSON.stringify(data.gatewayResponse) : undefined,
      status: data.status,
      processed_at: data.processedAt
    };
    
    return super.update<Payment>(id, updateData);
  }

  async findByBill(billId: string): Promise<Payment[]> {
    return this.findAll<Payment>({ bill_id: billId });
  }

  async findByTransactionId(transactionId: string): Promise<Payment | null> {
    const query = 'SELECT * FROM payments WHERE transaction_id = $1';
    const result = await this.query<Payment>(query, [transactionId]);
    return result.rows[0] || null;
  }

  async findByPaymentMethod(paymentMethod: string): Promise<Payment[]> {
    return this.findAll<Payment>({ payment_method: paymentMethod });
  }

  async updateStatus(id: string, status: PaymentStatus, processedAt?: Date): Promise<Payment | null> {
    return this.update(id, { 
      status, 
      processedAt: processedAt || new Date() 
    });
  }

  async getTotalPaidAmount(billId: string): Promise<number> {
    const query = `
      SELECT COALESCE(SUM(amount), 0) as total_paid
      FROM payments 
      WHERE bill_id = $1 AND status = 'completed'
    `;
    
    const result = await this.query(query, [billId]);
    return parseFloat(result.rows[0].total_paid);
  }

  async getPaymentMethodStats(dateFrom?: Date, dateTo?: Date): Promise<Array<{
    paymentMethod: string;
    count: number;
    totalAmount: number;
  }>> {
    let query = `
      SELECT 
        payment_method,
        COUNT(*) as count,
        COALESCE(SUM(amount), 0) as total_amount
      FROM payments 
      WHERE status = 'completed'
    `;

    const params: any[] = [];
    let paramIndex = 1;

    if (dateFrom) {
      query += ` AND created_at >= $${paramIndex}`;
      params.push(dateFrom);
      paramIndex++;
    }

    if (dateTo) {
      query += ` AND created_at <= $${paramIndex}`;
      params.push(dateTo);
      paramIndex++;
    }

    query += ' GROUP BY payment_method ORDER BY total_amount DESC';

    const result = await this.query(query, params);
    
    return result.rows.map(row => ({
      paymentMethod: row.payment_method,
      count: parseInt(row.count),
      totalAmount: parseFloat(row.total_amount)
    }));
  }
}