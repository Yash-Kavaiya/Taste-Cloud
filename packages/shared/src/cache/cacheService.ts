import { RedisConnection } from './redisConfig';
import winston from 'winston';

const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  defaultMeta: { service: 'cache-service' },
  transports: [
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize(),
        winston.format.simple()
      )
    })
  ],
});

export interface CacheOptions {
  ttl?: number; // Time to live in seconds
  prefix?: string;
  serialize?: boolean;
}

export interface CacheStats {
  hits: number;
  misses: number;
  hitRate: number;
}

export class CacheService {
  private redis: RedisConnection;
  private stats: { hits: number; misses: number } = { hits: 0, misses: 0 };

  constructor(redis: RedisConnection) {
    this.redis = redis;
  }

  private buildCacheKey(key: string, prefix?: string): string {
    return prefix ? `${prefix}:${key}` : key;
  }

  private serialize(data: any): string {
    try {
      return JSON.stringify(data);
    } catch (error) {
      logger.error('Cache serialization failed:', { data, error });
      throw new Error('Failed to serialize cache data');
    }
  }

  private deserialize<T>(data: string): T {
    try {
      return JSON.parse(data);
    } catch (error) {
      logger.error('Cache deserialization failed:', { data, error });
      throw new Error('Failed to deserialize cache data');
    }
  }

  async get<T>(key: string, options: CacheOptions = {}): Promise<T | null> {
    try {
      const cacheKey = this.buildCacheKey(key, options.prefix);
      const cachedData = await this.redis.get(cacheKey);

      if (cachedData === null) {
        this.stats.misses++;
        logger.debug('Cache miss', { key: cacheKey });
        return null;
      }

      this.stats.hits++;
      logger.debug('Cache hit', { key: cacheKey });

      if (options.serialize !== false) {
        return this.deserialize<T>(cachedData);
      }

      return cachedData as T;
    } catch (error) {
      logger.error('Cache get failed:', { key, error });
      throw error;
    }
  }

  async set<T>(key: string, value: T, options: CacheOptions = {}): Promise<void> {
    try {
      const cacheKey = this.buildCacheKey(key, options.prefix);
      const serializedValue = options.serialize !== false ? this.serialize(value) : value as string;

      await this.redis.set(cacheKey, serializedValue, options.ttl);
      
      logger.debug('Cache set', { key: cacheKey, ttl: options.ttl });
    } catch (error) {
      logger.error('Cache set failed:', { key, error });
      throw error;
    }
  }

  async del(key: string, options: CacheOptions = {}): Promise<number> {
    try {
      const cacheKey = this.buildCacheKey(key, options.prefix);
      const result = await this.redis.del(cacheKey);
      
      logger.debug('Cache delete', { key: cacheKey, deleted: result });
      return result;
    } catch (error) {
      logger.error('Cache delete failed:', { key, error });
      throw error;
    }
  }

  async exists(key: string, options: CacheOptions = {}): Promise<boolean> {
    try {
      const cacheKey = this.buildCacheKey(key, options.prefix);
      return await this.redis.exists(cacheKey);
    } catch (error) {
      logger.error('Cache exists check failed:', { key, error });
      throw error;
    }
  }

  async expire(key: string, ttlSeconds: number, options: CacheOptions = {}): Promise<boolean> {
    try {
      const cacheKey = this.buildCacheKey(key, options.prefix);
      return await this.redis.expire(cacheKey, ttlSeconds);
    } catch (error) {
      logger.error('Cache expire failed:', { key, ttl: ttlSeconds, error });
      throw error;
    }
  }

  async getOrSet<T>(
    key: string,
    fetchFunction: () => Promise<T>,
    options: CacheOptions = {}
  ): Promise<T> {
    try {
      // Try to get from cache first
      const cachedValue = await this.get<T>(key, options);
      if (cachedValue !== null) {
        return cachedValue;
      }

      // If not in cache, fetch the data
      const freshValue = await fetchFunction();
      
      // Store in cache for future use
      await this.set(key, freshValue, options);
      
      return freshValue;
    } catch (error) {
      logger.error('Cache getOrSet failed:', { key, error });
      throw error;
    }
  }

  async invalidatePattern(pattern: string, options: CacheOptions = {}): Promise<number> {
    try {
      const searchPattern = this.buildCacheKey(pattern, options.prefix);
      const keys = await this.redis.keys(searchPattern);
      
      if (keys.length === 0) {
        return 0;
      }

      let deletedCount = 0;
      for (const key of keys) {
        const deleted = await this.redis.del(key);
        deletedCount += deleted;
      }

      logger.debug('Cache pattern invalidation', { pattern: searchPattern, deleted: deletedCount });
      return deletedCount;
    } catch (error) {
      logger.error('Cache pattern invalidation failed:', { pattern, error });
      throw error;
    }
  }

  async mget<T>(keys: string[], options: CacheOptions = {}): Promise<(T | null)[]> {
    try {
      const results: (T | null)[] = [];
      
      for (const key of keys) {
        const value = await this.get<T>(key, options);
        results.push(value);
      }

      return results;
    } catch (error) {
      logger.error('Cache mget failed:', { keys, error });
      throw error;
    }
  }

  async mset<T>(keyValuePairs: Array<{ key: string; value: T }>, options: CacheOptions = {}): Promise<void> {
    try {
      for (const { key, value } of keyValuePairs) {
        await this.set(key, value, options);
      }

      logger.debug('Cache mset completed', { count: keyValuePairs.length });
    } catch (error) {
      logger.error('Cache mset failed:', { keyValuePairs, error });
      throw error;
    }
  }

  getStats(): CacheStats {
    const total = this.stats.hits + this.stats.misses;
    return {
      hits: this.stats.hits,
      misses: this.stats.misses,
      hitRate: total > 0 ? this.stats.hits / total : 0
    };
  }

  resetStats(): void {
    this.stats = { hits: 0, misses: 0 };
  }

  // Hash operations for complex data structures
  async hget<T>(key: string, field: string, options: CacheOptions = {}): Promise<T | null> {
    try {
      const cacheKey = this.buildCacheKey(key, options.prefix);
      const value = await this.redis.hget(cacheKey, field);
      
      if (value === null) {
        return null;
      }

      return options.serialize !== false ? this.deserialize<T>(value) : value as T;
    } catch (error) {
      logger.error('Cache hget failed:', { key, field, error });
      throw error;
    }
  }

  async hset<T>(key: string, field: string, value: T, options: CacheOptions = {}): Promise<void> {
    try {
      const cacheKey = this.buildCacheKey(key, options.prefix);
      const serializedValue = options.serialize !== false ? this.serialize(value) : value as string;
      
      await this.redis.hset(cacheKey, field, serializedValue);
      
      if (options.ttl) {
        await this.redis.expire(cacheKey, options.ttl);
      }
    } catch (error) {
      logger.error('Cache hset failed:', { key, field, error });
      throw error;
    }
  }

  async hgetall<T>(key: string, options: CacheOptions = {}): Promise<Record<string, T>> {
    try {
      const cacheKey = this.buildCacheKey(key, options.prefix);
      const hashData = await this.redis.hgetall(cacheKey);
      
      if (options.serialize !== false) {
        const result: Record<string, T> = {};
        for (const [field, value] of Object.entries(hashData)) {
          result[field] = this.deserialize<T>(value);
        }
        return result;
      }

      return hashData as Record<string, T>;
    } catch (error) {
      logger.error('Cache hgetall failed:', { key, error });
      throw error;
    }
  }

  async hdel(key: string, field: string, options: CacheOptions = {}): Promise<number> {
    try {
      const cacheKey = this.buildCacheKey(key, options.prefix);
      return await this.redis.hdel(cacheKey, field);
    } catch (error) {
      logger.error('Cache hdel failed:', { key, field, error });
      throw error;
    }
  }
}