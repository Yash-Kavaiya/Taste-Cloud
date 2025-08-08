import { RedisClientType } from 'redis';
import { getRedisClient } from '../config/redis';
import { UserSession } from '../types/auth';
import { logger } from '../utils/logger';

export class SessionService {
  private redisClient: RedisClientType;
  private readonly SESSION_PREFIX = 'session:';
  private readonly REFRESH_TOKEN_PREFIX = 'refresh_token:';
  private readonly SESSION_TIMEOUT = 60 * 60 * 24; // 24 hours in seconds

  constructor() {
    this.redisClient = getRedisClient();
  }

  async createSession(userId: string, session: UserSession): Promise<void> {
    try {
      const sessionKey = `${this.SESSION_PREFIX}${userId}`;
      const sessionData = JSON.stringify(session);
      
      await this.redisClient.setEx(sessionKey, this.SESSION_TIMEOUT, sessionData);
      logger.info(`Session created for user: ${userId}`);
    } catch (error) {
      logger.error('Error creating session:', error);
      throw new Error('Failed to create session');
    }
  }

  async getSession(userId: string): Promise<UserSession | null> {
    try {
      const sessionKey = `${this.SESSION_PREFIX}${userId}`;
      const sessionData = await this.redisClient.get(sessionKey);
      
      if (!sessionData) {
        return null;
      }

      const session = JSON.parse(sessionData) as UserSession;
      
      // Check if session has expired
      if (new Date(session.expiresAt) < new Date()) {
        await this.deleteSession(userId);
        return null;
      }

      return session;
    } catch (error) {
      logger.error('Error getting session:', error);
      return null;
    }
  }

  async updateSession(userId: string, session: UserSession): Promise<void> {
    try {
      const sessionKey = `${this.SESSION_PREFIX}${userId}`;
      const sessionData = JSON.stringify(session);
      
      await this.redisClient.setEx(sessionKey, this.SESSION_TIMEOUT, sessionData);
      logger.info(`Session updated for user: ${userId}`);
    } catch (error) {
      logger.error('Error updating session:', error);
      throw new Error('Failed to update session');
    }
  }

  async deleteSession(userId: string): Promise<void> {
    try {
      const sessionKey = `${this.SESSION_PREFIX}${userId}`;
      await this.redisClient.del(sessionKey);
      logger.info(`Session deleted for user: ${userId}`);
    } catch (error) {
      logger.error('Error deleting session:', error);
      throw new Error('Failed to delete session');
    }
  }

  async storeRefreshToken(userId: string, refreshToken: string): Promise<void> {
    try {
      const tokenKey = `${this.REFRESH_TOKEN_PREFIX}${userId}`;
      const refreshTokenTimeout = 60 * 60 * 24 * 7; // 7 days in seconds
      
      await this.redisClient.setEx(tokenKey, refreshTokenTimeout, refreshToken);
      logger.info(`Refresh token stored for user: ${userId}`);
    } catch (error) {
      logger.error('Error storing refresh token:', error);
      throw new Error('Failed to store refresh token');
    }
  }

  async getRefreshToken(userId: string): Promise<string | null> {
    try {
      const tokenKey = `${this.REFRESH_TOKEN_PREFIX}${userId}`;
      return await this.redisClient.get(tokenKey);
    } catch (error) {
      logger.error('Error getting refresh token:', error);
      return null;
    }
  }

  async deleteRefreshToken(userId: string): Promise<void> {
    try {
      const tokenKey = `${this.REFRESH_TOKEN_PREFIX}${userId}`;
      await this.redisClient.del(tokenKey);
      logger.info(`Refresh token deleted for user: ${userId}`);
    } catch (error) {
      logger.error('Error deleting refresh token:', error);
      throw new Error('Failed to delete refresh token');
    }
  }

  async extendSession(userId: string): Promise<void> {
    try {
      const sessionKey = `${this.SESSION_PREFIX}${userId}`;
      await this.redisClient.expire(sessionKey, this.SESSION_TIMEOUT);
      logger.info(`Session extended for user: ${userId}`);
    } catch (error) {
      logger.error('Error extending session:', error);
      throw new Error('Failed to extend session');
    }
  }

  async cleanupExpiredSessions(): Promise<void> {
    try {
      // This would typically be run as a scheduled job
      const sessionKeys = await this.redisClient.keys(`${this.SESSION_PREFIX}*`);
      
      for (const key of sessionKeys) {
        const sessionData = await this.redisClient.get(key);
        if (sessionData) {
          const session = JSON.parse(sessionData) as UserSession;
          if (new Date(session.expiresAt) < new Date()) {
            await this.redisClient.del(key);
            logger.info(`Expired session cleaned up: ${key}`);
          }
        }
      }
    } catch (error) {
      logger.error('Error cleaning up expired sessions:', error);
    }
  }
}