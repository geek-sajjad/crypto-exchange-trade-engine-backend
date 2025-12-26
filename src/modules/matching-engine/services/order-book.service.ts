import { Injectable, Logger } from '@nestjs/common';
import { OrderSide } from 'src/common/enums/exchange.enums';
import { RedisOrderBookDataService } from 'src/redis/services/redis-orderbook-data.service';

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

  constructor(private readonly redisOrderBookData: RedisOrderBookDataService) {}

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
      this.logger.debug('Adding order to orderbook');

      const orderData = {
        orderId,
        userId,
        price,
        quantity,
        remainingQuantity: quantity,
        timestamp: Date.now(),
      };

      await this.redisOrderBookData.addOrderToBook(
        tradingPairId,
        orderId,
        side,
        price,
        orderData,
      );

      this.logger.log(
        `Order added to book: pair=${tradingPairId}, side=${side}, orderId=${orderId}, price=${price}`,
      );
    } catch (error) {
      this.logger.error('Error while adding to orderbook', error);
      throw error;
    }
  }

  // Remove order from order book
  async removeOrder(tradingPairId: string, orderId: string, side: OrderSide) {
    await this.redisOrderBookData.removeOrderFromBook(
      tradingPairId,
      orderId,
      side,
    );

    this.logger.log(
      `Order removed from book: pair=${tradingPairId}, orderId=${orderId}`,
    );
  }

  // Update order remaining quantity
  async updateOrderQuantity(orderId: string, remainingQuantity: string) {
    await this.redisOrderBookData.updateOrderField(
      orderId,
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

    // Get orders from sorted set (lowest score first for both)
    const orderIds = await this.redisOrderBookData.getOrdersByRange(
      tradingPairId,
      oppositeSide,
      0,
      limit - 1,
    );

    const ordersData =
      await this.redisOrderBookData.getMultipleOrderData(orderIds);

    const orders: OrderBookEntry[] = [];
    for (const orderData of ordersData) {
      if (orderData && orderData.orderId) {
        orders.push(orderData as unknown as OrderBookEntry);
      }
    }

    return orders;
  }

  // Get order book for display
  async getOrderBook(tradingPairId: string, depth: number = 20) {
    // Get bids (highest price first)
    const bidIds = await this.redisOrderBookData.getOrdersByRange(
      tradingPairId,
      OrderSide.BUY,
      0,
      depth - 1,
    );
    const bids = await this.aggregateOrders(bidIds);

    // Get asks (lowest price first)
    const askIds = await this.redisOrderBookData.getOrdersByRange(
      tradingPairId,
      OrderSide.SELL,
      0,
      depth - 1,
    );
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
    // Get all bids and asks
    const bidIds = await this.redisOrderBookData.getAllOrdersFromSide(
      tradingPairId,
      OrderSide.BUY,
    );
    const askIds = await this.redisOrderBookData.getAllOrdersFromSide(
      tradingPairId,
      OrderSide.SELL,
    );

    let totalBidVolume = 0;
    let totalAskVolume = 0;
    let bestBid = '0';
    let bestAsk = '0';

    // Calculate bid volume and best bid
    if (bidIds.length > 0) {
      const firstBidData = await this.redisOrderBookData.getOrderData(
        bidIds[0],
      );
      bestBid = firstBidData?.price || '0';

      const bidDataArray =
        await this.redisOrderBookData.getMultipleOrderData(bidIds);
      for (const bidData of bidDataArray) {
        if (bidData && bidData.remainingQuantity) {
          totalBidVolume += parseFloat(bidData.remainingQuantity);
        }
      }
    }

    // Calculate ask volume and best ask
    if (askIds.length > 0) {
      const firstAskData = await this.redisOrderBookData.getOrderData(
        askIds[0],
      );
      bestAsk = firstAskData?.price || '0';

      const askDataArray =
        await this.redisOrderBookData.getMultipleOrderData(askIds);
      for (const askData of askDataArray) {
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

    const ordersData =
      await this.redisOrderBookData.getMultipleOrderData(orderIds);

    for (const orderData of ordersData) {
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
}
