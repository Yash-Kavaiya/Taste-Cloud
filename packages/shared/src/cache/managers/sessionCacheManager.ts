import { CacheService } from '../cacheService';
import { User } from '../../types/database';

export interface UserSession {
  userId: string;
  restaurantId: string;
  email: string;
  role: string;
  firstName: string;
  lastName: string;
  permissions: string[];
  loginTime: Date;
  lastActivity: Date;
  ipAddress?: string;
  userAgent?: string;
}

export interface SessionData {
  sessionId: string;
  user: UserSession;
  expiresAt: Date;
}

export class SessionCacheManager {
  private cache: CacheService;
  private readonly TTL = {
    SESSION: 3600, // 1 hour
    USER_SESSIONS: 3600, // 1 hour
    ACTIVE_USERS: 300, // 5 minutes
    LOGIN_ATTEMPTS: 900 // 15 minutes
  };

  constructor(cache: CacheService) {
    this.cache = cache;
  }

  // Session Management
  async createSession(sessionId: string, sessionData: SessionData): Promise<void> {
    const key = `session:${sessionId}`;
    await this.cache.set(key, sessionData, { ttl: this.TTL.SESSION });
    
    // Also track user sessions
    await this.addUserSession(sessionData.user.userId, sessionId);
  }

  async getSession(sessionId: string): Promise<SessionData | null> {
    const key = `session:${sessionId}`;
    const session = await this.cache.get<SessionData>(key);
    
    if (session) {
      // Update last activity
      session.user.lastActivity = new Date();
      await this.updateSession(sessionId, session);
    }
    
    return session;
  }

  async updateSession(sessionId: string, sessionData: SessionData): Promise<void> {
    const key = `session:${sessionId}`;
    await this.cache.set(key, sessionData, { ttl: this.TTL.SESSION });
  }

  async deleteSession(sessionId: string): Promise<void> {
    // Get session to find user ID
    const session = await this.getSession(sessionId);
    
    const key = `session:${sessionId}`;
    await this.cache.del(key);
    
    // Remove from user sessions
    if (session) {
      await this.removeUserSession(session.user.userId, sessionId);
    }
  }

  async extendSession(sessionId: string, additionalSeconds: number = 3600): Promise<boolean> {
    const key = `session:${sessionId}`;
    return await this.cache.expire(key, additionalSeconds);
  }

  // User Session Tracking
  async addUserSession(userId: string, sessionId: string): Promise<void> {
    const key = `user:sessions:${userId}`;
    const sessions = await this.cache.get<string[]>(key) || [];
    
    if (!sessions.includes(sessionId)) {
      sessions.push(sessionId);
      await this.cache.set(key, sessions, { ttl: this.TTL.USER_SESSIONS });
    }
  }

  async removeUserSession(userId: string, sessionId: string): Promise<void> {
    const key = `user:sessions:${userId}`;
    const sessions = await this.cache.get<string[]>(key) || [];
    
    const updatedSessions = sessions.filter(id => id !== sessionId);
    
    if (updatedSessions.length > 0) {
      await this.cache.set(key, updatedSessions, { ttl: this.TTL.USER_SESSIONS });
    } else {
      await this.cache.del(key);
    }
  }

  async getUserSessions(userId: string): Promise<string[]> {
    const key = `user:sessions:${userId}`;
    return await this.cache.get<string[]>(key) || [];
  }

  async invalidateAllUserSessions(userId: string): Promise<void> {
    const sessionIds = await this.getUserSessions(userId);
    
    // Delete all sessions
    for (const sessionId of sessionIds) {
      await this.deleteSession(sessionId);
    }
    
    // Clear user sessions list
    const key = `user:sessions:${userId}`;
    await this.cache.del(key);
  }

  // Active Users Tracking
  async addActiveUser(restaurantId: string, userId: string, userInfo: Partial<User>): Promise<void> {
    const key = `active:users:${restaurantId}`;
    const activeUsers = await this.cache.hgetall<Partial<User>>(key) || {};
    
    activeUsers[userId] = {
      ...userInfo,
      lastActivity: new Date()
    };
    
    await this.cache.hset(key, userId, activeUsers[userId], { ttl: this.TTL.ACTIVE_USERS });
  }

  async removeActiveUser(restaurantId: string, userId: string): Promise<void> {
    const key = `active:users:${restaurantId}`;
    await this.cache.hdel(key, userId);
  }

  async getActiveUsers(restaurantId: string): Promise<Record<string, Partial<User>>> {
    const key = `active:users:${restaurantId}`;
    return await this.cache.hgetall<Partial<User>>(key) || {};
  }

  async updateUserActivity(restaurantId: string, userId: string): Promise<void> {
    const key = `active:users:${restaurantId}`;
    const userInfo = await this.cache.hget<Partial<User>>(key, userId);
    
    if (userInfo) {
      userInfo.lastActivity = new Date();
      await this.cache.hset(key, userId, userInfo, { ttl: this.TTL.ACTIVE_USERS });
    }
  }

  // Login Attempts Tracking (for security)
  async recordLoginAttempt(identifier: string, success: boolean, ipAddress?: string): Promise<void> {
    const key = `login:attempts:${identifier}`;
    const attempts = await this.cache.get<Array<{
      timestamp: Date;
      success: boolean;
      ipAddress?: string;
    }>>(key) || [];
    
    attempts.push({
      timestamp: new Date(),
      success,
      ipAddress
    });
    
    // Keep only last 10 attempts
    const recentAttempts = attempts.slice(-10);
    
    await this.cache.set(key, recentAttempts, { ttl: this.TTL.LOGIN_ATTEMPTS });
  }

  async getLoginAttempts(identifier: string): Promise<Array<{
    timestamp: Date;
    success: boolean;
    ipAddress?: string;
  }>> {
    const key = `login:attempts:${identifier}`;
    return await this.cache.get(key) || [];
  }

  async getFailedLoginAttempts(identifier: string, timeWindowMinutes: number = 15): Promise<number> {
    const attempts = await this.getLoginAttempts(identifier);
    const cutoffTime = new Date(Date.now() - timeWindowMinutes * 60 * 1000);
    
    return attempts.filter(attempt => 
      !attempt.success && new Date(attempt.timestamp) > cutoffTime
    ).length;
  }

  async clearLoginAttempts(identifier: string): Promise<void> {
    const key = `login:attempts:${identifier}`;
    await this.cache.del(key);
  }

  // Session Statistics
  async getSessionStats(restaurantId: string): Promise<{
    totalActiveSessions: number;
    activeUsers: number;
    sessionsByRole: Record<string, number>;
  }> {
    const activeUsers = await this.getActiveUsers(restaurantId);
    const userCount = Object.keys(activeUsers).length;
    
    // Count sessions by role
    const sessionsByRole: Record<string, number> = {};
    for (const user of Object.values(activeUsers)) {
      if (user.role) {
        sessionsByRole[user.role] = (sessionsByRole[user.role] || 0) + 1;
      }
    }
    
    return {
      totalActiveSessions: userCount, // Simplified - could track multiple sessions per user
      activeUsers: userCount,
      sessionsByRole
    };
  }

  // Cleanup expired sessions
  async cleanupExpiredSessions(): Promise<number> {
    // This would typically be handled by Redis TTL, but we can implement
    // additional cleanup logic here if needed
    let cleanedCount = 0;
    
    // Get all session keys (this is expensive, should be used sparingly)
    const sessionKeys = await this.cache.keys('session:*');
    
    for (const key of sessionKeys) {
      const session = await this.cache.get<SessionData>(key);
      if (session && new Date(session.expiresAt) < new Date()) {
        await this.cache.del(key);
        cleanedCount++;
      }
    }
    
    return cleanedCount;
  }

  // Bulk operations
  async invalidateRestaurantSessions(restaurantId: string): Promise<void> {
    // Get all active users for the restaurant
    const activeUsers = await this.getActiveUsers(restaurantId);
    
    // Invalidate sessions for each user
    for (const userId of Object.keys(activeUsers)) {
      await this.invalidateAllUserSessions(userId);
    }
    
    // Clear active users cache
    const key = `active:users:${restaurantId}`;
    await this.cache.del(key);
  }

  // Permission caching
  async cacheUserPermissions(userId: string, permissions: string[]): Promise<void> {
    const key = `user:permissions:${userId}`;
    await this.cache.set(key, permissions, { ttl: 1800 }); // 30 minutes
  }

  async getUserPermissions(userId: string): Promise<string[] | null> {
    const key = `user:permissions:${userId}`;
    return await this.cache.get<string[]>(key);
  }

  async invalidateUserPermissions(userId: string): Promise<void> {
    const key = `user:permissions:${userId}`;
    await this.cache.del(key);
  }
}