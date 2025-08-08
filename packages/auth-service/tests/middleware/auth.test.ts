import { Request, Response, NextFunction } from 'express';
import { UserRole } from '@restaurant/shared';
import { Permission } from '../../src/types/auth';
import { 
  authenticateToken, 
  requirePermission, 
  requireAnyPermission, 
  requireAllPermissions, 
  requireRole 
} from '../../src/middleware/auth';

// Mock dependencies
jest.mock('../../src/utils/jwt');
jest.mock('../../src/services/authService');

describe('Auth Middleware', () => {
  let mockRequest: Partial<Request>;
  let mockResponse: Partial<Response>;
  let mockNext: NextFunction;

  beforeEach(() => {
    mockRequest = {
      headers: {},
      user: undefined,
    };
    mockResponse = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };
    mockNext = jest.fn();
  });

  describe('authenticateToken', () => {
    beforeEach(() => {
      const { verifyAccessToken } = require('../../src/utils/jwt');
      const { AuthService } = require('../../src/services/authService');
      
      verifyAccessToken.mockReturnValue({
        userId: 'user-id',
        email: 'test@example.com',
        role: UserRole.STAFF,
        restaurantId: 'restaurant-id',
      });

      const mockAuthService = {
        validateSession: jest.fn().mockResolvedValue({
          userId: 'user-id',
          email: 'test@example.com',
          role: UserRole.STAFF,
          restaurantId: 'restaurant-id',
          permissions: [Permission.CREATE_ORDER, Permission.VIEW_ORDERS],
          expiresAt: new Date(Date.now() + 900000),
        }),
      };
      AuthService.mockImplementation(() => mockAuthService);
    });

    it('should authenticate valid token and set user data', async () => {
      mockRequest.headers = {
        authorization: 'Bearer valid-token',
        'x-request-id': 'test-request-id',
      };

      await authenticateToken(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockRequest.user).toEqual({
        userId: 'user-id',
        email: 'test@example.com',
        role: UserRole.STAFF,
        restaurantId: 'restaurant-id',
        permissions: [Permission.CREATE_ORDER, Permission.VIEW_ORDERS],
      });
      expect(mockNext).toHaveBeenCalled();
      expect(mockResponse.status).not.toHaveBeenCalled();
    });

    it('should return 401 when no token provided', async () => {
      mockRequest.headers = {};

      await authenticateToken(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockResponse.status).toHaveBeenCalledWith(401);
      expect(mockResponse.json).toHaveBeenCalledWith({
        success: false,
        error: {
          code: 'MISSING_TOKEN',
          message: 'Access token is required',
        },
        timestamp: expect.any(String),
        requestId: 'unknown',
      });
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should return 401 when session is invalid', async () => {
      const { AuthService } = require('../../src/services/authService');
      const mockAuthService = {
        validateSession: jest.fn().mockResolvedValue(null),
      };
      AuthService.mockImplementation(() => mockAuthService);

      mockRequest.headers = {
        authorization: 'Bearer valid-token',
      };

      await authenticateToken(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockResponse.status).toHaveBeenCalledWith(401);
      expect(mockResponse.json).toHaveBeenCalledWith({
        success: false,
        error: {
          code: 'INVALID_SESSION',
          message: 'Session has expired or is invalid',
        },
        timestamp: expect.any(String),
        requestId: 'unknown',
      });
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should return 401 when token verification fails', async () => {
      const { verifyAccessToken } = require('../../src/utils/jwt');
      verifyAccessToken.mockImplementation(() => {
        throw new Error('Invalid token');
      });

      mockRequest.headers = {
        authorization: 'Bearer invalid-token',
      };

      await authenticateToken(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockResponse.status).toHaveBeenCalledWith(401);
      expect(mockResponse.json).toHaveBeenCalledWith({
        success: false,
        error: {
          code: 'AUTHENTICATION_FAILED',
          message: 'Invalid or expired token',
        },
        timestamp: expect.any(String),
        requestId: 'unknown',
      });
      expect(mockNext).not.toHaveBeenCalled();
    });
  });

  describe('requirePermission', () => {
    it('should allow access when user has required permission', () => {
      mockRequest.user = {
        userId: 'user-id',
        email: 'test@example.com',
        role: UserRole.MANAGER,
        restaurantId: 'restaurant-id',
        permissions: [Permission.CREATE_ORDER],
      };

      const middleware = requirePermission(Permission.CREATE_ORDER);
      middleware(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockNext).toHaveBeenCalled();
      expect(mockResponse.status).not.toHaveBeenCalled();
    });

    it('should deny access when user lacks required permission', () => {
      mockRequest.user = {
        userId: 'user-id',
        email: 'test@example.com',
        role: UserRole.KITCHEN,
        restaurantId: 'restaurant-id',
        permissions: [Permission.VIEW_ORDERS],
      };

      const middleware = requirePermission(Permission.CREATE_USER);
      middleware(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockResponse.status).toHaveBeenCalledWith(403);
      expect(mockResponse.json).toHaveBeenCalledWith({
        success: false,
        error: {
          code: 'INSUFFICIENT_PERMISSIONS',
          message: `Permission '${Permission.CREATE_USER}' is required`,
        },
        timestamp: expect.any(String),
        requestId: 'unknown',
      });
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should deny access when user is not authenticated', () => {
      mockRequest.user = undefined;

      const middleware = requirePermission(Permission.CREATE_ORDER);
      middleware(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockResponse.status).toHaveBeenCalledWith(401);
      expect(mockResponse.json).toHaveBeenCalledWith({
        success: false,
        error: {
          code: 'UNAUTHENTICATED',
          message: 'Authentication required',
        },
        timestamp: expect.any(String),
        requestId: 'unknown',
      });
      expect(mockNext).not.toHaveBeenCalled();
    });
  });

  describe('requireAnyPermission', () => {
    it('should allow access when user has any of the required permissions', () => {
      mockRequest.user = {
        userId: 'user-id',
        email: 'test@example.com',
        role: UserRole.STAFF,
        restaurantId: 'restaurant-id',
        permissions: [Permission.CREATE_ORDER, Permission.VIEW_ORDERS],
      };

      const middleware = requireAnyPermission([Permission.CREATE_USER, Permission.CREATE_ORDER]);
      middleware(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockNext).toHaveBeenCalled();
      expect(mockResponse.status).not.toHaveBeenCalled();
    });

    it('should deny access when user has none of the required permissions', () => {
      mockRequest.user = {
        userId: 'user-id',
        email: 'test@example.com',
        role: UserRole.KITCHEN,
        restaurantId: 'restaurant-id',
        permissions: [Permission.VIEW_ORDERS],
      };

      const middleware = requireAnyPermission([Permission.CREATE_USER, Permission.MANAGE_SETTINGS]);
      middleware(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockResponse.status).toHaveBeenCalledWith(403);
      expect(mockResponse.json).toHaveBeenCalledWith({
        success: false,
        error: {
          code: 'INSUFFICIENT_PERMISSIONS',
          message: `One of the following permissions is required: ${Permission.CREATE_USER}, ${Permission.MANAGE_SETTINGS}`,
        },
        timestamp: expect.any(String),
        requestId: 'unknown',
      });
      expect(mockNext).not.toHaveBeenCalled();
    });
  });

  describe('requireAllPermissions', () => {
    it('should allow access when user has all required permissions', () => {
      mockRequest.user = {
        userId: 'user-id',
        email: 'test@example.com',
        role: UserRole.MANAGER,
        restaurantId: 'restaurant-id',
        permissions: [Permission.CREATE_ORDER, Permission.VIEW_ORDERS, Permission.CREATE_USER],
      };

      const middleware = requireAllPermissions([Permission.CREATE_ORDER, Permission.VIEW_ORDERS]);
      middleware(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockNext).toHaveBeenCalled();
      expect(mockResponse.status).not.toHaveBeenCalled();
    });

    it('should deny access when user is missing some required permissions', () => {
      mockRequest.user = {
        userId: 'user-id',
        email: 'test@example.com',
        role: UserRole.STAFF,
        restaurantId: 'restaurant-id',
        permissions: [Permission.CREATE_ORDER, Permission.VIEW_ORDERS],
      };

      const middleware = requireAllPermissions([Permission.CREATE_ORDER, Permission.CREATE_USER]);
      middleware(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockResponse.status).toHaveBeenCalledWith(403);
      expect(mockResponse.json).toHaveBeenCalledWith({
        success: false,
        error: {
          code: 'INSUFFICIENT_PERMISSIONS',
          message: `All of the following permissions are required: ${Permission.CREATE_ORDER}, ${Permission.CREATE_USER}`,
        },
        timestamp: expect.any(String),
        requestId: 'unknown',
      });
      expect(mockNext).not.toHaveBeenCalled();
    });
  });

  describe('requireRole', () => {
    it('should allow access when user has required role', () => {
      mockRequest.user = {
        userId: 'user-id',
        email: 'test@example.com',
        role: UserRole.MANAGER,
        restaurantId: 'restaurant-id',
        permissions: [],
      };

      const middleware = requireRole([UserRole.MANAGER, UserRole.STAFF]);
      middleware(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockNext).toHaveBeenCalled();
      expect(mockResponse.status).not.toHaveBeenCalled();
    });

    it('should deny access when user does not have required role', () => {
      mockRequest.user = {
        userId: 'user-id',
        email: 'test@example.com',
        role: UserRole.KITCHEN,
        restaurantId: 'restaurant-id',
        permissions: [],
      };

      const middleware = requireRole([UserRole.MANAGER, UserRole.CASHIER]);
      middleware(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockResponse.status).toHaveBeenCalledWith(403);
      expect(mockResponse.json).toHaveBeenCalledWith({
        success: false,
        error: {
          code: 'INSUFFICIENT_ROLE',
          message: `One of the following roles is required: ${UserRole.MANAGER}, ${UserRole.CASHIER}`,
        },
        timestamp: expect.any(String),
        requestId: 'unknown',
      });
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should deny access when user is not authenticated', () => {
      mockRequest.user = undefined;

      const middleware = requireRole([UserRole.MANAGER]);
      middleware(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockResponse.status).toHaveBeenCalledWith(401);
      expect(mockResponse.json).toHaveBeenCalledWith({
        success: false,
        error: {
          code: 'UNAUTHENTICATED',
          message: 'Authentication required',
        },
        timestamp: expect.any(String),
        requestId: 'unknown',
      });
      expect(mockNext).not.toHaveBeenCalled();
    });
  });
});