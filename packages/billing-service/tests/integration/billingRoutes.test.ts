import request from 'supertest';
import express from 'express';
import { billingRoutes } from '../../src/routes/billingRoutes';
import { errorHandler } from '../../src/middleware/errorHandler';
import { DatabaseConnection, PaymentStatus } from '@restaurant/shared';

// Mock the database connection
jest.mock('@restaurant/shared');

describe('Billing Routes Integration Tests', () => {
  let app: express.Application;
  let mockDb: jest.Mocked<DatabaseConnection>;

  beforeEach(() => {
    app = express();
    app.use(express.json());
    app.use('/api/billing', billingRoutes);
    app.use(errorHandler);

    mockDb = new DatabaseConnection() as jest.Mocked<DatabaseConnection>;
  });

  describe('POST /api/billing/bills', () => {
    const validBillRequest = {
      orderId: '123e4567-e89b-12d3-a456-426614174000',
      restaurantId: '123e4567-e89b-12d3-a456-426614174001',
      customerId: '123e4567-e89b-12d3-a456-426614174002',
      discounts: [],
      serviceChargeRate: 10,
      notes: 'Test bill'
    };

    it('should create a bill successfully', async () => {
      const mockOrderData = [
        {
          id: validBillRequest.orderId,
          restaurant_id: validBillRequest.restaurantId,
          item_id: 'item1',
          menu_item_id: 'menu1',
          quantity: 2,
          unit_price: '15.50',
          item_name: 'Test Item',
          special_instructions: null
        }
      ];

      const mockTaxConfig = {
        tax_rate: 18,
        currency: 'INR',
        taxes: [{ name: 'GST', rate: 18, isInclusive: false }],
        service_charge_rate: 10,
        rounding_method: 'round'
      };

      const mockBillResult = {
        rows: [{
          id: 'bill123',
          created_at: new Date(),
          updated_at: new Date()
        }]
      };

      const mockClient = {
        query: jest.fn()
          .mockResolvedValueOnce({ rows: mockOrderData }) // Order query
          .mockResolvedValueOnce({ rows: [] }) // Existing bill check
          .mockResolvedValueOnce({ rows: [mockTaxConfig] }) // Tax config
          .mockResolvedValueOnce({ rows: [{ count: '0' }] }) // Bill count
          .mockResolvedValueOnce(mockBillResult) // Bill insert
          .mockResolvedValue({ rows: [] }) // Other queries
      };

      mockDb.transaction.mockImplementation(async (callback) => {
        return await callback(mockClient);
      });

      const response = await request(app)
        .post('/api/billing/bills')
        .send(validBillRequest)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
      expect(response.body.data.orderId).toBe(validBillRequest.orderId);
      expect(response.body.data.paymentStatus).toBe(PaymentStatus.PENDING);
    });

    it('should return 400 for invalid bill data', async () => {
      const invalidRequest = {
        ...validBillRequest,
        orderId: '' // Invalid order ID
      };

      const response = await request(app)
        .post('/api/billing/bills')
        .send(invalidRequest)
        .expect(400);

      expect(response.body.error).toBeDefined();
      expect(response.body.error.code).toBe('BILL_VALIDATION_ERROR');
    });

    it('should return 400 for missing required fields', async () => {
      const incompleteRequest = {
        orderId: validBillRequest.orderId
        // Missing restaurantId
      };

      const response = await request(app)
        .post('/api/billing/bills')
        .send(incompleteRequest)
        .expect(400);

      expect(response.body.error).toBeDefined();
      expect(response.body.error.code).toBe('BILL_VALIDATION_ERROR');
    });
  });

  describe('GET /api/billing/bills/:billId', () => {
    const billId = '123e4567-e89b-12d3-a456-426614174000';

    it('should return bill when found', async () => {
      const mockBillData = [
        {
          id: billId,
          bill_number: 'BILL-20240101-0001',
          order_id: 'order123',
          restaurant_id: 'restaurant123',
          customer_id: 'customer123',
          subtotal: '100.00',
          tax_amount: '18.00',
          discount_amount: '0.00',
          service_charge: '10.00',
          total_amount: '128.00',
          payment_status: PaymentStatus.PENDING,
          notes: 'Test bill',
          created_at: new Date(),
          updated_at: new Date(),
          item_id: 'item1',
          menu_item_id: 'menu1',
          item_name: 'Test Item',
          quantity: 2,
          unit_price: '50.00',
          total_price: '100.00',
          special_instructions: null,
          discount_id: null,
          tax_name: 'GST',
          tax_rate: '18.00',
          tax_amount_breakdown: '18.00'
        }
      ];

      mockDb.query.mockResolvedValue({ rows: mockBillData });

      const response = await request(app)
        .get(`/api/billing/bills/${billId}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
      expect(response.body.data.id).toBe(billId);
      expect(response.body.data.billNumber).toBe('BILL-20240101-0001');
    });

    it('should return 404 when bill not found', async () => {
      mockDb.query.mockResolvedValue({ rows: [] });

      const response = await request(app)
        .get(`/api/billing/bills/${billId}`)
        .expect(404);

      expect(response.body.error).toBeDefined();
      expect(response.body.error.code).toBe('BILL_NOT_FOUND');
    });

    it('should return 400 for invalid bill ID format', async () => {
      const invalidBillId = 'invalid-id';

      const response = await request(app)
        .get(`/api/billing/bills/${invalidBillId}`)
        .expect(400);

      expect(response.body.error).toBeDefined();
      expect(response.body.error.code).toBe('BILL_VALIDATION_ERROR');
    });
  });

  describe('PUT /api/billing/bills/:billId', () => {
    const billId = '123e4567-e89b-12d3-a456-426614174000';

    it('should update bill successfully', async () => {
      const updateData = {
        discounts: [{
          type: 'percentage',
          name: 'Early Bird Discount',
          value: 10,
          amount: 10
        }],
        notes: 'Updated notes'
      };

      // Mock existing bill
      const mockExistingBill = {
        id: billId,
        billNumber: 'BILL-20240101-0001',
        orderId: 'order123',
        restaurantId: 'restaurant123',
        items: [{
          id: 'item1',
          menuItemId: 'menu1',
          name: 'Test Item',
          quantity: 2,
          unitPrice: 50,
          totalPrice: 100
        }],
        calculation: {
          subtotal: 100,
          taxBreakdown: [{ name: 'GST', rate: 18, amount: 18 }],
          totalTax: 18,
          discountAmount: 0,
          serviceCharge: 10,
          totalAmount: 128
        },
        discounts: [],
        paymentStatus: PaymentStatus.PENDING,
        notes: 'Original notes',
        createdAt: new Date(),
        updatedAt: new Date()
      };

      const mockTaxConfig = {
        restaurantId: 'restaurant123',
        taxes: [{ name: 'GST', rate: 18, isInclusive: false }],
        serviceChargeRate: 10,
        currency: 'INR',
        roundingMethod: 'round'
      };

      const mockClient = {
        query: jest.fn()
          .mockResolvedValueOnce({ rows: [mockTaxConfig] }) // Tax config
          .mockResolvedValue({ rows: [] }) // Other queries
      };

      mockDb.query
        .mockResolvedValueOnce({ rows: [mockExistingBill] }) // First getBillById call
        .mockResolvedValueOnce({ rows: [{ ...mockExistingBill, ...updateData }] }); // Second getBillById call

      mockDb.transaction.mockImplementation(async (callback) => {
        return await callback(mockClient);
      });

      const response = await request(app)
        .put(`/api/billing/bills/${billId}`)
        .send(updateData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
    });

    it('should return 400 for invalid bill ID format', async () => {
      const invalidBillId = 'invalid-id';
      const updateData = { notes: 'Updated notes' };

      const response = await request(app)
        .put(`/api/billing/bills/${invalidBillId}`)
        .send(updateData)
        .expect(400);

      expect(response.body.error).toBeDefined();
      expect(response.body.error.code).toBe('BILL_VALIDATION_ERROR');
    });
  });

  describe('GET /api/billing/orders/:orderId/bill', () => {
    const orderId = '123e4567-e89b-12d3-a456-426614174000';

    it('should return bill for order when found', async () => {
      const mockBillData = [
        {
          id: 'bill123',
          bill_number: 'BILL-20240101-0001',
          order_id: orderId,
          restaurant_id: 'restaurant123',
          customer_id: 'customer123',
          subtotal: '100.00',
          tax_amount: '18.00',
          discount_amount: '0.00',
          service_charge: '10.00',
          total_amount: '128.00',
          payment_status: PaymentStatus.PENDING,
          notes: 'Test bill',
          created_at: new Date(),
          updated_at: new Date(),
          item_id: 'item1',
          menu_item_id: 'menu1',
          item_name: 'Test Item',
          quantity: 2,
          unit_price: '50.00',
          total_price: '100.00',
          special_instructions: null,
          discount_id: null,
          tax_name: 'GST',
          tax_rate: '18.00',
          tax_amount_breakdown: '18.00'
        }
      ];

      mockDb.query
        .mockResolvedValueOnce({ rows: [{ id: 'bill123' }] }) // Bill lookup by order ID
        .mockResolvedValueOnce({ rows: mockBillData }); // Full bill data

      const response = await request(app)
        .get(`/api/billing/orders/${orderId}/bill`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
      expect(response.body.data.orderId).toBe(orderId);
    });

    it('should return null when no bill found for order', async () => {
      mockDb.query.mockResolvedValue({ rows: [] });

      const response = await request(app)
        .get(`/api/billing/orders/${orderId}/bill`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeNull();
    });

    it('should return 400 for invalid order ID format', async () => {
      const invalidOrderId = 'invalid-id';

      const response = await request(app)
        .get(`/api/billing/orders/${invalidOrderId}/bill`)
        .expect(400);

      expect(response.body.error).toBeDefined();
      expect(response.body.error.code).toBe('BILL_VALIDATION_ERROR');
    });
  });

  describe('GET /api/billing/restaurants/:restaurantId/bills', () => {
    const restaurantId = '123e4567-e89b-12d3-a456-426614174000';

    it('should return paginated bills for restaurant', async () => {
      const mockBills = [
        {
          id: 'bill1',
          bill_number: 'BILL-20240101-0001',
          order_id: 'order1',
          total_amount: '128.00',
          payment_status: PaymentStatus.PENDING,
          created_at: new Date(),
          updated_at: new Date(),
          table_id: 'table1',
          order_number: 'ORD-001'
        },
        {
          id: 'bill2',
          bill_number: 'BILL-20240101-0002',
          order_id: 'order2',
          total_amount: '256.00',
          payment_status: PaymentStatus.COMPLETED,
          created_at: new Date(),
          updated_at: new Date(),
          table_id: 'table2',
          order_number: 'ORD-002'
        }
      ];

      mockDb.query
        .mockResolvedValueOnce({ rows: mockBills }) // Bills query
        .mockResolvedValueOnce({ rows: [{ total: '2' }] }); // Count query

      const response = await request(app)
        .get(`/api/billing/restaurants/${restaurantId}/bills`)
        .query({ page: '1', limit: '10' })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
      expect(response.body.data.bills).toHaveLength(2);
      expect(response.body.data.pagination).toBeDefined();
      expect(response.body.data.pagination.total).toBe(2);
    });

    it('should filter bills by status', async () => {
      const mockBills = [
        {
          id: 'bill1',
          bill_number: 'BILL-20240101-0001',
          order_id: 'order1',
          total_amount: '128.00',
          payment_status: PaymentStatus.COMPLETED,
          created_at: new Date(),
          updated_at: new Date(),
          table_id: 'table1',
          order_number: 'ORD-001'
        }
      ];

      mockDb.query
        .mockResolvedValueOnce({ rows: mockBills }) // Bills query
        .mockResolvedValueOnce({ rows: [{ total: '1' }] }); // Count query

      const response = await request(app)
        .get(`/api/billing/restaurants/${restaurantId}/bills`)
        .query({ status: PaymentStatus.COMPLETED })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.bills).toHaveLength(1);
      expect(response.body.data.bills[0].payment_status).toBe(PaymentStatus.COMPLETED);
    });

    it('should return 400 for invalid restaurant ID format', async () => {
      const invalidRestaurantId = 'invalid-id';

      const response = await request(app)
        .get(`/api/billing/restaurants/${invalidRestaurantId}/bills`)
        .expect(400);

      expect(response.body.error).toBeDefined();
      expect(response.body.error.code).toBe('BILL_VALIDATION_ERROR');
    });
  });
});