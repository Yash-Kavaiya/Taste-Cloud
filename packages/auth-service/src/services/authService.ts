import { User } from '@restaurant/shared';
import { UserRepository } from '../repositories/userRepository';
import { SessionService } from './sessionService';
import { 
  LoginCredentials, 
  RegisterUserRequest, 
  AuthResponse, 
  UserSession 
} from '../types/auth';
import { hashPassword, comparePassword, validatePasswordStrength } from '../utils/password';
import { generateAccessToken, generateRefreshToken, verifyRefreshToken, getTokenExpirationTime } from '../utils/jwt';
import { getPermissionsForRole } from '../utils/permissions';
import { logger } from '../utils/logger';

export class AuthService {
  private userRepository: UserRepository;
  private sessionService: SessionService;

  constructor() {
    this.userRepository = new UserRepository();
    this.sessionService = new SessionService();
  }

  async register(userData: RegisterUserRequest): Promise<AuthResponse> {
    try {
      // Validate password strength
      const passwordValidation = validatePasswordStrength(userData.password);
      if (!passwordValidation.isValid) {
        throw new Error(`Password validation failed: ${passwordValidation.errors.join(', ')}`);
      }

      // Check if email already exists
      const emailExists = await this.userRepository.emailExists(userData.email);
      if (emailExists) {
        throw new Error('Email already registered');
      }

      // Hash password
      const passwordHash = await hashPassword(userData.password);

      // Create user
      const user = await this.userRepository.createUser({
        email: userData.email,
        passwordHash,
        firstName: userData.firstName,
        lastName: userData.lastName,
        role: userData.role,
        restaurantId: userData.restaurantId,
      });

      // Generate tokens
      const accessToken = generateAccessToken({
        userId: user.id,
        email: user.email,
        role: user.role,
        restaurantId: user.restaurantId,
      });

      const refreshToken = generateRefreshToken({
        userId: user.id,
        tokenVersion: 1,
      });

      // Create session
      const permissions = getPermissionsForRole(user.role);
      const session: UserSession = {
        userId: user.id,
        email: user.email,
        role: user.role,
        restaurantId: user.restaurantId,
        permissions,
        expiresAt: new Date(Date.now() + getTokenExpirationTime() * 1000),
      };

      await this.sessionService.createSession(user.id, session);
      await this.sessionService.storeRefreshToken(user.id, refreshToken);

      logger.info(`User registered successfully: ${user.email}`);

      return {
        user,
        accessToken,
        refreshToken,
        expiresIn: getTokenExpirationTime(),
      };
    } catch (error) {
      logger.error('Registration failed:', error);
      throw error;
    }
  }

  async login(credentials: LoginCredentials): Promise<AuthResponse> {
    try {
      // Find user by email
      const userWithPassword = await this.userRepository.findByEmail(credentials.email);
      if (!userWithPassword) {
        throw new Error('Invalid email or password');
      }

      // Verify password
      const isPasswordValid = await comparePassword(credentials.password, userWithPassword.passwordHash);
      if (!isPasswordValid) {
        throw new Error('Invalid email or password');
      }

      // Extract user without password
      const { passwordHash, ...user } = userWithPassword;

      // Generate tokens
      const accessToken = generateAccessToken({
        userId: user.id,
        email: user.email,
        role: user.role,
        restaurantId: user.restaurantId,
      });

      const refreshToken = generateRefreshToken({
        userId: user.id,
        tokenVersion: 1,
      });

      // Create session
      const permissions = getPermissionsForRole(user.role);
      const session: UserSession = {
        userId: user.id,
        email: user.email,
        role: user.role,
        restaurantId: user.restaurantId,
        permissions,
        expiresAt: new Date(Date.now() + getTokenExpirationTime() * 1000),
      };

      await this.sessionService.createSession(user.id, session);
      await this.sessionService.storeRefreshToken(user.id, refreshToken);

      logger.info(`User logged in successfully: ${user.email}`);

      return {
        user,
        accessToken,
        refreshToken,
        expiresIn: getTokenExpirationTime(),
      };
    } catch (error) {
      logger.error('Login failed:', error);
      throw error;
    }
  }

  async logout(userId: string): Promise<void> {
    try {
      await this.sessionService.deleteSession(userId);
      await this.sessionService.deleteRefreshToken(userId);
      logger.info(`User logged out successfully: ${userId}`);
    } catch (error) {
      logger.error('Logout failed:', error);
      throw error;
    }
  }

  async refreshToken(refreshToken: string): Promise<AuthResponse> {
    try {
      // Verify refresh token
      const payload = verifyRefreshToken(refreshToken);
      
      // Check if refresh token exists in Redis
      const storedToken = await this.sessionService.getRefreshToken(payload.userId);
      if (!storedToken || storedToken !== refreshToken) {
        throw new Error('Invalid refresh token');
      }

      // Get user data
      const user = await this.userRepository.findById(payload.userId);
      if (!user) {
        throw new Error('User not found');
      }

      // Generate new tokens
      const newAccessToken = generateAccessToken({
        userId: user.id,
        email: user.email,
        role: user.role,
        restaurantId: user.restaurantId,
      });

      const newRefreshToken = generateRefreshToken({
        userId: user.id,
        tokenVersion: payload.tokenVersion + 1,
      });

      // Update session
      const permissions = getPermissionsForRole(user.role);
      const session: UserSession = {
        userId: user.id,
        email: user.email,
        role: user.role,
        restaurantId: user.restaurantId,
        permissions,
        expiresAt: new Date(Date.now() + getTokenExpirationTime() * 1000),
      };

      await this.sessionService.updateSession(user.id, session);
      await this.sessionService.storeRefreshToken(user.id, newRefreshToken);

      logger.info(`Token refreshed successfully for user: ${user.id}`);

      return {
        user,
        accessToken: newAccessToken,
        refreshToken: newRefreshToken,
        expiresIn: getTokenExpirationTime(),
      };
    } catch (error) {
      logger.error('Token refresh failed:', error);
      throw error;
    }
  }

  async validateSession(userId: string): Promise<UserSession | null> {
    try {
      return await this.sessionService.getSession(userId);
    } catch (error) {
      logger.error('Session validation failed:', error);
      return null;
    }
  }

  async getUserById(userId: string): Promise<User | null> {
    try {
      return await this.userRepository.findById(userId);
    } catch (error) {
      logger.error('Get user by ID failed:', error);
      throw error;
    }
  }
}