import { AuthService } from '../../src/services/authService';
import { UserRepository } from '../../src/repositories/userRepository';
import { SessionService } from '../../src/services/sessionService';
import { UserRole } from '@restaurant/shared';
import { LoginCredentials, RegisterUserRequest } from '../../src/types/auth';

// Mock dependencies
jest.mock('../../src/repositories/userRepository');
jest.mock('../../src/services/sessionService');
jest.mock('../../src/utils/password');
jest.mock('../../src/utils/jwt');

const mockUserRepository = UserRepository as jest.MockedClass<typeof UserRepository>;
const mockSessionService = SessionService as jest.MockedClass<typeof SessionService>;

describe('AuthService', () => {
  let authService: AuthService;
  let mockUserRepo: jest.Mocked<UserRepository>;
  let mockSessionSvc: jest.Mocked<SessionService>;

  beforeEach(() => {
    jest.clearAllMocks();
    
    mockUserRepo = new mockUserRepository() as jest.Mocked<UserRepository>;
    mockSessionSvc = new mockSessionService() as jest.Mocked<SessionService>;
    
    authService = new AuthService();
    (authService as any).userRepository = mockUserRepo;
    (authService as any).sessionService = mockSessionSvc;
  });

  describe('register', () => {
    const mockRegisterData: RegisterUserRequest = {
      email: 'test@example.com',
      password: 'StrongPassword123!',
      firstName: 'John',
      lastName: 'Doe',
      role: UserRole.STAFF,
      restaurantId: 'restaurant-id',
    };

    const mockUser = {
      id: 'user-id',
      restaurantId: 'restaurant-id',
      email: 'test@example.com',
      firstName: 'John',
      lastName: 'Doe',
      role: UserRole.STAFF,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    beforeEach(() => {
      // Mock password validation
      const { validatePasswordStrength } = require('../../src/utils/password');
      validatePasswordStrength.mockReturnValue({ isValid: true, errors: [] });
      
      // Mock password hashing
      const { hashPassword } = require('../../src/utils/password');
      hashPassword.mockResolvedValue('hashed-password');
      
      // Mock JWT generation
      const { generateAccessToken, generateRefreshToken, getTokenExpirationTime } = require('../../src/utils/jwt');
      generateAccessToken.mockReturnValue('access-token');
      generateRefreshToken.mockReturnValue('refresh-token');
      getTokenExpirationTime.mockReturnValue(900); // 15 minutes
    });

    it('should register a new user successfully', async () => {
      mockUserRepo.emailExists.mockResolvedValue(false);
      mockUserRepo.createUser.mockResolvedValue(mockUser);
      mockSessionSvc.createSession.mockResolvedValue(undefined);
      mockSessionSvc.storeRefreshToken.mockResolvedValue(undefined);

      const result = await authService.register(mockRegisterData);

      expect(result).toEqual({
        user: mockUser,
        accessToken: 'access-token',
        refreshToken: 'refresh-token',
        expiresIn: 900,
      });

      expect(mockUserRepo.emailExists).toHaveBeenCalledWith(mockRegisterData.email);
      expect(mockUserRepo.createUser).toHaveBeenCalled();
      expect(mockSessionSvc.createSession).toHaveBeenCalled();
      expect(mockSessionSvc.storeRefreshToken).toHaveBeenCalled();
    });

    it('should throw error if email already exists', async () => {
      mockUserRepo.emailExists.mockResolvedValue(true);

      await expect(authService.register(mockRegisterData)).rejects.toThrow('Email already registered');
      
      expect(mockUserRepo.createUser).not.toHaveBeenCalled();
    });

    it('should throw error for weak password', async () => {
      const { validatePasswordStrength } = require('../../src/utils/password');
      validatePasswordStrength.mockReturnValue({ 
        isValid: false, 
        errors: ['Password must be at least 8 characters long'] 
      });

      await expect(authService.register(mockRegisterData)).rejects.toThrow('Password validation failed');
      
      expect(mockUserRepo.createUser).not.toHaveBeenCalled();
    });
  });

  describe('login', () => {
    const mockCredentials: LoginCredentials = {
      email: 'test@example.com',
      password: 'StrongPassword123!',
    };

    const mockUserWithPassword = {
      id: 'user-id',
      restaurantId: 'restaurant-id',
      email: 'test@example.com',
      passwordHash: 'hashed-password',
      firstName: 'John',
      lastName: 'Doe',
      role: UserRole.STAFF,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    beforeEach(() => {
      // Mock password comparison
      const { comparePassword } = require('../../src/utils/password');
      comparePassword.mockResolvedValue(true);
      
      // Mock JWT generation
      const { generateAccessToken, generateRefreshToken, getTokenExpirationTime } = require('../../src/utils/jwt');
      generateAccessToken.mockReturnValue('access-token');
      generateRefreshToken.mockReturnValue('refresh-token');
      getTokenExpirationTime.mockReturnValue(900);
    });

    it('should login user successfully with valid credentials', async () => {
      mockUserRepo.findByEmail.mockResolvedValue(mockUserWithPassword);
      mockSessionSvc.createSession.mockResolvedValue(undefined);
      mockSessionSvc.storeRefreshToken.mockResolvedValue(undefined);

      const result = await authService.login(mockCredentials);

      expect(result).toEqual({
        user: expect.objectContaining({
          id: 'user-id',
          email: 'test@example.com',
          role: UserRole.STAFF,
        }),
        accessToken: 'access-token',
        refreshToken: 'refresh-token',
        expiresIn: 900,
      });

      expect(mockUserRepo.findByEmail).toHaveBeenCalledWith(mockCredentials.email);
      expect(mockSessionSvc.createSession).toHaveBeenCalled();
      expect(mockSessionSvc.storeRefreshToken).toHaveBeenCalled();
    });

    it('should throw error for non-existent user', async () => {
      mockUserRepo.findByEmail.mockResolvedValue(null);

      await expect(authService.login(mockCredentials)).rejects.toThrow('Invalid email or password');
      
      expect(mockSessionSvc.createSession).not.toHaveBeenCalled();
    });

    it('should throw error for invalid password', async () => {
      const { comparePassword } = require('../../src/utils/password');
      comparePassword.mockResolvedValue(false);
      
      mockUserRepo.findByEmail.mockResolvedValue(mockUserWithPassword);

      await expect(authService.login(mockCredentials)).rejects.toThrow('Invalid email or password');
      
      expect(mockSessionSvc.createSession).not.toHaveBeenCalled();
    });
  });

  describe('logout', () => {
    it('should logout user successfully', async () => {
      const userId = 'user-id';
      mockSessionSvc.deleteSession.mockResolvedValue(undefined);
      mockSessionSvc.deleteRefreshToken.mockResolvedValue(undefined);

      await authService.logout(userId);

      expect(mockSessionSvc.deleteSession).toHaveBeenCalledWith(userId);
      expect(mockSessionSvc.deleteRefreshToken).toHaveBeenCalledWith(userId);
    });
  });

  describe('refreshToken', () => {
    const mockRefreshToken = 'refresh-token';
    const mockUser = {
      id: 'user-id',
      restaurantId: 'restaurant-id',
      email: 'test@example.com',
      firstName: 'John',
      lastName: 'Doe',
      role: UserRole.STAFF,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    beforeEach(() => {
      // Mock JWT verification and generation
      const { verifyRefreshToken, generateAccessToken, generateRefreshToken, getTokenExpirationTime } = require('../../src/utils/jwt');
      verifyRefreshToken.mockReturnValue({ userId: 'user-id', tokenVersion: 1 });
      generateAccessToken.mockReturnValue('new-access-token');
      generateRefreshToken.mockReturnValue('new-refresh-token');
      getTokenExpirationTime.mockReturnValue(900);
    });

    it('should refresh token successfully', async () => {
      mockSessionSvc.getRefreshToken.mockResolvedValue(mockRefreshToken);
      mockUserRepo.findById.mockResolvedValue(mockUser);
      mockSessionSvc.updateSession.mockResolvedValue(undefined);
      mockSessionSvc.storeRefreshToken.mockResolvedValue(undefined);

      const result = await authService.refreshToken(mockRefreshToken);

      expect(result).toEqual({
        user: mockUser,
        accessToken: 'new-access-token',
        refreshToken: 'new-refresh-token',
        expiresIn: 900,
      });

      expect(mockSessionSvc.getRefreshToken).toHaveBeenCalledWith('user-id');
      expect(mockUserRepo.findById).toHaveBeenCalledWith('user-id');
      expect(mockSessionSvc.updateSession).toHaveBeenCalled();
      expect(mockSessionSvc.storeRefreshToken).toHaveBeenCalled();
    });

    it('should throw error for invalid refresh token', async () => {
      mockSessionSvc.getRefreshToken.mockResolvedValue(null);

      await expect(authService.refreshToken(mockRefreshToken)).rejects.toThrow('Invalid refresh token');
      
      expect(mockUserRepo.findById).not.toHaveBeenCalled();
    });

    it('should throw error for mismatched refresh token', async () => {
      mockSessionSvc.getRefreshToken.mockResolvedValue('different-token');

      await expect(authService.refreshToken(mockRefreshToken)).rejects.toThrow('Invalid refresh token');
      
      expect(mockUserRepo.findById).not.toHaveBeenCalled();
    });
  });

  describe('validateSession', () => {
    it('should return session if valid', async () => {
      const userId = 'user-id';
      const mockSession = {
        userId,
        email: 'test@example.com',
        role: UserRole.STAFF,
        restaurantId: 'restaurant-id',
        permissions: [],
        expiresAt: new Date(Date.now() + 900000),
      };

      mockSessionSvc.getSession.mockResolvedValue(mockSession);

      const result = await authService.validateSession(userId);

      expect(result).toEqual(mockSession);
      expect(mockSessionSvc.getSession).toHaveBeenCalledWith(userId);
    });

    it('should return null if session is invalid', async () => {
      const userId = 'user-id';
      mockSessionSvc.getSession.mockResolvedValue(null);

      const result = await authService.validateSession(userId);

      expect(result).toBeNull();
      expect(mockSessionSvc.getSession).toHaveBeenCalledWith(userId);
    });
  });
});