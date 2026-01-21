import { Module, DynamicModule, Global } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { configRedis } from 'src/config/database/redis.config';
import { REDIS_CLIENT_TOKEN } from './interfaces/redis-client.interface';
import { RedisStreamConsumerService } from './services/redis-stream-consumer.service';
import { RedisStreamProducerService } from './services/redis-stream-producer.service';
import { RedisOrderBookDataService } from './services/redis-orderbook-data.service';
import { RedisClientFactory } from './factories/redis-client.factory';

/**
 * Redis Module Configuration Options
 */
export interface RedisModuleOptions {
  isGlobal?: boolean;
}

/**
 * Redis Module
 * Provides Redis client and stream consumer services
 * Can be used globally or imported per module
 * Follows Dependency Inversion Principle - provides abstractions
 */
@Module({})
export class RedisModule {
  /**
   * Register Redis module with configuration
   */
  static forRoot(options: RedisModuleOptions = {}): DynamicModule {
    const { isGlobal = true } = options;

    return {
      module: RedisModule,
      global: isGlobal,
      providers: [
        {
          provide: REDIS_CLIENT_TOKEN,
          useFactory: (configService: ConfigService) => {
            return configRedis(configService);
          },
          inject: [ConfigService],
        },

        RedisStreamConsumerService,
        RedisStreamProducerService,
        RedisOrderBookDataService,
        RedisClientFactory,
      ],
      exports: [
        REDIS_CLIENT_TOKEN,
        RedisStreamConsumerService,
        RedisStreamProducerService,
        RedisOrderBookDataService,
        RedisClientFactory,
      ],
    };
  }

  /**
   * Register Redis module for feature modules
   * This doesn't create a new Redis client, it reuses the global one
   */
  static forFeature(): DynamicModule {
    return {
      module: RedisModule,
      providers: [RedisStreamConsumerService],
      exports: [RedisStreamConsumerService],
    };
  }
}
