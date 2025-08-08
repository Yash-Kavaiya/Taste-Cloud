import { BillingService } from '../../src/services/billingService';
import { DatabaseConnection, PaymentStatus } from '@restaurant/shared';
import { 
  BillNotFoundError, 
  BillValidationError
} from '../../src/middleware/errorHandler';
import { CreateBillRequest } from '../../src/types/billing';

describe('BillingService', () => {
  let billingService: BillingService;
  let mockDb: jest.Mocked<DatabaseConnection>;

  beforeEach(() => {
    mockDb = {
      connect: jest.fn(),
      disconnect: jest.fn(),
      query: jest.fn(),
      transaction: jest.fn(),
      healthCheck: jest.fn()
    } as any;

    billingService = new BillingService(mockDb);
  });

  describe('createBill', () => {
    const validBillRequest: CreateBillRequest = {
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

      const result = await billingService.createBill(validBillRequest);

      expect(result).toBeDefined();
      expect(result.orderId).toBe(validBillRequest.orderId);
      expect(result.restaurantId).toBe(validBillRequest.restaurantId);
      expect(result.paymentStatus).toBe(PaymentStatus.PENDING);
      expect(mockDb.transaction).toHaveBeenCalled();
    });

    it('should throw validation error for invalid order ID', async () => {
      const invalidRequest = {
        ...validBillRequest,
        orderId: ''
      };

      await expect(billingService.createBill(invalidRequest))
        .rejects
        .toThrow(BillValidationError);
    });

    it('should throw validation error for invalid restaurant ID', async () => {
      const invalidRequest = {
        ...validBillRequest,
        restaurantId: ''
      };

      await expect(billingService.createBill(invalidRequest))
        .rejects
        .toThrow(BillValidationError);
    });

    it('should throw error if order not found', async () => {
      const mockClient = {
        query: jest.fn().mockResolvedValueOnce({ rows: [] })
      };

      mockDb.transaction.mockImplementation(async (callback) => {
        return await callback(mockClient);
      });

      await expect(billingService.createBill(validBillRequest))
        .rejects
        .toThrow(BillValidationError);
    });

    it('should throw error if bill already exists for order', async () => {
      const mockOrderData = [
        {
          id: validBillRequest.orderId,
          restaurant_id: validBillRequest.restaurantId,
          item_id: 'item1',
          menu_item_id: 'menu1',
          quantity: 2,
          unit_price: '15.50',
          item_name: 'Test Item'
        }
      ];

      const mockClient = {
        query: jest.fn()
          .mockResolvedValueOnce({ rows: mockOrderData }) // Order query
          .mockResolvedValueOnce({ rows: [{ id: 'existing-bill' }] }) // Existing bill check
      };

      mockDb.transaction.mockImplementation(async (callback) => {
        return await callback(mockClient);
      });

      await expect(billingService.createBill(validBillRequest))
        .rejects
        .toThrow(BillValidationError);
    });
  });

  describe('getBillById', () => {
    it('should return bill when found', async () => {
      const billId = '123e4567-e89b-12d3-a456-426614174000';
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
          tax_breakdown_amount: '18.00'
        }
      ];

      mockDb.query.mockResolvedValue({ rows: mockBillData });

      const result = await billingService.getBillById(billId);

      expect(result).toBeDefined();
      expect(result.id).toBe(billId);
      expect(result.billNumber).toBe('BILL-20240101-0001');
      expect(result.items).toHaveLength(1);
      expect(result.calculation.totalAmount).toBe(128.00);
    });

    it('should throw BillNotFoundError when bill not found', async () => {
      const billId = '123e4567-e89b-12d3-a456-426614174000';
      mockDb.query.mockResolvedValue({ rows: [] });

      await expect(billingService.getBillById(billId))
        .rejects
        .toThrow(BillNotFoundError);
    });
  });

  describe('updateBill', () => {
    it('should update bill successfully', async () => {
      const billId = '123e4567-e89b-12d3-a456-426614174000';
      const updateData = {
        discounts: [{
          type: 'percentage' as const,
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

      // Mock getBillById
      jest.spyOn(billingService, 'getBillById')
        .mockResolvedValueOnce(mockExistingBill)
        .mockResolvedValueOnce({
          ...mockExistingBill,
          discounts: updateData.discounts,
          notes: updateData.notes
        });

      const mockTaxConfig = {
        restaurantId: 'restaurant123',
        taxes: [{ name: 'GST', rate: 18, isInclusive: false }],
        serviceChargeRate: 10,
        currency: 'INR',
        roundingMethod: 'round' as const
      };

      const mockClient = {
        query: jest.fn()
          .mockResolvedValueOnce({ rows: [mockTaxConfig] }) // Tax config
          .mockResolvedValue({ rows: [] }) // Other queries
      };

      mockDb.transaction.mockImplementation(async (callback) => {
        return await callback(mockClient);
      });

      const result = await billingService.updateBill(billId, updateData);

      expect(result).toBeDefined();
      expect(result.discounts).toEqual(updateData.discounts);
      expect(result.notes).toBe(updateData.notes);
    });

    it('should throw error when trying to update paid bill', async () => {
      const billId = '123e4567-e89b-12d3-a456-426614174000';
      const updateData = { notes: 'Updated notes' };

      const mockPaidBill = {
        id: billId,
        paymentStatus: PaymentStatus.COMPLETED,
        // ... other properties
      } as any;

      jest.spyOn(billingService, 'getBillById').mockResolvedValue(mockPaidBill);

      await expect(billingService.updateBill(billId, updateData))
        .rejects
        .toThrow(BillValidationError);
    });
  });

  describe('Bill calculation', () => {
    it('should calculate bill totals correctly with tax and service charge', () => {
      const items = [
        {
          id: 'item1',
          menuItemId: 'menu1',
          name: 'Test Item 1',
          quantity: 2,
          unitPrice: 50,
          totalPrice: 100
        },
        {
          id: 'item2',
          menuItemId: 'menu2',
          name: 'Test Item 2',
          quantity: 1,
          unitPrice: 30,
          totalPrice: 30
        }
      ];

      const taxConfig = {
        restaurantId: 'restaurant123',
        taxes: [{ name: 'GST', rate: 18, isInclusive: false }],
        serviceChargeRate: 10,
        currency: 'INR',
        roundingMethod: 'round' as const
      };

      const discounts = [{
        type: 'percentage' as const,
        name: 'Discount',
        value: 10,
        amount: 13 // 10% of 130
      }];

      // Access private method for testing
      const calculation = (billingService as any).calculateBillTotals(
        items, 
        taxConfig, 
        discounts
      );

      expect(calculation.subtotal).toBe(130); // 100 + 30
      expect(calculation.discountAmount).toBe(13); // 10% of 130
      expect(calculation.serviceCharge).toBe(11.7); // 10% of (130 - 13)
      expect(calculation.totalTax).toBe(23.13); // 18% of (117 + 11.7)
      expect(calculation.totalAmount).toBe(151.83); // 117 + 11.7 + 23.13
    });

    it('should handle fixed amount discounts', () => {
      const items = [{
        id: 'item1',
        menuItemId: 'menu1',
        name: 'Test Item',
        quantity: 1,
        unitPrice: 100,
        totalPrice: 100
      }];

      const taxConfig = {
        restaurantId: 'restaurant123',
        taxes: [{ name: 'GST', rate: 18, isInclusive: false }],
        serviceChargeRate: 10,
        currency: 'INR',
        roundingMethod: 'round' as const
      };

      const discounts = [{
        type: 'fixed' as const,
        name: 'Fixed Discount',
        value: 20,
        amount: 20
      }];

      const calculation = (billingService as any).calculateBillTotals(
        items, 
        taxConfig, 
        discounts
      );

      expect(calculation.subtotal).toBe(100);
      expect(calculation.discountAmount).toBe(20);
      expect(calculation.serviceCharge).toBe(8); // 10% of (100 - 20)
      expect(calculation.totalTax).toBe(15.84); // 18% of (80 + 8)
      expect(calculation.totalAmount).toBe(103.84); // 80 + 8 + 15.84
    });
  });
});