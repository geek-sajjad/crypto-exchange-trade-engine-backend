import { Injectable } from '@nestjs/common';

/**
 * Decorator to mark a class as a Redis event handler
 * Combines with @Injectable for dependency injection
 */
export function RedisEventHandler() {
  return (target: any) => {
    Injectable()(target);
    Reflect.defineMetadata('IS_REDIS_EVENT_HANDLER', true, target);
  };
}

/**
 * Check if a class is marked as a Redis event handler
 */
export function isRedisEventHandler(target: any): boolean {
  return Reflect.getMetadata('IS_REDIS_EVENT_HANDLER', target) === true;
}

