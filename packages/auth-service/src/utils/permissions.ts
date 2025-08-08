import { UserRole } from '@restaurant/shared';
import { Permission } from '../types/auth';

// Define role-based permissions
const ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
  [UserRole.MANAGER]: [
    // Full access to all permissions
    Permission.CREATE_ORDER,
    Permission.UPDATE_ORDER,
    Permission.CANCEL_ORDER,
    Permission.VIEW_ORDERS,
    Permission.CREATE_MENU_ITEM,
    Permission.UPDATE_MENU_ITEM,
    Permission.DELETE_MENU_ITEM,
    Permission.VIEW_MENU,
    Permission.GENERATE_BILL,
    Permission.PROCESS_PAYMENT,
    Permission.APPLY_DISCOUNT,
    Permission.VIEW_BILLS,
    Permission.UPDATE_INVENTORY,
    Permission.VIEW_INVENTORY,
    Permission.CREATE_PURCHASE_ORDER,
    Permission.CREATE_USER,
    Permission.UPDATE_USER,
    Permission.DELETE_USER,
    Permission.VIEW_USERS,
    Permission.MANAGE_SCHEDULES,
    Permission.VIEW_ANALYTICS,
    Permission.EXPORT_REPORTS,
    Permission.MANAGE_SETTINGS,
    Permission.VIEW_AUDIT_LOGS,
  ],
  
  [UserRole.STAFF]: [
    // Order and customer service permissions
    Permission.CREATE_ORDER,
    Permission.UPDATE_ORDER,
    Permission.VIEW_ORDERS,
    Permission.VIEW_MENU,
    Permission.GENERATE_BILL,
    Permission.PROCESS_PAYMENT,
    Permission.VIEW_BILLS,
    Permission.VIEW_INVENTORY,
  ],
  
  [UserRole.CASHIER]: [
    // Billing and payment focused permissions
    Permission.VIEW_ORDERS,
    Permission.VIEW_MENU,
    Permission.GENERATE_BILL,
    Permission.PROCESS_PAYMENT,
    Permission.APPLY_DISCOUNT,
    Permission.VIEW_BILLS,
    Permission.VIEW_ANALYTICS,
  ],
  
  [UserRole.KITCHEN]: [
    // Kitchen operations permissions
    Permission.VIEW_ORDERS,
    Permission.UPDATE_ORDER,
    Permission.VIEW_MENU,
    Permission.VIEW_INVENTORY,
    Permission.UPDATE_INVENTORY,
  ],
};

export const getPermissionsForRole = (role: UserRole): Permission[] => {
  return ROLE_PERMISSIONS[role] || [];
};

export const hasPermission = (userRole: UserRole, requiredPermission: Permission): boolean => {
  const userPermissions = getPermissionsForRole(userRole);
  return userPermissions.includes(requiredPermission);
};

export const hasAnyPermission = (userRole: UserRole, requiredPermissions: Permission[]): boolean => {
  const userPermissions = getPermissionsForRole(userRole);
  return requiredPermissions.some(permission => userPermissions.includes(permission));
};

export const hasAllPermissions = (userRole: UserRole, requiredPermissions: Permission[]): boolean => {
  const userPermissions = getPermissionsForRole(userRole);
  return requiredPermissions.every(permission => userPermissions.includes(permission));
};