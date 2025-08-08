import { User, UserRole } from '@restaurant/shared';

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface RegisterUserRequest {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  restaurantId: string;
}

export interface AuthResponse {
  user: Omit<User, 'passwordHash'>;
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface UserSession {
  userId: string;
  email: string;
  role: UserRole;
  restaurantId: string;
  permissions: Permission[];
  expiresAt: Date;
}

export interface JWTPayload {
  userId: string;
  email: string;
  role: UserRole;
  restaurantId: string;
  iat?: number;
  exp?: number;
}

export interface RefreshTokenPayload {
  userId: string;
  tokenVersion: number;
  iat?: number;
  exp?: number;
}

export enum Permission {
  // Order management
  CREATE_ORDER = 'create_order',
  UPDATE_ORDER = 'update_order',
  CANCEL_ORDER = 'cancel_order',
  VIEW_ORDERS = 'view_orders',
  
  // Menu management
  CREATE_MENU_ITEM = 'create_menu_item',
  UPDATE_MENU_ITEM = 'update_menu_item',
  DELETE_MENU_ITEM = 'delete_menu_item',
  VIEW_MENU = 'view_menu',
  
  // Billing
  GENERATE_BILL = 'generate_bill',
  PROCESS_PAYMENT = 'process_payment',
  APPLY_DISCOUNT = 'apply_discount',
  VIEW_BILLS = 'view_bills',
  
  // Inventory
  UPDATE_INVENTORY = 'update_inventory',
  VIEW_INVENTORY = 'view_inventory',
  CREATE_PURCHASE_ORDER = 'create_purchase_order',
  
  // Staff management
  CREATE_USER = 'create_user',
  UPDATE_USER = 'update_user',
  DELETE_USER = 'delete_user',
  VIEW_USERS = 'view_users',
  MANAGE_SCHEDULES = 'manage_schedules',
  
  // Analytics and reports
  VIEW_ANALYTICS = 'view_analytics',
  EXPORT_REPORTS = 'export_reports',
  
  // System administration
  MANAGE_SETTINGS = 'manage_settings',
  VIEW_AUDIT_LOGS = 'view_audit_logs',
}