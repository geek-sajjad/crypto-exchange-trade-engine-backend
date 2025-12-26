import { Injectable, Inject, Logger } from '@nestjs/common';
import { OrderSide } from 'src/common.enums';
import { RedisClientType } from 'redis';

interface OrderBookEntry {
  orderId: string;
  userId: string;
  price: string;
  quantity: string;
  remainingQuantity: string;
  timestamp: number;
}

@Injectable()
export class OrderBookService {
  private readonly logger = new Logger(OrderBookService.name);

  constructor(
    @Inject('REDIS_CLIENT')
    private readonly redisClient: RedisClientType,
  ) {}

  // Add order to order book
  async addOrder(
    tradingPairId: string,
    orderId: string,
    userId: string,
    side: OrderSide,
    price: string,
    quantity: string,
  ) {
    try {
      console.log('inside addOrder to orderbook');

      const orderData: OrderBookEntry = {
        orderId,
        userId,
        price,
        quantity,
        remainingQuantity: quantity,
        timestamp: Date.now(),
      };

      const key = this.getOrderBookKey(tradingPairId, side);
      console.log('key', key);
      const score =
        side === OrderSide.BUY
          ? -parseFloat(price) // Negative for highest price first (bids)
          : parseFloat(price); // Positive for lowest price first (asks)

      console.log('score', score);
      console.log('orderData', orderData);
      // Store order data
      await this.redisClient.hSet(
        this.getOrderDataKey(orderId),
        // orderData as unknown as Record<string, string>,
        {
          orderId: orderData.orderId,
          price: orderData.price,
          quantity: orderData.quantity,
          remainingQuantity: orderData.remainingQuantity,
        },
      );

      // Add to sorted set
      await this.redisClient.zAdd(key, {
        score,
        value: orderId,
      });

      this.logger.log(
        `Order added to book: pair=${tradingPairId}, side=${side}, orderId=${orderId}, price=${price}`,
      );
    } catch (error) {
      this.logger.error('error while adding to orderbook', error);
    }
  }

  // Remove order from order book
  async removeOrder(tradingPairId: string, orderId: string, side: OrderSide) {
    const key = this.getOrderBookKey(tradingPairId, side);

    await this.redisClient.zRem(key, orderId);
    await this.redisClient.del(this.getOrderDataKey(orderId));

    this.logger.log(
      `Order removed from book: pair=${tradingPairId}, orderId=${orderId}`,
    );
  }

  // Update order remaining quantity
  async updateOrderQuantity(orderId: string, remainingQuantity: string) {
    await this.redisClient.hSet(
      this.getOrderDataKey(orderId),
      'remainingQuantity',
      remainingQuantity,
    );
  }

  // Get best matching orders (opposite side)
  async getMatchingOrders(
    tradingPairId: string,
    side: OrderSide,
    limit: number = 10,
  ): Promise<OrderBookEntry[]> {
    // If buying, get best asks (sellers). If selling, get best bids (buyers)
    const oppositeSide =
      side === OrderSide.BUY ? OrderSide.SELL : OrderSide.BUY;
    const key = this.getOrderBookKey(tradingPairId, oppositeSide);

    // Get orders from sorted set (lowest score first for both)
    const orderIds = await this.redisClient.zRange(key, 0, limit - 1);

    const orders: OrderBookEntry[] = [];
    for (const orderId of orderIds) {
      const orderData = await this.redisClient.hGetAll(
        this.getOrderDataKey(orderId),
      );
      if (orderData && orderData.orderId) {
        orders.push(orderData as unknown as OrderBookEntry);
      }
    }

    return orders;
  }

  // Get order book for display
  async getOrderBook(tradingPairId: string, depth: number = 20) {
    const bidsKey = this.getOrderBookKey(tradingPairId, OrderSide.BUY);
    const asksKey = this.getOrderBookKey(tradingPairId, OrderSide.SELL);

    // Get bids (highest price first)
    const bidIds = await this.redisClient.zRange(bidsKey, 0, depth - 1);
    const bids = await this.aggregateOrders(bidIds);

    // Get asks (lowest price first)
    const askIds = await this.redisClient.zRange(asksKey, 0, depth - 1);
    const asks = await this.aggregateOrders(askIds);

    return {
      tradingPairId,
      bids,
      asks,
      timestamp: new Date().toISOString(),
    };
  }

  // Get market depth
  async getMarketDepth(tradingPairId: string) {
    const bidsKey = this.getOrderBookKey(tradingPairId, OrderSide.BUY);
    const asksKey = this.getOrderBookKey(tradingPairId, OrderSide.SELL);

    // Get all bids and asks
    const bidIds = await this.redisClient.zRange(bidsKey, 0, -1);
    const askIds = await this.redisClient.zRange(asksKey, 0, -1);

    let totalBidVolume = 0;
    let totalAskVolume = 0;
    let bestBid = '0';
    let bestAsk = '0';

    // Calculate bid volume and best bid
    if (bidIds.length > 0) {
      const firstBidData = await this.redisClient.hGetAll(
        this.getOrderDataKey(bidIds[0]),
      );
      bestBid = firstBidData.price || '0';

      for (const bidId of bidIds) {
        const bidData = await this.redisClient.hGetAll(
          this.getOrderDataKey(bidId),
        );
        if (bidData && bidData.remainingQuantity) {
          totalBidVolume += parseFloat(bidData.remainingQuantity);
        }
      }
    }

    // Calculate ask volume and best ask
    if (askIds.length > 0) {
      const firstAskData = await this.redisClient.hGetAll(
        this.getOrderDataKey(askIds[0]),
      );
      bestAsk = firstAskData.price || '0';

      for (const askId of askIds) {
        const askData = await this.redisClient.hGetAll(
          this.getOrderDataKey(askId),
        );
        if (askData && askData.remainingQuantity) {
          totalAskVolume += parseFloat(askData.remainingQuantity);
        }
      }
    }

    const spread =
      bestBid !== '0' && bestAsk !== '0'
        ? (parseFloat(bestAsk) - parseFloat(bestBid)).toString()
        : '0';

    return {
      tradingPairId,
      totalBidVolume: totalBidVolume.toString(),
      totalAskVolume: totalAskVolume.toString(),
      bestBid,
      bestAsk,
      spread,
    };
  }

  private async aggregateOrders(orderIds: string[]) {
    const priceMap = new Map<string, { quantity: number; count: number }>();

    for (const orderId of orderIds) {
      const orderData = await this.redisClient.hGetAll(
        this.getOrderDataKey(orderId),
      );
      if (orderData && orderData.price) {
        const price = orderData.price;
        const quantity = parseFloat(orderData.remainingQuantity || '0');

        if (priceMap.has(price)) {
          const existing = priceMap.get(price)!;
          existing.quantity += quantity;
          existing.count += 1;
        } else {
          priceMap.set(price, { quantity, count: 1 });
        }
      }
    }

    return Array.from(priceMap.entries()).map(([price, data]) => ({
      price,
      quantity: data.quantity.toString(),
      orderCount: data.count,
    }));
  }

  private getOrderBookKey(tradingPairId: string, side: OrderSide): string {
    return `orderbook:${tradingPairId}:${side}`;
  }

  private getOrderDataKey(orderId: string): string {
    return `order:${orderId}`;
  }
}
