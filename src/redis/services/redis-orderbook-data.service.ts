import { Injectable, Inject, Logger } from '@nestjs/common';
import { REDIS_CLIENT_TOKEN } from '../interfaces/redis-client.interface';
import Redis from 'ioredis';
import { OrderSide } from 'src/common/enums/exchange.enums';

/**
 * Redis Order Book Data Service
 * Abstracts low-level Redis operations for order book management
 * Uses Redis Sorted Sets for price-time priority and Hashes for order data
 * Follows Single Responsibility Principle - only handles order book data operations
 */
@Injectable()
export class RedisOrderBookDataService {
  private readonly logger = new Logger(RedisOrderBookDataService.name);

  constructor(
    @Inject(REDIS_CLIENT_TOKEN)
    private readonly redisClient: Redis,
  ) {}

  /**
   * Add order to order book sorted set and store order data in hash
   */
  async addOrderToBook(
    tradingPairId: string,
    orderId: string,
    side: OrderSide,
    price: string,
    orderData: Record<string, string | number>,
  ): Promise<void> {
    const key = this.getOrderBookKey(tradingPairId, side);
    const score =
      side === OrderSide.BUY
        ? -parseFloat(price) // Negative for highest price first (bids)
        : parseFloat(price); // Positive for lowest price first (asks)

    // Use pipeline for atomic operations
    const pipeline = this.redisClient.pipeline();

    // Store order data in hash
    const orderDataKey = this.getOrderDataKey(orderId);
    const flattenedData: string[] = [];
    for (const [field, value] of Object.entries(orderData)) {
      flattenedData.push(field, String(value));
    }
    pipeline.hset(orderDataKey, ...flattenedData);

    // Add to sorted set
    pipeline.zadd(key, score, orderId);

    await pipeline.exec();

    this.logger.debug(
      `Order added to book: pair=${tradingPairId}, side=${side}, orderId=${orderId}, price=${price}`,
    );
  }

  /**
   * Remove order from order book and delete order data
   */
  async removeOrderFromBook(
    tradingPairId: string,
    orderId: string,
    side: OrderSide,
  ): Promise<void> {
    const key = this.getOrderBookKey(tradingPairId, side);
    const orderDataKey = this.getOrderDataKey(orderId);

    // Use pipeline for atomic operations
    const pipeline = this.redisClient.pipeline();
    pipeline.zrem(key, orderId);
    pipeline.del(orderDataKey);

    await pipeline.exec();

    this.logger.debug(
      `Order removed from book: pair=${tradingPairId}, orderId=${orderId}`,
    );
  }

  /**
   * Update order field in hash (typically used for remainingQuantity)
   */
  async updateOrderField(
    orderId: string,
    field: string,
    value: string,
  ): Promise<void> {
    await this.redisClient.hset(this.getOrderDataKey(orderId), field, value);

    this.logger.debug(
      `Order field updated: orderId=${orderId}, field=${field}, value=${value}`,
    );
  }

  /**
   * Get order data from hash
   */
  async getOrderData(orderId: string): Promise<Record<string, string> | null> {
    const data = await this.redisClient.hgetall(this.getOrderDataKey(orderId));

    if (!data || Object.keys(data).length === 0) {
      return null;
    }

    return data;
  }

  /**
   * Get orders from sorted set by range
   */
  async getOrdersByRange(
    tradingPairId: string,
    side: OrderSide,
    start: number,
    stop: number,
  ): Promise<string[]> {
    const key = this.getOrderBookKey(tradingPairId, side);
    return await this.redisClient.zrange(key, start, stop);
  }

  /**
   * Get multiple order data in a single pipeline operation
   */
  async getMultipleOrderData(
    orderIds: string[],
  ): Promise<Array<Record<string, string> | null>> {
    if (orderIds.length === 0) {
      return [];
    }

    const pipeline = this.redisClient.pipeline();

    for (const orderId of orderIds) {
      pipeline.hgetall(this.getOrderDataKey(orderId));
    }

    const results = await pipeline.exec();

    if (!results) {
      return [];
    }

    return results.map(([err, data]) => {
      if (err || !data || Object.keys(data as any).length === 0) {
        return null;
      }
      return data as Record<string, string>;
    });
  }

  /**
   * Get all orders from a side of the order book
   */
  async getAllOrdersFromSide(
    tradingPairId: string,
    side: OrderSide,
  ): Promise<string[]> {
    const key = this.getOrderBookKey(tradingPairId, side);
    return await this.redisClient.zrange(key, 0, -1);
  }

  /**
   * Get order book key for a trading pair and side
   */
  private getOrderBookKey(tradingPairId: string, side: OrderSide): string {
    return `orderbook:${tradingPairId}:${side}`;
  }

  /**
   * Get order data key for an order ID
   */
  private getOrderDataKey(orderId: string): string {
    return `order:${orderId}`;
  }

  /**
   * Clear all orders from order book (useful for testing/admin operations)
   */
  async clearOrderBook(tradingPairId: string): Promise<void> {
    const buyKey = this.getOrderBookKey(tradingPairId, OrderSide.BUY);
    const sellKey = this.getOrderBookKey(tradingPairId, OrderSide.SELL);

    // Get all order IDs
    const buyOrderIds = await this.redisClient.zrange(buyKey, 0, -1);
    const sellOrderIds = await this.redisClient.zrange(sellKey, 0, -1);

    const pipeline = this.redisClient.pipeline();

    // Delete all order data
    for (const orderId of [...buyOrderIds, ...sellOrderIds]) {
      pipeline.del(this.getOrderDataKey(orderId));
    }

    // Delete sorted sets
    pipeline.del(buyKey);
    pipeline.del(sellKey);

    await pipeline.exec();

    this.logger.log(`Order book cleared for trading pair: ${tradingPairId}`);
  }
}
