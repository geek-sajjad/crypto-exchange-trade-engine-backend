/**
 * EXAMPLE: How to Use the Redis Client in Your Services
 * 
 * This file demonstrates different ways to use the Redis client
 * provided by the Redis module.
 */

import { Injectable, Inject } from '@nestjs/common';
import Redis from 'ioredis';
import { REDIS_CLIENT_TOKEN } from '../interfaces/redis-client.interface';

/**
 * Example 1: Using Redis Client for Simple Operations
 */
@Injectable()
export class CacheService {
  constructor(
    @Inject(REDIS_CLIENT_TOKEN)
    private readonly redisClient: Redis,
  ) {}

  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    if (ttlSeconds) {
      await this.redisClient.setex(key, ttlSeconds, value);
    } else {
      await this.redisClient.set(key, value);
    }
  }

  async get(key: string): Promise<string | null> {
    return await this.redisClient.get(key);
  }

  async delete(key: string): Promise<void> {
    await this.redisClient.del(key);
  }
}

/**
 * Example 2: Using Redis for Distributed Locking
 */
@Injectable()
export class DistributedLockService {
  private readonly LOCK_TTL = 30; // seconds

  constructor(
    @Inject(REDIS_CLIENT_TOKEN)
    private readonly redisClient: Redis,
  ) {}

  async acquireLock(
    lockKey: string,
    lockValue: string,
  ): Promise<boolean> {
    const result = await this.redisClient.set(
      lockKey,
      lockValue,
      'EX',
      this.LOCK_TTL,
      'NX',
    );
    return result === 'OK';
  }

  async releaseLock(lockKey: string, lockValue: string): Promise<boolean> {
    // Lua script to ensure we only delete the lock if we own it
    const script = `
      if redis.call("get", KEYS[1]) == ARGV[1] then
        return redis.call("del", KEYS[1])
      else
        return 0
      end
    `;

    const result = await this.redisClient.eval(script, 1, lockKey, lockValue);
    return result === 1;
  }

  async withLock<T>(
    lockKey: string,
    lockValue: string,
    callback: () => Promise<T>,
  ): Promise<T | null> {
    const acquired = await this.acquireLock(lockKey, lockValue);

    if (!acquired) {
      return null;
    }

    try {
      return await callback();
    } finally {
      await this.releaseLock(lockKey, lockValue);
    }
  }
}

/**
 * Example 3: Using Redis Pub/Sub
 */
@Injectable()
export class PubSubService {
  private publisher: Redis;
  private subscriber: Redis;

  constructor(
    @Inject(REDIS_CLIENT_TOKEN)
    redisClient: Redis,
  ) {
    // Create separate connections for pub/sub
    this.publisher = redisClient;
    this.subscriber = this.publisher.duplicate();
  }

  async publish(channel: string, message: string): Promise<void> {
    await this.publisher.publish(channel, message);
  }

  async subscribe(
    channel: string,
    callback: (message: string) => void,
  ): Promise<void> {
    await this.subscriber.subscribe(channel);
    
    this.subscriber.on('message', (ch, msg) => {
      if (ch === channel) {
        callback(msg);
      }
    });
  }

  async unsubscribe(channel: string): Promise<void> {
    await this.subscriber.unsubscribe(channel);
  }
}

/**
 * Example 4: Using Redis for Rate Limiting
 */
@Injectable()
export class RateLimiterService {
  constructor(
    @Inject(REDIS_CLIENT_TOKEN)
    private readonly redisClient: Redis,
  ) {}

  async checkRateLimit(
    identifier: string,
    maxRequests: number,
    windowSeconds: number,
  ): Promise<{ allowed: boolean; remaining: number }> {
    const key = `ratelimit:${identifier}`;
    const now = Date.now();
    const windowStart = now - windowSeconds * 1000;

    // Use Redis sorted set for sliding window rate limiting
    const pipeline = this.redisClient.pipeline();

    // Remove old entries
    pipeline.zremrangebyscore(key, 0, windowStart);

    // Add current request
    pipeline.zadd(key, now, `${now}`);

    // Count requests in window
    pipeline.zcard(key);

    // Set expiry
    pipeline.expire(key, windowSeconds);

    const results = await pipeline.exec();

    if (!results) {
      return { allowed: false, remaining: 0 };
    }

    const count = results[2][1] as number;
    const remaining = Math.max(0, maxRequests - count);
    const allowed = count <= maxRequests;

    return { allowed, remaining };
  }
}

/**
 * Example 5: Module Setup for Using Redis Client
 * 
 * To use the Redis client in your module:
 * 
 * @Module({
 *   imports: [
 *     // The Redis module is global, so you don't need to import it
 *     // But if you want to be explicit:
 *     RedisModule.forFeature(),
 *   ],
 *   providers: [
 *     CacheService,
 *     DistributedLockService,
 *     PubSubService,
 *     RateLimiterService,
 *   ],
 *   exports: [
 *     CacheService,
 *     DistributedLockService,
 *     PubSubService,
 *     RateLimiterService,
 *   ],
 * })
 * export class MyModule {}
 */

/**
 * Example 6: Testing with Mock Redis Client
 * 
 * import { Test } from '@nestjs/testing';
 * import { REDIS_CLIENT_TOKEN } from 'src/modules/redis';
 * 
 * describe('CacheService', () => {
 *   let service: CacheService;
 *   let mockRedisClient: any;
 * 
 *   beforeEach(async () => {
 *     mockRedisClient = {
 *       set: jest.fn(),
 *       get: jest.fn(),
 *       del: jest.fn(),
 *     };
 * 
 *     const module = await Test.createTestingModule({
 *       providers: [
 *         CacheService,
 *         {
 *           provide: REDIS_CLIENT_TOKEN,
 *           useValue: mockRedisClient,
 *         },
 *       ],
 *     }).compile();
 * 
 *     service = module.get<CacheService>(CacheService);
 *   });
 * 
 *   it('should set a value', async () => {
 *     await service.set('key', 'value');
 *     expect(mockRedisClient.set).toHaveBeenCalledWith('key', 'value');
 *   });
 * });
 */

