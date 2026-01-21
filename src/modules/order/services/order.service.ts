import { Injectable, Logger } from '@nestjs/common';
import {
  OrderSide,
  OrderStatus,
  OrderType,
} from 'src/common/enums/exchange.enums';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { OrderRepository } from '../repositories/order.repository';
import { TradeRepository } from 'src/modules/trade/repositories/trade.repository';
import { CreateOrderDto } from '../dto/create-order.dto';
import { OrderEntity } from '../entities/order.entity';
import { TradeEntity } from 'src/modules/trade/entities/trade.entity';
import { RedisStreamProducerService } from 'src/redis/services/redis-stream-producer.service';
import { OrderBookService } from 'src/modules/matching-engine/services/order-book.service';
import { MatchingEngineService } from 'src/modules/matching-engine/services/matching-engine.service';

interface TradingPair {
  id: number;
  baseCryptoId: number;
  quoteCryptoId: number;
  matchingStrategy: string;
}

@Injectable()
export class OrderService {
  private readonly logger = new Logger(OrderService.name);

  constructor(
    private readonly orderRepository: OrderRepository,
    private readonly tradeRepository: TradeRepository,
    private readonly redisStreamProducer: RedisStreamProducerService,
    // private readonly orderbookService: OrderBookService,
    // private readonly matchingEgnineService: MatchingEngineService,
    @InjectDataSource()
    private readonly dataSource: DataSource,
  ) {}

  //create order
  async createOrder(dto?: CreateOrderDto): Promise<OrderEntity> {
    const TRADING_PAIR_ID = 1;

    // Use provided DTO or create default one
    const orderDto: CreateOrderDto = dto || {
      price: '24',
      quantity: '0.20000002',
      side: OrderSide.BUY,
      tradingPairId: '',
      type: OrderType.LIMIT,
    };

    // Prepare order data with business logic
    const orderData = {
      status: OrderStatus.OPEN,
      tradingPairId: TRADING_PAIR_ID,
      side: orderDto.side,
      type: orderDto.type,
      price: orderDto.type === OrderType.LIMIT ? orderDto.price : undefined,
      quantity: orderDto.quantity,
      filledQuantity: '0',
    };

    const orderCreated = await this.orderRepository.save(orderData);

    // TODO: Fetch trading pair from database based on TRADING_PAIR_ID
    // For now, using mock data
    const tradingPair: TradingPair = {
      id: TRADING_PAIR_ID,
      baseCryptoId: 1, // e.g., BTC
      quoteCryptoId: 2, // e.g., USDT
      matchingStrategy: 'local', // means should run at our own market
    };

    // Publish order created event
    console.time('publishOrderCreatedEvent');
    await this.publishOrderCreatedEvent(orderCreated, tradingPair);
    console.timeEnd('publishOrderCreatedEvent');

    return orderCreated;
  }

  // Simulate market orders with random buy/sell, prices, and quantities
  async simulateMarketOrders(
    count: number = 100,
    intervalSeconds: number = 2,
  ): Promise<void> {
    const TRADING_PAIR_ID = 1;
    const MIN_PRICE = 20;
    const MAX_PRICE = 30;
    const MIN_QUANTITY = 0.001;
    const MAX_QUANTITY = 0.1;

    this.logger.log(
      `Starting market simulation: ${count} orders, interval: ${intervalSeconds}s`,
    );

    for (let i = 0; i < count; i++) {
      // Generate random values
      const randomSide = Math.random() < 0.5 ? OrderSide.BUY : OrderSide.SELL;
      const randomPrice = (
        MIN_PRICE +
        Math.random() * (MAX_PRICE - MIN_PRICE)
      ).toFixed(2);
      const randomQuantity = (
        MIN_QUANTITY +
        Math.random() * (MAX_QUANTITY - MIN_QUANTITY)
      ).toFixed(6);

      const dto: CreateOrderDto = {
        price: randomPrice,
        quantity: randomQuantity,
        side: randomSide,
        tradingPairId: '',
        type: OrderType.LIMIT,
      };

      try {
        const order = await this.createOrder(dto);
        this.logger.log(
          `[${i + 1}/${count}] Order created: ${order.side} ${order.quantity} @ ${order.price} (ID: ${order.id})`,
        );
      } catch (error) {
        this.logger.error(`Failed to create order ${i + 1}/${count}:`, error);
      }

      // Wait for the specified interval (except for the last iteration)
      if (i < count - 1) {
        await new Promise((resolve) =>
          setTimeout(resolve, intervalSeconds * 1000),
        );
      }
    }

    this.logger.log('Market simulation completed');
  }
  private async publishOrderCreatedEvent(
    order: OrderEntity,
    tradingPair: TradingPair,
  ): Promise<void> {
    try {
      await this.redisStreamProducer.publishOrderCreatedEvent({
        orderId: order.id,
        tradingPairId: order.tradingPairId,
        side: order.side,
        type: order.type,
        price: order.price,
        quantity: order.quantity,
        baseCryptoId: tradingPair.baseCryptoId,
        quoteCryptoId: tradingPair.quoteCryptoId,
        matchingStrategy: tradingPair.matchingStrategy,
        createdAt: order.createdAt.toISOString(),
      });

      this.logger.verbose(
        `Published order created event for order ${order.id}`,
      );
    } catch (error) {
      this.logger.error('Failed to publish order created event:', error);
      throw error;
    }
  }

  // Called by event consumer when trade is executed
  async handleTradeExecution(tradeData: {
    tradeId: string;
    buyOrderId: string;
    sellOrderId: string;
    price: string;
    quantity: string;
    buyerId: string;
    sellerId: string;
    tradingPairId: string;
    buyerFee: string;
    sellerFee: string;
  }) {
    this.logger.debug('handle trade exec');
    // Check if trade already exists (idempotency)
    const existingTrade = await this.tradeRepository.findOne({
      where: { id: tradeData.tradeId },
    });

    if (existingTrade) {
      this.logger.warn(
        `Trade ${tradeData.tradeId} already exists, skipping duplicate`,
      );
      return;
    }

    await this.dataSource.transaction(async (manager) => {
      // Get repositories from transaction manager
      const tradeRepo = manager.getRepository(TradeEntity);
      const orderRepo = manager.getRepository(OrderEntity);

      // Create trade record using repository pattern
      const trade = tradeRepo.create({
        id: tradeData.tradeId,
        tradingPairId: tradeData.tradingPairId,
        buyOrderId: tradeData.buyOrderId,
        sellOrderId: tradeData.sellOrderId,
        price: tradeData.price,
        quantity: tradeData.quantity,
        // buyerId: tradeData.buyerId,
        // sellerId: tradeData.sellerId,
        buyerFee: tradeData.buyerFee,
        sellerFee: tradeData.sellerFee,
      });

      await tradeRepo.save(trade);

      // Update buy order using repository
      const buyOrder = await orderRepo.findOne({
        where: { id: tradeData.buyOrderId },
      });

      if (buyOrder) {
        const newFilledQty =
          parseFloat(buyOrder.filledQuantity) + parseFloat(tradeData.quantity);
        buyOrder.filledQuantity = newFilledQty.toString();

        if (newFilledQty >= parseFloat(buyOrder.quantity)) {
          buyOrder.status = OrderStatus.FILLED;
        } else {
          buyOrder.status = OrderStatus.PARTIALLY_FILLED;
        }

        await orderRepo.save(buyOrder);
      }

      // Update sell order using repository
      const sellOrder = await orderRepo.findOne({
        where: { id: tradeData.sellOrderId },
      });

      if (sellOrder) {
        const newFilledQty =
          parseFloat(sellOrder.filledQuantity) + parseFloat(tradeData.quantity);
        sellOrder.filledQuantity = newFilledQty.toString();

        if (newFilledQty >= parseFloat(sellOrder.quantity)) {
          sellOrder.status = OrderStatus.FILLED;
        } else {
          sellOrder.status = OrderStatus.PARTIALLY_FILLED;
        }

        await orderRepo.save(sellOrder);
      }
    });

    this.logger.verbose(
      `Trade executed: id=${tradeData.tradeId}, quantity=${tradeData.quantity}`,
    );
  }

  // cancel order
  // get orderbook
}
