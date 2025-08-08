import { CacheService } from '../cacheService';
import { RedisConnection } from '../redisConfig';

// Mock Redis connection for testing
class MockRedisConnection {
  private data: Map<string, { value: string; ttl?: number; setTime: number }> = new Map();

  async get(key: string): Promise<string | null> {
    const item = this.data.get(key);
    if (!item) return null;
    
    // Check TTL
    if (item.ttl && Date.now() - item.setTime > item.ttl * 1000) {
      this.data.delete(key);
      return null;
    }
    
    return item.value;
  }

  async set(key: string, value: string, ttl?: number): Promise<void> {
    this.data.set(key, { value, ttl, setTime: Date.now() });
  }

  async del(key: string): Promise<number> {
    const existed = this.data.has(key);
    this.data.delete(key);
    return existed ? 1 : 0;
  }

  async exists(key: string): Promise<boolean> {
    return this.data.has(key);
  }

  async expire(key: string, ttl: number): Promise<boolean> {
    const item = this.data.get(key);
    if (!item) return false;
    
    item.ttl = ttl;
    item.setTime = Date.now();
    return true;
  }

  async keys(pattern: string): Promise<string[]> {
    const regex = new RegExp(pattern.replace(/\*/g, '.*'));
    return Array.from(this.data.keys()).filter(key => regex.test(key));
  }

  async hget(key: string, field: string): Promise<string | null> {
    const item = this.data.get(`${key}:${field}`);
    return item ? item.value : null;
  }

  async hset(key: string, field: string, value: string): Promise<number> {
    const fieldKey = `${key}:${field}`;
    const existed = this.data.has(fieldKey);
    this.data.set(fieldKey, { value, setTime: Date.now() });
    return existed ? 0 : 1;
  }

  async hgetall(key: string): Promise<Record<string, string>> {
    const result: Record<string, string> = {};
    const prefix = `${key}:`;
    
    for (const [k, v] of this.data.entries()) {
      if (k.startsWith(prefix)) {
        const field = k.substring(prefix.length);
        result[field] = v.value;
      }
    }
    
    return result;
  }

  async hdel(key: string, field: string): Promise<number> {
    const fieldKey = `${key}:${field}`;
    const existed = this.data.has(fieldKey);
    this.data.delete(fieldKey);
    return existed ? 1 : 0;
  }

  clear(): void {
    this.data.clear();
  }
}

describe('CacheService', () => {
  let mockRedis: MockRedisConnection;
  let cacheService: CacheService;

  beforeEach(() => {
    mockRedis = new MockRedisConnection();
    cacheService = new CacheService(mockRedis as any);
  });

  afterEach(() => {
    mockRedis.clear();
    cacheService.resetStats();
  });

  describe('basic operations', () => {
    it('should set and get string values', async () => {
      await cacheService.set('test-key', 'test-value');
      const value = await cacheService.get('test-key', { serialize: false });
      
      expect(value).toBe('test-value');
    });

    it('should set and get serialized objects', async () => {
      const testObject = { name: 'test', value: 123 };
      
      await cacheService.set('test-object', testObject);
      const retrieved = await cacheService.get('test-object');
      
      expect(retrieved).toEqual(testObject);
    });

    it('should return null for non-existent keys', async () => {
      const value = await cacheService.get('non-existent');
      expect(value).toBeNull();
    });

    it('should delete keys', async () => {
      await cacheService.set('test-key', 'test-value');
      const deleted = await cacheService.del('test-key');
      
      expect(deleted).toBe(1);
      
      const value = await cacheService.get('test-key');
      expect(value).toBeNull();
    });

    it('should check if keys exist', async () => {
      await cacheService.set('test-key', 'test-value');
      
      const exists = await cacheService.exists('test-key');
      expect(exists).toBe(true);
      
      const notExists = await cacheService.exists('non-existent');
      expect(notExists).toBe(false);
    });
  });

  describe('TTL operations', () => {
    it('should set TTL when creating cache entry', async () => {
      await cacheService.set('test-key', 'test-value', { ttl: 1 });
      
      // Should exist immediately
      let value = await cacheService.get('test-key');
      expect(value).toBe('test-value');
      
      // Wait for expiration (simulate)
      await new Promise(resolve => setTimeout(resolve, 1100));
      
      value = await cacheService.get('test-key');
      expect(value).toBeNull();
    });

    it('should update TTL for existing keys', async () => {
      await cacheService.set('test-key', 'test-value');
      const updated = await cacheService.expire('test-key', 3600);
      
      expect(updated).toBe(true);
    });
  });

  describe('getOrSet operation', () => {
    it('should fetch and cache data when not in cache', async () => {
      const fetchFunction = jest.fn().mockResolvedValue('fetched-value');
      
      const value = await cacheService.getOrSet('test-key', fetchFunction);
      
      expect(value).toBe('fetched-value');
      expect(fetchFunction).toHaveBeenCalledTimes(1);
      
      // Should be cached now
      const cachedValue = await cacheService.get('test-key');
      expect(cachedValue).toBe('fetched-value');
    });

    it('should return cached data without calling fetch function', async () => {
      await cacheService.set('test-key', 'cached-value');
      
      const fetchFunction = jest.fn().mockResolvedValue('fetched-value');
      const value = await cacheService.getOrSet('test-key', fetchFunction);
      
      expect(value).toBe('cached-value');
      expect(fetchFunction).not.toHaveBeenCalled();
    });
  });

  describe('pattern invalidation', () => {
    it('should invalidate keys matching pattern', async () => {
      await cacheService.set('user:1', 'user1');
      await cacheService.set('user:2', 'user2');
      await cacheService.set('order:1', 'order1');
      
      const deleted = await cacheService.invalidatePattern('user:*');
      
      expect(deleted).toBe(2);
      
      const user1 = await cacheService.get('user:1');
      const user2 = await cacheService.get('user:2');
      const order1 = await cacheService.get('order:1');
      
      expect(user1).toBeNull();
      expect(user2).toBeNull();
      expect(order1).toBe('order1');
    });
  });

  describe('multiple operations', () => {
    it('should handle multiple get operations', async () => {
      await cacheService.set('key1', 'value1');
      await cacheService.set('key2', 'value2');
      await cacheService.set('key3', 'value3');
      
      const values = await cacheService.mget(['key1', 'key2', 'key4']);
      
      expect(values).toEqual(['value1', 'value2', null]);
    });

    it('should handle multiple set operations', async () => {
      const keyValuePairs = [
        { key: 'key1', value: 'value1' },
        { key: 'key2', value: 'value2' },
        { key: 'key3', value: 'value3' }
      ];
      
      await cacheService.mset(keyValuePairs);
      
      const value1 = await cacheService.get('key1');
      const value2 = await cacheService.get('key2');
      const value3 = await cacheService.get('key3');
      
      expect(value1).toBe('value1');
      expect(value2).toBe('value2');
      expect(value3).toBe('value3');
    });
  });

  describe('hash operations', () => {
    it('should handle hash set and get operations', async () => {
      await cacheService.hset('user:1', 'name', 'John Doe');
      await cacheService.hset('user:1', 'email', 'john@example.com');
      
      const name = await cacheService.hget('user:1', 'name', { serialize: false });
      const email = await cacheService.hget('user:1', 'email', { serialize: false });
      
      expect(name).toBe('John Doe');
      expect(email).toBe('john@example.com');
    });

    it('should handle hash get all operation', async () => {
      await cacheService.hset('user:1', 'name', 'John Doe', { serialize: false });
      await cacheService.hset('user:1', 'email', 'john@example.com', { serialize: false });
      
      const userData = await cacheService.hgetall('user:1', { serialize: false });
      
      expect(userData).toEqual({
        name: 'John Doe',
        email: 'john@example.com'
      });
    });

    it('should handle hash delete operation', async () => {
      await cacheService.hset('user:1', 'name', 'John Doe', { serialize: false });
      await cacheService.hset('user:1', 'email', 'john@example.com', { serialize: false });
      
      const deleted = await cacheService.hdel('user:1', 'email');
      expect(deleted).toBe(1);
      
      const email = await cacheService.hget('user:1', 'email');
      const name = await cacheService.hget('user:1', 'name', { serialize: false });
      
      expect(email).toBeNull();
      expect(name).toBe('John Doe');
    });
  });

  describe('statistics', () => {
    it('should track cache hits and misses', async () => {
      // Cache miss
      await cacheService.get('non-existent');
      
      // Cache set and hit
      await cacheService.set('test-key', 'test-value');
      await cacheService.get('test-key');
      
      // Another miss
      await cacheService.get('another-non-existent');
      
      const stats = cacheService.getStats();
      
      expect(stats.hits).toBe(1);
      expect(stats.misses).toBe(2);
      expect(stats.hitRate).toBe(1/3);
    });

    it('should reset statistics', async () => {
      await cacheService.get('non-existent');
      await cacheService.set('test-key', 'test-value');
      await cacheService.get('test-key');
      
      cacheService.resetStats();
      
      const stats = cacheService.getStats();
      expect(stats.hits).toBe(0);
      expect(stats.misses).toBe(0);
      expect(stats.hitRate).toBe(0);
    });
  });

  describe('prefix handling', () => {
    it('should handle key prefixes', async () => {
      await cacheService.set('test-key', 'test-value', { prefix: 'app' });
      
      const value = await cacheService.get('test-key', { prefix: 'app' });
      expect(value).toBe('test-value');
      
      // Should not find without prefix
      const valueWithoutPrefix = await cacheService.get('test-key');
      expect(valueWithoutPrefix).toBeNull();
    });
  });
});