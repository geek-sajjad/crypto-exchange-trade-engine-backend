import { Injectable, Inject, Logger } from '@nestjs/common';
import { REDIS_CLIENT_TOKEN } from '../interfaces/redis-client.interface';
import Redis from 'ioredis';
import { EventType, StreamName } from 'src/common/enums/exchange.enums';
import { RedisClientFactory } from '../factories/redis-client.factory';

/**
 * Redis Stream Producer Service
 * Abstracts low-level Redis stream operations for publishing events
 * Follows Single Responsibility Principle - only handles event publishing
 */
@Injectable()
export class RedisStreamProducerService {
  private readonly logger = new Logger(RedisStreamProducerService.name);

  constructor(
    @Inject(REDIS_CLIENT_TOKEN)
    private readonly redisClient: Redis,
    // private readonly redisFactroy: RedisClientFactory,
  ) {}

  /**
   * Publish an event to a Redis stream
   * @param streamName - The name of the stream to publish to
   * @param eventType - The type of event being published
   * @param data - The event data to publish
   * @returns The message ID assigned by Redis
   */
  async publishEvent(
    streamName: StreamName,
    eventType: EventType,
    data: Record<string, any>,
  ): Promise<string> {
    try {
      const messageId = await this.redisClient.xadd(
        streamName,
        '*',
        'type',
        eventType,
        'data',
        JSON.stringify(data),
      );

      if (!messageId) {
        throw new Error(
          `Failed to publish event to ${streamName}: Redis returned null message ID`,
        );
      }

      this.logger.debug(
        `Published event to ${streamName}: type=${eventType}, messageId=${messageId}`,
      );

      return messageId;
    } catch (error) {
      this.logger.error(
        `Failed to publish event to ${streamName}: type=${eventType}`,
        error,
      );
      throw error;
    }
  }

  /**
   * Publish order created event
   * Business-specific method for publishing order creation events
   */
  async publishOrderCreatedEvent(orderData: {
    orderId: string;
    tradingPairId: number;
    side: string;
    type: string;
    price?: string;
    quantity: string;
    baseCryptoId: number;
    quoteCryptoId: number;
    matchingStrategy: string;
    createdAt: string;
  }): Promise<string> {
    return this.publishEvent(
      StreamName.ORDERS,
      EventType.ORDER_CREATED,
      orderData,
    );
  }

  /**
   * Publish order cancelled event
   */
  async publishOrderCancelledEvent(orderData: {
    orderId: string;
    tradingPairId: number;
    cancelledAt: string;
  }): Promise<string> {
    return this.publishEvent(
      StreamName.ORDERS,
      EventType.ORDER_CANCELLED,
      orderData,
    );
  }

  /**
   * Publish trade executed event
   */
  async publishTradeExecutedEvent(tradeData: {
    tradeId: string;
    tradingPairId: string;
    buyOrderId: string;
    sellOrderId: string;
    buyerId: string;
    sellerId: string;
    price: string;
    quantity: string;
    buyerFee: string;
    sellerFee: string;
    baseCryptoId: string;
    quoteCryptoId: string;
    executedAt: string;
  }): Promise<string> {
    return this.publishEvent(
      StreamName.TRADES,
      EventType.TRADE_EXECUTED,
      tradeData,
    );
  }

  /**
   * Get stream length
   * Useful for monitoring and debugging
   */
  async getStreamLength(streamName: StreamName): Promise<number> {
    try {
      const length = await this.redisClient.xlen(streamName);
      return length;
    } catch (error) {
      this.logger.error(`Failed to get stream length for ${streamName}`, error);
      throw error;
    }
  }

  /**
   * Get stream info
   * Useful for monitoring stream health
   */
  async getStreamInfo(streamName: StreamName): Promise<any> {
    try {
      const info = await this.redisClient.xinfo('STREAM', streamName);
      return info;
    } catch (error) {
      this.logger.error(`Failed to get stream info for ${streamName}`, error);
      throw error;
    }
  }

  /**
   * Batch publish multiple events to a stream using pipeline
   * More efficient for publishing multiple events at once
   */
  async batchPublishEvents(
    streamName: StreamName,
    events: Array<{
      eventType: EventType;
      data: Record<string, any>;
    }>,
  ): Promise<void> {
    if (events.length === 0) {
      return;
    }

    try {
      const pipeline = this.redisClient.pipeline();

      for (const event of events) {
        pipeline.xadd(
          streamName,
          '*',
          'type',
          event.eventType,
          'data',
          JSON.stringify(event.data),
        );
      }

      await pipeline.exec();

      this.logger.debug(
        `Batch published ${events.length} events to ${streamName}`,
      );
    } catch (error) {
      this.logger.error(
        `Failed to batch publish ${events.length} events to ${streamName}`,
        error,
      );
      throw error;
    }
  }
}
