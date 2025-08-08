import { Request, Response } from 'express';
import { AuthService } from '../services/authService';
import { LoginCredentials, RegisterUserRequest } from '../types/auth';
import { createError, asyncHandler } from '../middleware/errorHandler';
import { logger } from '../utils/logger';

export class AuthController {
  private authService: AuthService;

  constructor() {
    this.authService = new AuthService();
  }

  register = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const userData: RegisterUserRequest = req.body;

    // Validate required fields
    if (!userData.email || !userData.password || !userData.firstName || 
        !userData.lastName || !userData.role || !userData.restaurantId) {
      throw createError('All fields are required', 400, 'MISSING_REQUIRED_FIELDS');
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(userData.email)) {
      throw createError('Invalid email format', 400, 'INVALID_EMAIL_FORMAT');
    }

    const result = await this.authService.register(userData);

    res.status(201).json({
      success: true,
      data: result,
      timestamp: new Date().toISOString(),
      requestId: req.headers['x-request-id'] || 'unknown',
    });
  });

  login = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const credentials: LoginCredentials = req.body;

    // Validate required fields
    if (!credentials.email || !credentials.password) {
      throw createError('Email and password are required', 400, 'MISSING_CREDENTIALS');
    }

    const result = await this.authService.login(credentials);

    res.status(200).json({
      success: true,
      data: result,
      timestamp: new Date().toISOString(),
      requestId: req.headers['x-request-id'] || 'unknown',
    });
  });

  logout = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw createError('Authentication required', 401, 'UNAUTHENTICATED');
    }

    await this.authService.logout(req.user.userId);

    res.status(200).json({
      success: true,
      data: { message: 'Logged out successfully' },
      timestamp: new Date().toISOString(),
      requestId: req.headers['x-request-id'] || 'unknown',
    });
  });

  refreshToken = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { refreshToken } = req.body;

    if (!refreshToken) {
      throw createError('Refresh token is required', 400, 'MISSING_REFRESH_TOKEN');
    }

    const result = await this.authService.refreshToken(refreshToken);

    res.status(200).json({
      success: true,
      data: result,
      timestamp: new Date().toISOString(),
      requestId: req.headers['x-request-id'] || 'unknown',
    });
  });

  getProfile = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw createError('Authentication required', 401, 'UNAUTHENTICATED');
    }

    const user = await this.authService.getUserById(req.user.userId);
    
    if (!user) {
      throw createError('User not found', 404, 'USER_NOT_FOUND');
    }

    res.status(200).json({
      success: true,
      data: {
        user,
        permissions: req.user.permissions,
      },
      timestamp: new Date().toISOString(),
      requestId: req.headers['x-request-id'] || 'unknown',
    });
  });

  validateToken = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw createError('Authentication required', 401, 'UNAUTHENTICATED');
    }

    const session = await this.authService.validateSession(req.user.userId);
    
    if (!session) {
      throw createError('Invalid session', 401, 'INVALID_SESSION');
    }

    res.status(200).json({
      success: true,
      data: {
        valid: true,
        user: {
          userId: req.user.userId,
          email: req.user.email,
          role: req.user.role,
          restaurantId: req.user.restaurantId,
        },
        permissions: req.user.permissions,
        expiresAt: session.expiresAt,
      },
      timestamp: new Date().toISOString(),
      requestId: req.headers['x-request-id'] || 'unknown',
    });
  });
}