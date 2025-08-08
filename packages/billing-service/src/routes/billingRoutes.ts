import { Router } from 'express';
import { BillingController } from '../controllers/billingController';
import { DatabaseConnection } from '@restaurant/shared';

const router = Router();

// Initialize database connection
const db = new DatabaseConnection({
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432'),
  database: process.env.DB_NAME || 'restaurant_db',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'password',
});

const billingController = new BillingController(db);

/**
 * @route POST /api/billing/bills
 * @desc Create a new bill from an order
 * @access Private
 */
router.post('/bills', billingController.createBill);

/**
 * @route GET /api/billing/bills/:billId
 * @desc Get bill by ID with full details
 * @access Private
 */
router.get('/bills/:billId', billingController.getBill);

/**
 * @route PUT /api/billing/bills/:billId
 * @desc Update bill (discounts, service charge, notes)
 * @access Private
 */
router.put('/bills/:billId', billingController.updateBill);

/**
 * @route GET /api/billing/orders/:orderId/bill
 * @desc Get bill for a specific order
 * @access Private
 */
router.get('/orders/:orderId/bill', billingController.getBillsByOrder);

/**
 * @route GET /api/billing/restaurants/:restaurantId/bills
 * @desc Get bills for a restaurant with pagination and filters
 * @query page, limit, status, startDate, endDate
 * @access Private
 */
router.get('/restaurants/:restaurantId/bills', billingController.getBillsByRestaurant);

/**
 * @route POST /api/billing/payments
 * @desc Process a payment for a bill
 * @access Private
 */
router.post('/payments', billingController.processPayment);

/**
 * @route GET /api/billing/restaurants/:restaurantId/payment-methods
 * @desc Get available payment methods for a restaurant
 * @access Private
 */
router.get('/restaurants/:restaurantId/payment-methods', billingController.getPaymentMethods);

/**
 * @route POST /api/billing/restaurants/:restaurantId/payment-methods
 * @desc Add a new payment method for a restaurant
 * @access Private
 */
router.post('/restaurants/:restaurantId/payment-methods', billingController.addPaymentMethod);

/**
 * @route POST /api/billing/refunds
 * @desc Process a refund for a payment
 * @access Private
 */
router.post('/refunds', billingController.processRefund);

/**
 * @route GET /api/billing/bills/:billId/payments
 * @desc Get all payments for a specific bill
 * @access Private
 */
router.get('/bills/:billId/payments', billingController.getBillPayments);

/**
 * @route POST /api/billing/bills/:billId/split
 * @desc Create split bills from an original bill
 * @access Private
 */
router.post('/bills/:billId/split', billingController.createSplitBill);

/**
 * @route GET /api/billing/bills/:billId/splits
 * @desc Get all split bills for an original bill
 * @access Private
 */
router.get('/bills/:billId/splits', billingController.getSplitBills);

/**
 * @route POST /api/billing/bills/:billId/coupon
 * @desc Apply coupon discount to a bill
 * @access Private
 */
router.post('/bills/:billId/coupon', billingController.applyCouponDiscount);

/**
 * @route DELETE /api/billing/bills/:billId/coupon
 * @desc Remove coupon discount from a bill
 * @access Private
 */
router.delete('/bills/:billId/coupon', billingController.removeCouponDiscount);

export { router as billingRoutes };