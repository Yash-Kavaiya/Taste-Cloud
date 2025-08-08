import { 
  generateAccessToken, 
  generateRefreshToken, 
  verifyAccessToken, 
  verifyRefreshToken,
  getTokenExpirationTime 
} from '../../src/utils/jwt';
import { UserRole } from '@restaurant/shared';

describe('JWT Utils', () => {
  const mockPayload = {
    userId: 'test-user-id',
    email: 'test@example.com',
    role: UserRole.STAFF,
    restaurantId: 'test-restaurant-id',
  };

  const mockRefreshPayload = {
    userId: 'test-user-id',
    tokenVersion: 1,
  };

  describe('generateAccessToken', () => {
    it('should generate a valid access token', () => {
      const token = generateAccessToken(mockPayload);
      
      expect(token).toBeDefined();
      expect(typeof token).toBe('string');
      expect(token.split('.')).toHaveLength(3); // JWT has 3 parts
    });
  });

  describe('generateRefreshToken', () => {
    it('should generate a valid refresh token', () => {
      const token = generateRefreshToken(mockRefreshPayload);
      
      expect(token).toBeDefined();
      expect(typeof token).toBe('string');
      expect(token.split('.')).toHaveLength(3); // JWT has 3 parts
    });
  });

  describe('verifyAccessToken', () => {
    it('should verify a valid access token', () => {
      const token = generateAccessToken(mockPayload);
      const decoded = verifyAccessToken(token);
      
      expect(decoded.userId).toBe(mockPayload.userId);
      expect(decoded.email).toBe(mockPayload.email);
      expect(decoded.role).toBe(mockPayload.role);
      expect(decoded.restaurantId).toBe(mockPayload.restaurantId);
      expect(decoded.iat).toBeDefined();
      expect(decoded.exp).toBeDefined();
    });

    it('should throw error for invalid token', () => {
      const invalidToken = 'invalid.token.here';
      
      expect(() => verifyAccessToken(invalidToken)).toThrow('Invalid or expired access token');
    });

    it('should throw error for malformed token', () => {
      const malformedToken = 'not-a-jwt-token';
      
      expect(() => verifyAccessToken(malformedToken)).toThrow('Invalid or expired access token');
    });
  });

  describe('verifyRefreshToken', () => {
    it('should verify a valid refresh token', () => {
      const token = generateRefreshToken(mockRefreshPayload);
      const decoded = verifyRefreshToken(token);
      
      expect(decoded.userId).toBe(mockRefreshPayload.userId);
      expect(decoded.tokenVersion).toBe(mockRefreshPayload.tokenVersion);
      expect(decoded.iat).toBeDefined();
      expect(decoded.exp).toBeDefined();
    });

    it('should throw error for invalid refresh token', () => {
      const invalidToken = 'invalid.refresh.token';
      
      expect(() => verifyRefreshToken(invalidToken)).toThrow('Invalid or expired refresh token');
    });
  });

  describe('getTokenExpirationTime', () => {
    it('should return expiration time in seconds', () => {
      const expirationTime = getTokenExpirationTime();
      
      expect(typeof expirationTime).toBe('number');
      expect(expirationTime).toBeGreaterThan(0);
    });
  });
});