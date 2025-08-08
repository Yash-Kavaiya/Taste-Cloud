import { UserRole } from '@restaurant/shared';
import { Permission } from '../../src/types/auth';
import { 
  getPermissionsForRole, 
  hasPermission, 
  hasAnyPermission, 
  hasAllPermissions 
} from '../../src/utils/permissions';

describe('Permissions Utils', () => {
  describe('getPermissionsForRole', () => {
    it('should return all permissions for manager role', () => {
      const permissions = getPermissionsForRole(UserRole.MANAGER);
      
      expect(permissions).toContain(Permission.CREATE_ORDER);
      expect(permissions).toContain(Permission.CREATE_USER);
      expect(permissions).toContain(Permission.VIEW_ANALYTICS);
      expect(permissions).toContain(Permission.MANAGE_SETTINGS);
      expect(permissions.length).toBeGreaterThan(20);
    });

    it('should return limited permissions for staff role', () => {
      const permissions = getPermissionsForRole(UserRole.STAFF);
      
      expect(permissions).toContain(Permission.CREATE_ORDER);
      expect(permissions).toContain(Permission.VIEW_ORDERS);
      expect(permissions).toContain(Permission.PROCESS_PAYMENT);
      expect(permissions).not.toContain(Permission.CREATE_USER);
      expect(permissions).not.toContain(Permission.MANAGE_SETTINGS);
    });

    it('should return billing-focused permissions for cashier role', () => {
      const permissions = getPermissionsForRole(UserRole.CASHIER);
      
      expect(permissions).toContain(Permission.GENERATE_BILL);
      expect(permissions).toContain(Permission.PROCESS_PAYMENT);
      expect(permissions).toContain(Permission.APPLY_DISCOUNT);
      expect(permissions).not.toContain(Permission.CREATE_ORDER);
      expect(permissions).not.toContain(Permission.CREATE_USER);
    });

    it('should return kitchen-focused permissions for kitchen role', () => {
      const permissions = getPermissionsForRole(UserRole.KITCHEN);
      
      expect(permissions).toContain(Permission.VIEW_ORDERS);
      expect(permissions).toContain(Permission.UPDATE_ORDER);
      expect(permissions).toContain(Permission.VIEW_INVENTORY);
      expect(permissions).not.toContain(Permission.GENERATE_BILL);
      expect(permissions).not.toContain(Permission.CREATE_USER);
    });
  });

  describe('hasPermission', () => {
    it('should return true when user has the required permission', () => {
      const result = hasPermission(UserRole.MANAGER, Permission.CREATE_ORDER);
      expect(result).toBe(true);
    });

    it('should return false when user does not have the required permission', () => {
      const result = hasPermission(UserRole.KITCHEN, Permission.CREATE_USER);
      expect(result).toBe(false);
    });

    it('should return true for staff with order permissions', () => {
      const result = hasPermission(UserRole.STAFF, Permission.CREATE_ORDER);
      expect(result).toBe(true);
    });

    it('should return false for cashier with user management permissions', () => {
      const result = hasPermission(UserRole.CASHIER, Permission.CREATE_USER);
      expect(result).toBe(false);
    });
  });

  describe('hasAnyPermission', () => {
    it('should return true when user has at least one of the required permissions', () => {
      const requiredPermissions = [Permission.CREATE_USER, Permission.CREATE_ORDER];
      const result = hasAnyPermission(UserRole.STAFF, requiredPermissions);
      expect(result).toBe(true); // Staff has CREATE_ORDER
    });

    it('should return false when user has none of the required permissions', () => {
      const requiredPermissions = [Permission.CREATE_USER, Permission.MANAGE_SETTINGS];
      const result = hasAnyPermission(UserRole.KITCHEN, requiredPermissions);
      expect(result).toBe(false);
    });

    it('should return true for manager with any permissions', () => {
      const requiredPermissions = [Permission.VIEW_ORDERS, Permission.CREATE_ORDER];
      const result = hasAnyPermission(UserRole.MANAGER, requiredPermissions);
      expect(result).toBe(true);
    });
  });

  describe('hasAllPermissions', () => {
    it('should return true when user has all required permissions', () => {
      const requiredPermissions = [Permission.VIEW_ORDERS, Permission.CREATE_ORDER];
      const result = hasAllPermissions(UserRole.MANAGER, requiredPermissions);
      expect(result).toBe(true);
    });

    it('should return false when user is missing some required permissions', () => {
      const requiredPermissions = [Permission.CREATE_ORDER, Permission.CREATE_USER];
      const result = hasAllPermissions(UserRole.STAFF, requiredPermissions);
      expect(result).toBe(false); // Staff doesn't have CREATE_USER
    });

    it('should return true for staff with order-related permissions', () => {
      const requiredPermissions = [Permission.VIEW_ORDERS, Permission.CREATE_ORDER];
      const result = hasAllPermissions(UserRole.STAFF, requiredPermissions);
      expect(result).toBe(true);
    });

    it('should return false for kitchen with billing permissions', () => {
      const requiredPermissions = [Permission.VIEW_ORDERS, Permission.GENERATE_BILL];
      const result = hasAllPermissions(UserRole.KITCHEN, requiredPermissions);
      expect(result).toBe(false); // Kitchen doesn't have GENERATE_BILL
    });
  });
});