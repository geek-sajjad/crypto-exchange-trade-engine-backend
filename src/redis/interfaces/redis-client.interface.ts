import Redis from 'ioredis';

/**
 * Redis client provider interface - follows Dependency Inversion Principle
 * Allows for easy mocking and testing
 */
export interface IRedisClient extends Redis {}

/**
 * Token for dependency injection
 */
export const REDIS_CLIENT_TOKEN = 'REDIS_CLIENT';

