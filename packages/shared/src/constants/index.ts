// Application constants

export const API_ENDPOINTS = {
  AUTH: '/api/auth',
  ORDERS: '/api/orders',
  BILLING: '/api/billing',
  MENU: '/api/menu',
  INVENTORY: '/api/inventory',
  CUSTOMERS: '/api/customers',
  STAFF: '/api/staff',
  ANALYTICS: '/api/analytics',
  NOTIFICATIONS: '/api/notifications',
} as const;

export const ERROR_CODES = {
  INVALID_ORDER_STATUS: 'INVALID_ORDER_STATUS',
  INSUFFICIENT_INVENTORY: 'INSUFFICIENT_INVENTORY',
  PAYMENT_FAILED: 'PAYMENT_FAILED',
  UNAUTHORIZED_ACCESS: 'UNAUTHORIZED_ACCESS',
  RESOURCE_NOT_FOUND: 'RESOURCE_NOT_FOUND',
  VALIDATION_ERROR: 'VALIDATION_ERROR',
} as const;

export const DEFAULT_PAGINATION = {
  PAGE: 1,
  LIMIT: 20,
  MAX_LIMIT: 100,
} as const;

export const JWT_CONFIG = {
  EXPIRES_IN: '24h',
  REFRESH_EXPIRES_IN: '7d',
} as const;