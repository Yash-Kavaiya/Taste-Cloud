import { SessionService } from '../../src/services/sessionService';
import { UserRole } from '@restaurant/shared';
import { Permission, UserSession } from '../../src/types/auth';

// Mock Redis client
const mockRedisClient = {
  setEx: jest.fn(),
  get: jest.fn(),
  del: jest.fn(),
  expire: jest.fn(),
  keys: jest.fn(),
};

jest.mock('../../src/config/redis', () => ({
  getRedisClient: () => mockRedisClient,
}));

describe('SessionService', () => {
  let sessionService: SessionService;
  const mockSession: UserSession = {
    userId: 'user-id',
    email: 'test@example.com',
    role: UserRole.STAFF,
    restaurantId: 'restaurant-id',
    permissions: [Permission.CREATE_ORDER, Permission.VIEW_ORDERS],
    expiresAt: new Date(Date.now() + 900000), // 15 minutes from now
  };

  beforeEach(() => {
    jest.clearAllMocks();
    sessionService = new SessionService();
  });

  describe('createSession', () => {
    it('should create a session successfully', async () => {
      mockRedisClient.setEx.mockResolvedValue('OK');

      await sessionService.createSession('user-id', mockSession);

      expect(mockRedisClient.setEx).toHaveBeenCalledWith(
        'session:user-id',
        60 * 60 * 24, // 24 hours
        JSON.stringify(mockSession)
      );
    });

    it('should throw error when Redis operation fails', async () => {
      mockRedisClient.setEx.mockRejectedValue(new Error('Redis error'));

      await expect(sessionService.createSession('user-id', mockSession))
        .rejects.toThrow('Failed to create session');
    });
  });

  describe('getSession', () => {
    it('should return session when it exists and is valid', async () => {
      const sessionData = JSON.stringify(mockSession);
      mockRedisClient.get.mockResolvedValue(sessionData);

      const result = await sessionService.getSession('user-id');

      expect(result).toEqual({
        ...mockSession,
        expiresAt: mockSession.expiresAt.toISOString(), // JSON.parse converts Date to string
      });
      expect(mockRedisClient.get).toHaveBeenCalledWith('session:user-id');
    });

    it('should return null when session does not exist', async () => {
      mockRedisClient.get.mockResolvedValue(null);

      const result = await sessionService.getSession('user-id');

      expect(result).toBeNull();
      expect(mockRedisClient.get).toHaveBeenCalledWith('session:user-id');
    });

    it('should return null and delete session when it has expired', async () => {
      const expiredSession = {
        ...mockSession,
        expiresAt: new Date(Date.now() - 1000), // 1 second ago
      };
      const sessionData = JSON.stringify(expiredSession);
      mockRedisClient.get.mockResolvedValue(sessionData);
      mockRedisClient.del.mockResolvedValue(1);

      const result = await sessionService.getSession('user-id');

      expect(result).toBeNull();
      expect(mockRedisClient.del).toHaveBeenCalledWith('session:user-id');
    });

    it('should return null when Redis operation fails', async () => {
      mockRedisClient.get.mockRejectedValue(new Error('Redis error'));

      const result = await sessionService.getSession('user-id');

      expect(result).toBeNull();
    });

    it('should return null when session data is invalid JSON', async () => {
      mockRedisClient.get.mockResolvedValue('invalid-json');

      const result = await sessionService.getSession('user-id');

      expect(result).toBeNull();
    });
  });

  describe('updateSession', () => {
    it('should update session successfully', async () => {
      mockRedisClient.setEx.mockResolvedValue('OK');

      await sessionService.updateSession('user-id', mockSession);

      expect(mockRedisClient.setEx).toHaveBeenCalledWith(
        'session:user-id',
        60 * 60 * 24, // 24 hours
        JSON.stringify(mockSession)
      );
    });

    it('should throw error when Redis operation fails', async () => {
      mockRedisClient.setEx.mockRejectedValue(new Error('Redis error'));

      await expect(sessionService.updateSession('user-id', mockSession))
        .rejects.toThrow('Failed to update session');
    });
  });

  describe('deleteSession', () => {
    it('should delete session successfully', async () => {
      mockRedisClient.del.mockResolvedValue(1);

      await sessionService.deleteSession('user-id');

      expect(mockRedisClient.del).toHaveBeenCalledWith('session:user-id');
    });

    it('should throw error when Redis operation fails', async () => {
      mockRedisClient.del.mockRejectedValue(new Error('Redis error'));

      await expect(sessionService.deleteSession('user-id'))
        .rejects.toThrow('Failed to delete session');
    });
  });

  describe('storeRefreshToken', () => {
    it('should store refresh token successfully', async () => {
      mockRedisClient.setEx.mockResolvedValue('OK');

      await sessionService.storeRefreshToken('user-id', 'refresh-token');

      expect(mockRedisClient.setEx).toHaveBeenCalledWith(
        'refresh_token:user-id',
        60 * 60 * 24 * 7, // 7 days
        'refresh-token'
      );
    });

    it('should throw error when Redis operation fails', async () => {
      mockRedisClient.setEx.mockRejectedValue(new Error('Redis error'));

      await expect(sessionService.storeRefreshToken('user-id', 'refresh-token'))
        .rejects.toThrow('Failed to store refresh token');
    });
  });

  describe('getRefreshToken', () => {
    it('should return refresh token when it exists', async () => {
      mockRedisClient.get.mockResolvedValue('refresh-token');

      const result = await sessionService.getRefreshToken('user-id');

      expect(result).toBe('refresh-token');
      expect(mockRedisClient.get).toHaveBeenCalledWith('refresh_token:user-id');
    });

    it('should return null when refresh token does not exist', async () => {
      mockRedisClient.get.mockResolvedValue(null);

      const result = await sessionService.getRefreshToken('user-id');

      expect(result).toBeNull();
    });

    it('should return null when Redis operation fails', async () => {
      mockRedisClient.get.mockRejectedValue(new Error('Redis error'));

      const result = await sessionService.getRefreshToken('user-id');

      expect(result).toBeNull();
    });
  });

  describe('deleteRefreshToken', () => {
    it('should delete refresh token successfully', async () => {
      mockRedisClient.del.mockResolvedValue(1);

      await sessionService.deleteRefreshToken('user-id');

      expect(mockRedisClient.del).toHaveBeenCalledWith('refresh_token:user-id');
    });

    it('should throw error when Redis operation fails', async () => {
      mockRedisClient.del.mockRejectedValue(new Error('Redis error'));

      await expect(sessionService.deleteRefreshToken('user-id'))
        .rejects.toThrow('Failed to delete refresh token');
    });
  });

  describe('extendSession', () => {
    it('should extend session successfully', async () => {
      mockRedisClient.expire.mockResolvedValue(1);

      await sessionService.extendSession('user-id');

      expect(mockRedisClient.expire).toHaveBeenCalledWith(
        'session:user-id',
        60 * 60 * 24 // 24 hours
      );
    });

    it('should throw error when Redis operation fails', async () => {
      mockRedisClient.expire.mockRejectedValue(new Error('Redis error'));

      await expect(sessionService.extendSession('user-id'))
        .rejects.toThrow('Failed to extend session');
    });
  });

  describe('cleanupExpiredSessions', () => {
    it('should cleanup expired sessions successfully', async () => {
      const expiredSession = {
        ...mockSession,
        expiresAt: new Date(Date.now() - 1000), // 1 second ago
      };
      const validSession = {
        ...mockSession,
        expiresAt: new Date(Date.now() + 900000), // 15 minutes from now
      };

      mockRedisClient.keys.mockResolvedValue(['session:user1', 'session:user2']);
      mockRedisClient.get
        .mockResolvedValueOnce(JSON.stringify(expiredSession))
        .mockResolvedValueOnce(JSON.stringify(validSession));
      mockRedisClient.del.mockResolvedValue(1);

      await sessionService.cleanupExpiredSessions();

      expect(mockRedisClient.keys).toHaveBeenCalledWith('session:*');
      expect(mockRedisClient.get).toHaveBeenCalledTimes(2);
      expect(mockRedisClient.del).toHaveBeenCalledWith('session:user1');
      expect(mockRedisClient.del).not.toHaveBeenCalledWith('session:user2');
    });

    it('should handle cleanup errors gracefully', async () => {
      mockRedisClient.keys.mockRejectedValue(new Error('Redis error'));

      // Should not throw error
      await expect(sessionService.cleanupExpiredSessions()).resolves.toBeUndefined();
    });

    it('should handle invalid session data during cleanup', async () => {
      mockRedisClient.keys.mockResolvedValue(['session:user1']);
      mockRedisClient.get.mockResolvedValue('invalid-json');

      // Should not throw error
      await expect(sessionService.cleanupExpiredSessions()).resolves.toBeUndefined();
    });
  });
});