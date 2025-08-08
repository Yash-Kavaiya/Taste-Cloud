import { DatabaseConnection } from '../config';

// Test database configuration
export const createTestDatabase = (): DatabaseConnection => {
  return new DatabaseConnection({
    host: process.env.TEST_DB_HOST || 'localhost',
    port: parseInt(process.env.TEST_DB_PORT || '5433'),
    database: process.env.TEST_DB_NAME || 'restaurant_test_db',
    user: process.env.TEST_DB_USER || 'postgres',
    password: process.env.TEST_DB_PASSWORD || 'password',
    max: 5,
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 2000,
  });
};

// Mock data generators
export const mockRestaurant = {
  id: '123e4567-e89b-12d3-a456-426614174000',
  name: 'Test Restaurant',
  address: '123 Test St',
  phone: '+1234567890',
  email: 'test@restaurant.com',
  taxRate: 0.08,
  currency: 'USD',
  timezone: 'UTC',
  createdAt: new Date(),
  updatedAt: new Date()
};

export const mockUser = {
  id: '123e4567-e89b-12d3-a456-426614174001',
  restaurantId: mockRestaurant.id,
  email: 'test@example.com',
  passwordHash: 'hashedpassword',
  firstName: 'John',
  lastName: 'Doe',
  role: 'manager' as const,
  phone: '+1234567890',
  isActive: true,
  lastLogin: new Date(),
  createdAt: new Date(),
  updatedAt: new Date()
};

export const mockMenuItem = {
  id: '123e4567-e89b-12d3-a456-426614174002',
  restaurantId: mockRestaurant.id,
  categoryId: '123e4567-e89b-12d3-a456-426614174003',
  name: 'Test Burger',
  description: 'A delicious test burger',
  price: 12.99,
  preparationTime: 15,
  isAvailable: true,
  imageUrl: 'https://example.com/burger.jpg',
  nutritionalInfo: { calories: 500, protein: 25 },
  allergenInfo: ['gluten', 'dairy'],
  createdAt: new Date(),
  updatedAt: new Date()
};

export const mockOrder = {
  id: '123e4567-e89b-12d3-a456-426614174004',
  restaurantId: mockRestaurant.id,
  tableId: '123e4567-e89b-12d3-a456-426614174005',
  customerId: '123e4567-e89b-12d3-a456-426614174006',
  staffId: mockUser.id,
  orderNumber: 'ORD-20240101-0001',
  status: 'pending' as const,
  totalAmount: 25.98,
  specialInstructions: 'No onions',
  estimatedCompletionTime: new Date(Date.now() + 30 * 60 * 1000),
  completedAt: null,
  createdAt: new Date(),
  updatedAt: new Date()
};

// Test utilities
export const cleanupDatabase = async (db: DatabaseConnection): Promise<void> => {
  const tables = [
    'payments',
    'bills',
    'order_items',
    'orders',
    'recipe_ingredients',
    'stock_movements',
    'purchase_order_items',
    'purchase_orders',
    'stock_items',
    'suppliers',
    'feedback',
    'attendance',
    'staff_schedules',
    'reservations',
    'customers',
    'menu_items',
    'menu_categories',
    'tables',
    'users',
    'restaurants'
  ];

  for (const table of tables) {
    await db.query(`DELETE FROM ${table}`);
  }
};

export const setupTestData = async (db: DatabaseConnection): Promise<void> => {
  // Insert test restaurant
  await db.query(
    `INSERT INTO restaurants (id, name, address, phone, email, tax_rate, currency, timezone, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [
      mockRestaurant.id,
      mockRestaurant.name,
      mockRestaurant.address,
      mockRestaurant.phone,
      mockRestaurant.email,
      mockRestaurant.taxRate,
      mockRestaurant.currency,
      mockRestaurant.timezone,
      mockRestaurant.createdAt,
      mockRestaurant.updatedAt
    ]
  );

  // Insert test user
  await db.query(
    `INSERT INTO users (id, restaurant_id, email, password_hash, first_name, last_name, role, phone, is_active, last_login, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
    [
      mockUser.id,
      mockUser.restaurantId,
      mockUser.email,
      mockUser.passwordHash,
      mockUser.firstName,
      mockUser.lastName,
      mockUser.role,
      mockUser.phone,
      mockUser.isActive,
      mockUser.lastLogin,
      mockUser.createdAt,
      mockUser.updatedAt
    ]
  );
};