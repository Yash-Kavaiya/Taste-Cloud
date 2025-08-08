import { createClient, RedisClientType, RedisClientOptions } from 'redis';
import winston from 'winston';

const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  defaultMeta: { service: 'redis-cache' },
  transports: [
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize(),
        winston.format.simple()
      )
    })
  ],
});

export interface RedisConfig {
  host: string;
  port: number;
  password?: string;
  database?: number;
  keyPrefix?: string;
  retryDelayOnFailover?: number;
  maxRetriesPerRequest?: number;
  connectTimeout?: number;
  lazyConnect?: boolean;
}

export class RedisConnection {
  private client: RedisClientType | null = null;
  private config: RedisConfig;

  constructor(config?: Partial<RedisConfig>) {
    this.config = {
      host: process.env.REDIS_HOST || 'localhost',
      port: parseInt(process.env.REDIS_PORT || '6379'),
      password: process.env.REDIS_PASSWORD,
      database: parseInt(process.env.REDIS_DB || '0'),
      keyPrefix: process.env.REDIS_KEY_PREFIX || 'restaurant:',
      retryDelayOnFailover: 100,
      maxRetriesPerRequest: 3,
      connectTimeout: 10000,
      lazyConnect: false,
      ...config
    };
  }

  async connect(): Promise<void> {
    if (this.client) {
      logger.warn('Redis connection already exists');
      return;
    }

    try {
      const options: RedisClientOptions = {
        socket: {
          host: this.config.host,
          port: this.config.port,
          connectTimeout: this.config.connectTimeout,
          reconnectStrategy: (retries) => {
            if (retries > 10) {
              logger.error('Redis reconnection failed after 10 attempts');
              return new Error('Redis reconnection failed');
            }
            return Math.min(retries * 50, 1000);
          }
        },
        password: this.config.password,
        database: this.config.database
      };

      this.client = createClient(options);

      // Set up event handlers
      this.client.on('error', (err) => {
        logger.error('Redis client error:', err);
      });

      this.client.on('connect', () => {
        logger.info('Redis client connected');
      });

      this.client.on('ready', () => {
        logger.info('Redis client ready');
      });

      this.client.on('end', () => {
        logger.info('Redis client connection ended');
      });

      this.client.on('reconnecting', () => {
        logger.info('Redis client reconnecting');
      });

      await this.client.connect();

      logger.info('Redis connected successfully', {
        host: this.config.host,
        port: this.config.port,
        database: this.config.database
      });

    } catch (error) {
      logger.error('Redis connection failed:', error);
      throw error;
    }
  }

  getClient(): RedisClientType {
    if (!this.client) {
      throw new Error('Redis not initialized. Call connect() first.');
    }
    return this.client;
  }

  async disconnect(): Promise<void> {
    if (this.client) {
      await this.client.quit();
      this.client = null;
      logger.info('Redis connection closed');
    }
  }

  async healthCheck(): Promise<boolean> {
    try {
      if (!this.client) {
        return false;
      }
      
      const result = await this.client.ping();
      return result === 'PONG';
    } catch (error) {
      logger.error('Redis health check failed:', error);
      return false;
    }
  }

  private buildKey(key: string): string {
    return `${this.config.keyPrefix}${key}`;
  }

  async get(key: string): Promise<string | null> {
    try {
      const client = this.getClient();
      const result = await client.get(this.buildKey(key));
      
      logger.debug('Redis GET operation', { key, found: !!result });
      return result;
    } catch (error) {
      logger.error('Redis GET failed:', { key, error });
      throw error;
    }
  }

  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    try {
      const client = this.getClient();
      const fullKey = this.buildKey(key);
      
      if (ttlSeconds) {
        await client.setEx(fullKey, ttlSeconds, value);
      } else {
        await client.set(fullKey, value);
      }
      
      logger.debug('Redis SET operation', { key, ttl: ttlSeconds });
    } catch (error) {
      logger.error('Redis SET failed:', { key, error });
      throw error;
    }
  }

  async del(key: string): Promise<number> {
    try {
      const client = this.getClient();
      const result = await client.del(this.buildKey(key));
      
      logger.debug('Redis DEL operation', { key, deleted: result });
      return result;
    } catch (error) {
      logger.error('Redis DEL failed:', { key, error });
      throw error;
    }
  }

  async exists(key: string): Promise<boolean> {
    try {
      const client = this.getClient();
      const result = await client.exists(this.buildKey(key));
      return result === 1;
    } catch (error) {
      logger.error('Redis EXISTS failed:', { key, error });
      throw error;
    }
  }

  async expire(key: string, ttlSeconds: number): Promise<boolean> {
    try {
      const client = this.getClient();
      const result = await client.expire(this.buildKey(key), ttlSeconds);
      return result === 1;
    } catch (error) {
      logger.error('Redis EXPIRE failed:', { key, ttl: ttlSeconds, error });
      throw error;
    }
  }

  async ttl(key: string): Promise<number> {
    try {
      const client = this.getClient();
      return await client.ttl(this.buildKey(key));
    } catch (error) {
      logger.error('Redis TTL failed:', { key, error });
      throw error;
    }
  }

  async hget(key: string, field: string): Promise<string | null> {
    try {
      const client = this.getClient();
      return await client.hGet(this.buildKey(key), field);
    } catch (error) {
      logger.error('Redis HGET failed:', { key, field, error });
      throw error;
    }
  }

  async hset(key: string, field: string, value: string): Promise<number> {
    try {
      const client = this.getClient();
      return await client.hSet(this.buildKey(key), field, value);
    } catch (error) {
      logger.error('Redis HSET failed:', { key, field, error });
      throw error;
    }
  }

  async hgetall(key: string): Promise<Record<string, string>> {
    try {
      const client = this.getClient();
      return await client.hGetAll(this.buildKey(key));
    } catch (error) {
      logger.error('Redis HGETALL failed:', { key, error });
      throw error;
    }
  }

  async hdel(key: string, field: string): Promise<number> {
    try {
      const client = this.getClient();
      return await client.hDel(this.buildKey(key), field);
    } catch (error) {
      logger.error('Redis HDEL failed:', { key, field, error });
      throw error;
    }
  }

  async flushdb(): Promise<void> {
    try {
      const client = this.getClient();
      await client.flushDb();
      logger.info('Redis database flushed');
    } catch (error) {
      logger.error('Redis FLUSHDB failed:', error);
      throw error;
    }
  }

  async keys(pattern: string): Promise<string[]> {
    try {
      const client = this.getClient();
      const keys = await client.keys(this.buildKey(pattern));
      return keys.map(key => key.replace(this.config.keyPrefix!, ''));
    } catch (error) {
      logger.error('Redis KEYS failed:', { pattern, error });
      throw error;
    }
  }
}

// Singleton instance for global use
let globalRedisConnection: RedisConnection | null = null;

export const getGlobalRedisConnection = (): RedisConnection => {
  if (!globalRedisConnection) {
    globalRedisConnection = new RedisConnection();
  }
  return globalRedisConnection;
};

export const initializeRedis = async (config?: Partial<RedisConfig>): Promise<RedisConnection> => {
  const connection = config ? new RedisConnection(config) : getGlobalRedisConnection();
  await connection.connect();
  return connection;
};