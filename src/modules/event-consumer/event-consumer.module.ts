import { Module } from '@nestjs/common';
import { EventConsumerService } from './event-consumer.service';
import { RedisModule } from '../../redis/redis.module';
import { OrderModule } from '../order/order.module';
import { TradeExecutedHandler } from './handlers/trade-executed.handler';
import { OrderCreatedHandler } from './handlers/order-created.handler';

/**
 * Event Consumer Module
 * Handles consumption of events from Redis streams
 * Uses the Redis module for infrastructure concerns
 * Follows Separation of Concerns - handlers are separated by event type
 */
@Module({
  imports: [
    RedisModule.forFeature(), // Use the feature module for stream consumer
    OrderModule,
  ],
  providers: [
    EventConsumerService,
    TradeExecutedHandler,
    OrderCreatedHandler,
    // Add more handlers here
  ],
  exports: [EventConsumerService],
})
export class EventConsumerModule {}
