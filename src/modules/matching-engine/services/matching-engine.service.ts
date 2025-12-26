import { Injectable, Logger } from '@nestjs/common';
import { OrderSide, OrderType } from 'src/common/enums/exchange.enums';
import { OrderBookService } from './order-book.service';
import { v4 as uuidv4 } from 'uuid';
import { RedisStreamProducerService } from 'src/redis/services/redis-stream-producer.service';

interface OrderData {
  orderId: string;
  userId: string;
  tradingPairId: string;
  side: OrderSide;
  type: OrderType;
  price?: string;
  quantity: string;
  baseCryptoId: string;
  quoteCryptoId: string;
}

interface OpenOrderData {
  orderId: string;
  userId: string;
  tradingPairId: string;
  side: OrderSide;
  type: OrderType;
  price: string | null;
  quantity: string;
  filledQuantity: string;
  remainingQuantity: string;
  status: string;
  createdAt: string;
}

interface TradeData {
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
}

@Injectable()
export class MatchingEngineService {
  private readonly logger = new Logger(MatchingEngineService.name);
  //   private readonly exchangeServiceUrl: string;

  constructor(
    private readonly orderBookService: OrderBookService,
    private readonly redisStreamProducer: RedisStreamProducerService,
  ) {
    // this.exchangeServiceUrl =
    //   process.env.EXCHANGE_SERVICE_URL || 'http://localhost:3000';
  }

  async processOrder(orderData: OrderData) {
    this.logger.log(
      `Processing order: ${orderData.orderId}, type=${orderData.type}`,
    );

    if (orderData.type === OrderType.MARKET) {
      await this.processMarketOrder(orderData);
    } else {
      await this.processLimitOrder(orderData);
    }
  }

  private async processMarketOrder(orderData: OrderData) {
    let remainingQuantity = parseFloat(orderData.quantity);
    const trades: TradeData[] = [];

    while (remainingQuantity > 0) {
      // Get matching orders from opposite side
      const matchingOrders = await this.orderBookService.getMatchingOrders(
        orderData.tradingPairId,
        orderData.side,
        10,
      );

      if (matchingOrders.length === 0) {
        this.logger.warn(
          `No matching orders for market order ${orderData.orderId}, remaining: ${remainingQuantity}`,
        );
        break;
      }

      // Match with best order
      const bestOrder = matchingOrders[0];
      const matchPrice = parseFloat(bestOrder.price);
      const availableQuantity = parseFloat(bestOrder.remainingQuantity);
      const matchQuantity = Math.min(remainingQuantity, availableQuantity);

      // Create trade
      const trade = await this.executeTrade(
        orderData,
        bestOrder,
        matchPrice.toString(),
        matchQuantity.toString(),
      );
      trades.push(trade);

      // Update quantities
      remainingQuantity -= matchQuantity;
      const newRemainingQuantity = availableQuantity - matchQuantity;

      if (newRemainingQuantity <= 0) {
        // Remove filled order from book
        await this.orderBookService.removeOrder(
          orderData.tradingPairId,
          bestOrder.orderId,
          orderData.side === OrderSide.BUY ? OrderSide.SELL : OrderSide.BUY,
        );
      } else {
        // Update order quantity
        await this.orderBookService.updateOrderQuantity(
          bestOrder.orderId,
          newRemainingQuantity.toString(),
        );
      }
    }

    if (trades.length > 0) {
      this.logger.log(
        `Market order ${orderData.orderId} matched with ${trades.length} trades`,
      );
    }
  }

  private async processLimitOrder(orderData: OrderData) {
    this.logger.verbose('inside process limit order method');
    let remainingQuantity = parseFloat(orderData.quantity);
    const orderPrice = parseFloat(orderData.price!);
    const trades: TradeData[] = [];

    // Try to match immediately
    while (remainingQuantity > 0) {
      const matchingOrders = await this.orderBookService.getMatchingOrders(
        orderData.tradingPairId,
        orderData.side,
        10,
      );
      console.log('matchingOrders', matchingOrders);
      console.log('matchingOrders', matchingOrders.length === 0);

      if (matchingOrders.length === 0) {
        break;
      }

      const bestOrder = matchingOrders[0];
      const bestPrice = parseFloat(bestOrder.price);

      // Check if prices cross
      const canMatch =
        orderData.side === OrderSide.BUY
          ? orderPrice >= bestPrice
          : orderPrice <= bestPrice;

      if (!canMatch) {
        break;
      }

      // Match at the best order's price (price-time priority)
      const matchPrice = bestPrice;
      const availableQuantity = parseFloat(bestOrder.remainingQuantity);
      const matchQuantity = Math.min(remainingQuantity, availableQuantity);

      this.logger.debug('running executeTrade');
      // Create trade
      const trade = await this.executeTrade(
        orderData,
        bestOrder,
        matchPrice.toString(),
        matchQuantity.toString(),
      );
      trades.push(trade);

      // Update quantities
      remainingQuantity -= matchQuantity;
      const newRemainingQuantity = availableQuantity - matchQuantity;

      if (newRemainingQuantity <= 0) {
        // Remove filled order from book
        await this.orderBookService.removeOrder(
          orderData.tradingPairId,
          bestOrder.orderId,
          orderData.side === OrderSide.BUY ? OrderSide.SELL : OrderSide.BUY,
        );
      } else {
        // Update order quantity
        await this.orderBookService.updateOrderQuantity(
          bestOrder.orderId,
          newRemainingQuantity.toString(),
        );
      }
    }

    // If there's remaining quantity, add to order book
    if (remainingQuantity > 0) {
      this.logger.debug('adding to the orderbook');
      await this.orderBookService.addOrder(
        orderData.tradingPairId,
        orderData.orderId,
        orderData.userId,
        orderData.side,
        orderData.price!,
        remainingQuantity.toString(),
      );

      this.logger.log(
        `Limit order ${orderData.orderId} partially filled, added to book with qty=${remainingQuantity}`,
      );
    }

    if (trades.length > 0) {
      this.logger.log(
        `Limit order ${orderData.orderId} matched with ${trades.length} trades`,
      );
    }
  }

  private async executeTrade(
    takerOrder: OrderData,
    makerOrder: { orderId: string; userId: string },
    price: string,
    quantity: string,
  ): Promise<TradeData> {
    const tradeId = uuidv4();
    const buyOrderId =
      takerOrder.side === OrderSide.BUY
        ? takerOrder.orderId
        : makerOrder.orderId;
    const sellOrderId =
      takerOrder.side === OrderSide.SELL
        ? takerOrder.orderId
        : makerOrder.orderId;
    const buyerId =
      takerOrder.side === OrderSide.BUY ? takerOrder.userId : makerOrder.userId;
    const sellerId =
      takerOrder.side === OrderSide.SELL
        ? takerOrder.userId
        : makerOrder.userId;

    // Calculate fees (0.1% for both sides)
    const feeRate = 0.001;
    const baseAmount = parseFloat(quantity);
    const quoteAmount = parseFloat(price) * baseAmount;
    const buyerFee = (baseAmount * feeRate).toString();
    const sellerFee = (quoteAmount * feeRate).toString();

    const tradeData = {
      tradeId,
      tradingPairId: takerOrder.tradingPairId,
      buyOrderId,
      sellOrderId,
      buyerId,
      sellerId,
      price,
      quantity,
      buyerFee,
      sellerFee,
      baseCryptoId: takerOrder.baseCryptoId,
      quoteCryptoId: takerOrder.quoteCryptoId,
      executedAt: new Date().toISOString(),
    };

    // Publish trade executed event
    await this.publishTradeExecutedEvent(tradeData);

    this.logger.log(
      `Trade executed: id=${tradeId}, price=${price}, quantity=${quantity}`,
    );

    return tradeData;
  }

  async cancelOrder(tradingPairId: string, orderId: string, side: OrderSide) {
    await this.orderBookService.removeOrder(tradingPairId, orderId, side);
    this.logger.log(`Order cancelled and removed from book: ${orderId}`);
  }

  async getOrderBook(tradingPairId: string, depth?: number) {
    return await this.orderBookService.getOrderBook(tradingPairId, depth);
  }

  async getMarketDepth(tradingPairId: string) {
    return await this.orderBookService.getMarketDepth(tradingPairId);
  }

  private async publishTradeExecutedEvent(tradeData: TradeData) {
    try {
      await this.redisStreamProducer.publishTradeExecutedEvent(tradeData);

      this.logger.verbose(
        `Published trade executed event for trade ${tradeData.tradeId}`,
      );
    } catch (error) {
      this.logger.error('Failed to publish trade executed event:', error);
      throw error;
    }
  }
}
