import { OrderService, CreateOrderRequest } from '../../src/services/orderService';
import { OrderStatus } from '@restaurant/shared';
import { OrderValidationError, OrderNotFoundError, OrderStatusError } from '../../src/middleware/errorHandler';

// Mock the repositories
jest.mock('@restaurant/shared');

describe('OrderService', () => {
  let orderService: OrderService;
  let mockDb: any;
  let mockOrderRepository: any;
  let mockOrderItemRepository: any;
  let mockMenuItemRepository: any;

  beforeEach(() => {
    const { DatabaseConnection, OrderRepository, OrderItemRepository, MenuItemRepository } = require('@restaurant/shared');
    
    mockDb = new DatabaseConnection({} as any);
    
    mockOrderRepository = {
      create: jest.fn(),
      findById: jest.fn(),
      update: jest.fn(),
      findByRestaurant: jest.fn(),
      getOrderWithItems: jest.fn(),
      generateOrderNumber: jest.fn(),
      findAll: jest.fn()
    };

    mockOrderItemRepository = {
      create: jest.fn(),
      bulkCreateItems: jest.fn(),
      findByOrder: jest.fn(),
      updateQuantity: jest.fn(),
      delete: jest.fn(),
      findById: jest.fn()
    };

    mockMenuItemRepository = {
      findById: jest.fn()
    };

    // Mock the repository constructors
    OrderRepository.mockImplementation(() => mockOrderRepository);
    OrderItemRepository.mockImplementation(() => mockOrderItemRepository);
    MenuItemRepository.mockImplementation(() => mockMenuItemRepository);

    orderService = new OrderService(mockDb);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('createOrder', () => {
    const mockMenuItem = {
      id: 'menu-item-1',
      restaurantId: 'restaurant-1',
      name: 'Test Item',
      price: 10.99,
      isAvailable: true,
      preparationTime: 15,
      categoryId: 'category-1',
      description: 'Test description',
      imageUrl: null,
      nutritionalInfo: null,
      allergenInfo: null,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    const mockOrder = {
      id: 'order-1',
      restaurantId: 'restaurant-1',
      tableId: 'table-1',
      customerId: null,
      staffId: 'staff-1',
      orderNumber: 'ORD-20240101-0001',
      status: OrderStatus.PENDING,
      totalAmount: null,
      specialInstructions: null,
      estimatedCompletionTime: new Date(),
      completedAt: null,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    const mockOrderItem = {
      id: 'order-item-1',
      orderId: 'order-1',
      menuItemId: 'menu-item-1',
      quantity: 2,
      unitPrice: 10.99,
      specialInstructions: null,
      createdAt: new Date()
    };

    const validOrderRequest: CreateOrderRequest = {
      restaurantId: 'restaurant-1',
      tableId: 'table-1',
      staffId: 'staff-1',
      items: [
        {
          menuItemId: 'menu-item-1',
          quantity: 2,
          specialInstructions: 'No onions'
        }
      ],
      specialInstructions: 'Rush order'
    };

    it('should create an order successfully', async () => {
      // Setup mocks
      mockMenuItemRepository.findById.mockResolvedValue(mockMenuItem);
      mockOrderRepository.generateOrderNumber.mockResolvedValue('ORD-20240101-0001');
      mockOrderRepository.create.mockResolvedValue(mockOrder);
      mockOrderItemRepository.bulkCreateItems.mockResolvedValue([mockOrderItem]);
      mockOrderRepository.update.mockResolvedValue({ ...mockOrder, totalAmount: 21.98 });
      mockOrderRepository.findById.mockResolvedValue({ ...mockOrder, totalAmount: 21.98 });

      const result = await orderService.createOrder(validOrderRequest);

      expect(result.order).toBeDefined();
      expect(result.items).toHaveLength(1);
      expect(mockMenuItemRepository.findById).toHaveBeenCalledWith('menu-item-1');
      expect(mockOrderRepository.create).toHaveBeenCalled();
      expect(mockOrderItemRepository.bulkCreateItems).toHaveBeenCalled();
      expect(mockOrderRepository.update).toHaveBeenCalledWith('order-1', { totalAmount: 21.98 });
    });

    it('should throw validation error for invalid order data', async () => {
      const invalidRequest = {
        ...validOrderRequest,
        restaurantId: '', // Invalid
        items: [] // Invalid
      };

      await expect(orderService.createOrder(invalidRequest)).rejects.toThrow(OrderValidationError);
    });

    it('should throw validation error for unavailable menu item', async () => {
      mockMenuItemRepository.findById.mockResolvedValue({
        ...mockMenuItem,
        isAvailable: false
      });

      await expect(orderService.createOrder(validOrderRequest)).rejects.toThrow(OrderValidationError);
      expect(mockMenuItemRepository.findById).toHaveBeenCalledWith('menu-item-1');
    });

    it('should throw validation error for non-existent menu item', async () => {
      mockMenuItemRepository.findById.mockResolvedValue(null);

      await expect(orderService.createOrder(validOrderRequest)).rejects.toThrow(OrderValidationError);
    });

    it('should calculate estimated completion time correctly', async () => {
      mockMenuItemRepository.findById.mockResolvedValue(mockMenuItem);
      mockOrderRepository.generateOrderNumber.mockResolvedValue('ORD-20240101-0001');
      mockOrderRepository.create.mockResolvedValue(mockOrder);
      mockOrderItemRepository.bulkCreateItems.mockResolvedValue([mockOrderItem]);
      mockOrderRepository.update.mockResolvedValue({ ...mockOrder, totalAmount: 21.98 });
      mockOrderRepository.findById.mockResolvedValue({ ...mockOrder, totalAmount: 21.98 });

      await orderService.createOrder(validOrderRequest);

      const createCall = mockOrderRepository.create.mock.calls[0][0];
      expect(createCall.estimatedCompletionTime).toBeDefined();
      expect(createCall.estimatedCompletionTime).toBeInstanceOf(Date);
    });
  });

  describe('getOrder', () => {
    it('should return order with items', async () => {
      const mockResult = {
        order: {
          id: 'order-1',
          restaurantId: 'restaurant-1',
          status: OrderStatus.PENDING
        },
        items: [
          {
            id: 'item-1',
            orderId: 'order-1',
            quantity: 2
          }
        ]
      };

      mockOrderRepository.getOrderWithItems.mockResolvedValue(mockResult);

      const result = await orderService.getOrder('order-1');

      expect(result).toEqual(mockResult);
      expect(mockOrderRepository.getOrderWithItems).toHaveBeenCalledWith('order-1');
    });

    it('should throw OrderNotFoundError for non-existent order', async () => {
      mockOrderRepository.getOrderWithItems.mockResolvedValue({
        order: null,
        items: []
      });

      await expect(orderService.getOrder('non-existent')).rejects.toThrow(OrderNotFoundError);
    });
  });

  describe('updateOrderStatus', () => {
    const mockOrder = {
      id: 'order-1',
      restaurantId: 'restaurant-1',
      tableId: null,
      customerId: null,
      staffId: 'staff-1',
      orderNumber: 'ORD-20240101-0001',
      status: OrderStatus.PENDING,
      totalAmount: 21.98,
      specialInstructions: null,
      estimatedCompletionTime: new Date(),
      completedAt: null,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    it('should update order status successfully', async () => {
      mockOrderRepository.findById.mockResolvedValue(mockOrder);
      mockOrderRepository.update.mockResolvedValue({
        ...mockOrder,
        status: OrderStatus.PREPARING
      });

      const result = await orderService.updateOrderStatus('order-1', OrderStatus.PREPARING);

      expect(result.status).toBe(OrderStatus.PREPARING);
      expect(mockOrderRepository.update).toHaveBeenCalledWith('order-1', {
        status: OrderStatus.PREPARING
      });
    });

    it('should throw error for invalid status transition', async () => {
      mockOrderRepository.findById.mockResolvedValue({
        ...mockOrder,
        status: OrderStatus.SERVED
      });

      await expect(
        orderService.updateOrderStatus('order-1', OrderStatus.PENDING)
      ).rejects.toThrow(OrderStatusError);
    });

    it('should set completion time when marking as served', async () => {
      mockOrderRepository.findById.mockResolvedValue({
        ...mockOrder,
        status: OrderStatus.READY
      });
      mockOrderRepository.update.mockResolvedValue({
        ...mockOrder,
        status: OrderStatus.SERVED,
        completedAt: new Date()
      });

      await orderService.updateOrderStatus('order-1', OrderStatus.SERVED);

      const updateCall = mockOrderRepository.update.mock.calls[0][1];
      expect(updateCall.completedAt).toBeDefined();
    });
  });

  describe('cancelOrder', () => {
    const mockOrder = {
      id: 'order-1',
      restaurantId: 'restaurant-1',
      tableId: null,
      customerId: null,
      staffId: 'staff-1',
      orderNumber: 'ORD-20240101-0001',
      status: OrderStatus.PENDING,
      totalAmount: 21.98,
      specialInstructions: null,
      estimatedCompletionTime: new Date(),
      completedAt: null,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    it('should cancel pending order successfully', async () => {
      mockOrderRepository.findById.mockResolvedValue(mockOrder);
      mockOrderRepository.update.mockResolvedValue({
        ...mockOrder,
        status: OrderStatus.CANCELLED
      });

      const result = await orderService.cancelOrder('order-1', 'Customer request');

      expect(result.status).toBe(OrderStatus.CANCELLED);
      expect(mockOrderRepository.update).toHaveBeenCalledWith('order-1', {
        status: OrderStatus.CANCELLED,
        specialInstructions: 'Cancellation reason: Customer request'
      });
    });

    it('should not allow cancellation of served order', async () => {
      mockOrderRepository.findById.mockResolvedValue({
        ...mockOrder,
        status: OrderStatus.SERVED
      });

      await expect(
        orderService.cancelOrder('order-1', 'Too late')
      ).rejects.toThrow(OrderStatusError);
    });
  });

  describe('addItemToOrder', () => {
    const mockOrder = {
      id: 'order-1',
      restaurantId: 'restaurant-1',
      tableId: null,
      customerId: null,
      staffId: 'staff-1',
      orderNumber: 'ORD-20240101-0001',
      status: OrderStatus.PENDING,
      totalAmount: 21.98,
      specialInstructions: null,
      estimatedCompletionTime: new Date(),
      completedAt: null,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    const mockMenuItem = {
      id: 'menu-item-2',
      restaurantId: 'restaurant-1',
      name: 'New Item',
      price: 15.99,
      isAvailable: true,
      preparationTime: 20,
      categoryId: 'category-1',
      description: 'New item description',
      imageUrl: null,
      nutritionalInfo: null,
      allergenInfo: null,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    const mockOrderItem = {
      id: 'order-item-2',
      orderId: 'order-1',
      menuItemId: 'menu-item-2',
      quantity: 1,
      unitPrice: 15.99,
      specialInstructions: null,
      createdAt: new Date()
    };

    it('should add item to order successfully', async () => {
      mockOrderRepository.findById.mockResolvedValue(mockOrder);
      mockMenuItemRepository.findById.mockResolvedValue(mockMenuItem);
      mockOrderItemRepository.create.mockResolvedValue(mockOrderItem);
      mockOrderItemRepository.findByOrder.mockResolvedValue([mockOrderItem]);
      mockOrderRepository.update.mockResolvedValue(mockOrder);

      const result = await orderService.addItemToOrder('order-1', {
        menuItemId: 'menu-item-2',
        quantity: 1
      });

      expect(result).toEqual(mockOrderItem);
      expect(mockOrderItemRepository.create).toHaveBeenCalled();
      expect(mockOrderRepository.update).toHaveBeenCalledWith('order-1', { totalAmount: 15.99 });
    });

    it('should not allow adding items to served order', async () => {
      mockOrderRepository.findById.mockResolvedValue({
        ...mockOrder,
        status: OrderStatus.SERVED
      });

      await expect(
        orderService.addItemToOrder('order-1', {
          menuItemId: 'menu-item-2',
          quantity: 1
        })
      ).rejects.toThrow(OrderStatusError);
    });
  });

  describe('removeItemFromOrder', () => {
    const mockOrder = {
      id: 'order-1',
      restaurantId: 'restaurant-1',
      tableId: null,
      customerId: null,
      staffId: 'staff-1',
      orderNumber: 'ORD-20240101-0001',
      status: OrderStatus.PENDING,
      totalAmount: 21.98,
      specialInstructions: null,
      estimatedCompletionTime: new Date(),
      completedAt: null,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    const mockOrderItem = {
      id: 'order-item-1',
      orderId: 'order-1',
      menuItemId: 'menu-item-1',
      quantity: 2,
      unitPrice: 10.99,
      specialInstructions: null,
      createdAt: new Date()
    };

    it('should remove item from order successfully', async () => {
      mockOrderRepository.findById.mockResolvedValue(mockOrder);
      mockOrderItemRepository.findById.mockResolvedValue(mockOrderItem);
      mockOrderItemRepository.delete.mockResolvedValue(true);
      mockOrderItemRepository.findByOrder.mockResolvedValue([]);
      mockOrderRepository.update.mockResolvedValue(mockOrder);

      await orderService.removeItemFromOrder('order-1', 'order-item-1');

      expect(mockOrderItemRepository.delete).toHaveBeenCalledWith('order-item-1');
      expect(mockOrderRepository.update).toHaveBeenCalledWith('order-1', { totalAmount: 0 });
    });

    it('should throw error if item does not belong to order', async () => {
      mockOrderRepository.findById.mockResolvedValue(mockOrder);
      mockOrderItemRepository.findById.mockResolvedValue({
        ...mockOrderItem,
        orderId: 'different-order'
      });

      await expect(
        orderService.removeItemFromOrder('order-1', 'order-item-1')
      ).rejects.toThrow(OrderNotFoundError);
    });
  });

  describe('updateOrderItemQuantity', () => {
    const mockOrder = {
      id: 'order-1',
      restaurantId: 'restaurant-1',
      tableId: null,
      customerId: null,
      staffId: 'staff-1',
      orderNumber: 'ORD-20240101-0001',
      status: OrderStatus.PENDING,
      totalAmount: 21.98,
      specialInstructions: null,
      estimatedCompletionTime: new Date(),
      completedAt: null,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    const mockOrderItem = {
      id: 'order-item-1',
      orderId: 'order-1',
      menuItemId: 'menu-item-1',
      quantity: 3,
      unitPrice: 10.99,
      specialInstructions: null,
      createdAt: new Date()
    };

    it('should update item quantity successfully', async () => {
      mockOrderRepository.findById.mockResolvedValue(mockOrder);
      mockOrderItemRepository.updateQuantity.mockResolvedValue(mockOrderItem);
      mockOrderItemRepository.findByOrder.mockResolvedValue([mockOrderItem]);
      mockOrderRepository.update.mockResolvedValue(mockOrder);

      const result = await orderService.updateOrderItemQuantity('order-1', 'order-item-1', 3);

      expect(result).toEqual(mockOrderItem);
      expect(mockOrderItemRepository.updateQuantity).toHaveBeenCalledWith('order-item-1', 3);
      expect(mockOrderRepository.update).toHaveBeenCalledWith('order-1', { totalAmount: 32.97 });
    });

    it('should throw error for invalid quantity', async () => {
      await expect(
        orderService.updateOrderItemQuantity('order-1', 'order-item-1', 0)
      ).rejects.toThrow(OrderValidationError);
    });
  });
});