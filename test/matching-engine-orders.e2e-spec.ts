import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { AppModule } from '../src/app.module';
import { OrderService } from '../src/modules/order/services/order.service';
import { MatchingEngineService } from '../src/modules/matching-engine/services/matching-engine.service';
import { OrderBookService } from '../src/modules/matching-engine/services/order-book.service';
import { OrderRepository } from '../src/modules/order/repositories/order.repository';
import { TradeRepository } from '../src/modules/trade/repositories/trade.repository';
import {
  OrderSide,
  OrderType,
  OrderStatus,
} from '../src/common/enums/exchange.enums';
import { CreateOrderDto } from '../src/modules/order/dto/create-order.dto';
import { DataSource } from 'typeorm';
import Redis from 'ioredis';
import { REDIS_CLIENT_TOKEN } from 'src/redis';
import { wait } from './helpers/test-utils';

describe('Matching Engine and Orders (e2e)', () => {
  let app: INestApplication;
  let orderService: OrderService;
  let matchingEngineService: MatchingEngineService;
  let orderBookService: OrderBookService;
  let orderRepository: OrderRepository;
  let tradeRepository: TradeRepository;
  let dataSource: DataSource;
  let redis: Redis;

  const TRADING_PAIR_ID = '1';
  const TEST_USER_ID = 'test-user-1';


  let moduleFixture: TestingModule;
  beforeAll(async () => {
     moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.enableShutdownHooks();
    await app.init();

    // Get service instances
    orderService = moduleFixture.get<OrderService>(OrderService);
    matchingEngineService = moduleFixture.get<MatchingEngineService>(
      MatchingEngineService,
    );
    orderBookService = moduleFixture.get<OrderBookService>(OrderBookService);
    orderRepository = moduleFixture.get<OrderRepository>(OrderRepository);
    tradeRepository = moduleFixture.get<TradeRepository>(TradeRepository);
    dataSource = moduleFixture.get<DataSource>(DataSource);
    redis = moduleFixture.get<Redis>(REDIS_CLIENT_TOKEN);
    

  });

  afterAll(async () => {
    console.log("closing app")
    
    dataSource.destroy();
    redis.quit();
    await app.close();
    await moduleFixture.close()
  });

  beforeEach(async () => {
    // Clean up database before each test
    await dataSource.query('DELETE FROM trades');
    await dataSource.query('DELETE FROM orders');

    // Clean up Redis order book (if needed)
    // Note: You may need to add a method to clean Redis order book
  });

  describe('Order Creation', () => {
    it('should create a limit buy order', async () => {
      const orderDto: CreateOrderDto = {
        tradingPairId: TRADING_PAIR_ID,
        side: OrderSide.BUY,
        type: OrderType.LIMIT,
        price: '25.00',
        quantity: '1.0',
      };

      const order = await orderService.createOrder(orderDto);

      expect(order).toBeDefined();
      expect(order.id).toBeDefined();
      expect(order.side).toBe(OrderSide.BUY);
      expect(order.type).toBe(OrderType.LIMIT);
      expect(order.price).toBe('25.00');
      expect(order.quantity).toBe('1.0');
      expect(order.filledQuantity).toBe('0.000000000000000000');
      expect(order.status).toBe(OrderStatus.OPEN);
    });

    it('should create a limit sell order', async () => {
      const orderDto: CreateOrderDto = {
        tradingPairId: TRADING_PAIR_ID,
        side: OrderSide.SELL,
        type: OrderType.LIMIT,
        price: '26.00',
        quantity: '0.5',
      };

      const order = await orderService.createOrder(orderDto);

      expect(order).toBeDefined();
      expect(order.side).toBe(OrderSide.SELL);
      expect(order.type).toBe(OrderType.LIMIT);
      expect(order.price).toBe('26.00');
      expect(order.quantity).toBe('0.5');
      expect(order.status).toBe(OrderStatus.OPEN);
    });

    it('should create a market order', async () => {
      const orderDto: CreateOrderDto = {
        tradingPairId: TRADING_PAIR_ID,
        side: OrderSide.BUY,
        type: OrderType.MARKET,
        price: '0', // Market orders don't need price
        quantity: '1.0',
      };

      const order = await orderService.createOrder(orderDto);

      expect(order).toBeDefined();
      expect(order.type).toBe(OrderType.MARKET);
      expect(order.quantity).toBe('1.0');
    });
  });

  describe('Order Matching - Complete Fill', () => {
    it('should match a buy order with a sell order (complete fill)', async () => {
      // Wait a bit to ensure event processing completes
      // await new Promise((resolve) => setTimeout(resolve, 500));
      await wait(500)

      // Create a sell order first
      const sellOrderDto: CreateOrderDto = {
        tradingPairId: TRADING_PAIR_ID,
        side: OrderSide.SELL,
        type: OrderType.LIMIT,
        price: '25.00',
        quantity: '1.0',
      };
      const sellOrder = await orderService.createOrder(sellOrderDto);

      // Wait for event to be processed
      // await new Promise((resolve) => setTimeout(resolve, 500));
      await wait(500);

      // Create a matching buy order
      const buyOrderDto: CreateOrderDto = {
        tradingPairId: TRADING_PAIR_ID,
        side: OrderSide.BUY,
        type: OrderType.LIMIT,
        price: '25.00',
        quantity: '1.0',
      };
      const buyOrder = await orderService.createOrder(buyOrderDto);

      // Wait for matching to complete
      await wait(1000);

      // Check orders are filled
      const updatedBuyOrder = await orderRepository.findOne({
        where: { id: buyOrder.id },
      });
      const updatedSellOrder = await orderRepository.findOne({
        where: { id: sellOrder.id },
      });

      expect(updatedBuyOrder?.status).toBe(OrderStatus.FILLED);
      expect(updatedBuyOrder?.filledQuantity).toBe('1.0');
      expect(updatedSellOrder?.status).toBe(OrderStatus.FILLED);
      expect(updatedSellOrder?.filledQuantity).toBe('1.0');
    });

    // it('should create a trade record when orders match', async () => {
    //   await new Promise((resolve) => setTimeout(resolve, 500));

    //   // Create sell order
    //   const sellOrderDto: CreateOrderDto = {
    //     tradingPairId: TRADING_PAIR_ID,
    //     side: OrderSide.SELL,
    //     type: OrderType.LIMIT,
    //     price: '24.50',
    //     quantity: '0.5',
    //   };
    //   const sellOrder = await orderService.createOrder(sellOrderDto);

    //   await new Promise((resolve) => setTimeout(resolve, 500));

    //   // Create buy order
    //   const buyOrderDto: CreateOrderDto = {
    //     tradingPairId: TRADING_PAIR_ID,
    //     side: OrderSide.BUY,
    //     type: OrderType.LIMIT,
    //     price: '24.50',
    //     quantity: '0.5',
    //   };
    //   const buyOrder = await orderService.createOrder(buyOrderDto);

    //   // Wait for matching
    //   await new Promise((resolve) => setTimeout(resolve, 1000));

    //   // Check trade was created
    //   const trades = await dataSource.query(
    //     'SELECT * FROM trades WHERE buy_order_id = $1 AND sell_order_id = $2',
    //     [buyOrder.id, sellOrder.id],
    //   );

    //   expect(trades).toBeDefined();
    //   expect(trades.length).toBeGreaterThan(0);
    //   expect(trades[0].price).toBe('24.50');
    //   expect(trades[0].quantity).toBe('0.5');
    // });
  });

  // describe('Order Matching - Partial Fill', () => {
  //   it('should partially fill a larger buy order with smaller sell order', async () => {
  //     await new Promise((resolve) => setTimeout(resolve, 500));

  //     // Create a small sell order
  //     const sellOrderDto: CreateOrderDto = {
  //       tradingPairId: TRADING_PAIR_ID,
  //       side: OrderSide.SELL,
  //       type: OrderType.LIMIT,
  //       price: '26.00',
  //       quantity: '0.5',
  //     };
  //     const sellOrder = await orderService.createOrder(sellOrderDto);

  //     await new Promise((resolve) => setTimeout(resolve, 500));

  //     // Create a larger buy order
  //     const buyOrderDto: CreateOrderDto = {
  //       tradingPairId: TRADING_PAIR_ID,
  //       side: OrderSide.BUY,
  //       type: OrderType.LIMIT,
  //       price: '26.00',
  //       quantity: '1.0',
  //     };
  //     const buyOrder = await orderService.createOrder(buyOrderDto);

  //     // Wait for matching
  //     await new Promise((resolve) => setTimeout(resolve, 1000));

  //     // Check orders
  //     const updatedBuyOrder = await orderRepository.findOne({
  //       where: { id: buyOrder.id },
  //     });
  //     const updatedSellOrder = await orderRepository.findOne({
  //       where: { id: sellOrder.id },
  //     });

  //     expect(updatedSellOrder?.status).toBe(OrderStatus.FILLED);
  //     expect(updatedSellOrder?.filledQuantity).toBe('0.5');

  //     expect(updatedBuyOrder?.status).toBe(OrderStatus.PARTIALLY_FILLED);
  //     expect(updatedBuyOrder?.filledQuantity).toBe('0.5');
  //     expect(parseFloat(updatedBuyOrder!.remainingQuantity)).toBeCloseTo(
  //       0.5,
  //       6,
  //     );
  //   });

  //   it('should match multiple sell orders with a single large buy order', async () => {
  //     await new Promise((resolve) => setTimeout(resolve, 500));

  //     // Create multiple sell orders
  //     const sellOrder1Dto: CreateOrderDto = {
  //       tradingPairId: TRADING_PAIR_ID,
  //       side: OrderSide.SELL,
  //       type: OrderType.LIMIT,
  //       price: '27.00',
  //       quantity: '0.3',
  //     };
  //     const sellOrder1 = await orderService.createOrder(sellOrder1Dto);

  //     await new Promise((resolve) => setTimeout(resolve, 300));

  //     const sellOrder2Dto: CreateOrderDto = {
  //       tradingPairId: TRADING_PAIR_ID,
  //       side: OrderSide.SELL,
  //       type: OrderType.LIMIT,
  //       price: '27.00',
  //       quantity: '0.4',
  //     };
  //     const sellOrder2 = await orderService.createOrder(sellOrder2Dto);

  //     await new Promise((resolve) => setTimeout(resolve, 500));

  //     // Create a large buy order
  //     const buyOrderDto: CreateOrderDto = {
  //       tradingPairId: TRADING_PAIR_ID,
  //       side: OrderSide.BUY,
  //       type: OrderType.LIMIT,
  //       price: '27.00',
  //       quantity: '1.0',
  //     };
  //     const buyOrder = await orderService.createOrder(buyOrderDto);

  //     // Wait for matching
  //     await new Promise((resolve) => setTimeout(resolve, 1500));

  //     // Check all orders
  //     const updatedSellOrder1 = await orderRepository.findOne({
  //       where: { id: sellOrder1.id },
  //     });
  //     const updatedSellOrder2 = await orderRepository.findOne({
  //       where: { id: sellOrder2.id },
  //     });
  //     const updatedBuyOrder = await orderRepository.findOne({
  //       where: { id: buyOrder.id },
  //     });

  //     expect(updatedSellOrder1?.status).toBe(OrderStatus.FILLED);
  //     expect(updatedSellOrder2?.status).toBe(OrderStatus.FILLED);
  //     expect(updatedBuyOrder?.filledQuantity).toBe('0.7');
  //     expect(updatedBuyOrder?.status).toBe(OrderStatus.PARTIALLY_FILLED);
  //   });
  // });

  // describe('Order Book Operations', () => {
  //   it('should add a limit order to the order book', async () => {
  //     await new Promise((resolve) => setTimeout(resolve, 500));

  //     const sellOrderDto: CreateOrderDto = {
  //       tradingPairId: TRADING_PAIR_ID,
  //       side: OrderSide.SELL,
  //       type: OrderType.LIMIT,
  //       price: '30.00',
  //       quantity: '2.0',
  //     };
  //     await orderService.createOrder(sellOrderDto);

  //     await new Promise((resolve) => setTimeout(resolve, 1000));

  //     // Get order book
  //     const orderBook = await orderBookService.getOrderBook(
  //       TRADING_PAIR_ID,
  //       20,
  //     );

  //     expect(orderBook).toBeDefined();
  //     expect(orderBook.asks.length).toBeGreaterThan(0);

  //     const askAtPrice = orderBook.asks.find((ask) => ask.price === '30.00');
  //     expect(askAtPrice).toBeDefined();
  //     expect(parseFloat(askAtPrice!.quantity)).toBeGreaterThanOrEqual(2.0);
  //   });

  //   it('should return correct market depth', async () => {
  //     await new Promise((resolve) => setTimeout(resolve, 500));

  //     // Create buy orders
  //     await orderService.createOrder({
  //       tradingPairId: TRADING_PAIR_ID,
  //       side: OrderSide.BUY,
  //       type: OrderType.LIMIT,
  //       price: '24.00',
  //       quantity: '1.0',
  //     });

  //     await new Promise((resolve) => setTimeout(resolve, 300));

  //     // Create sell orders
  //     await orderService.createOrder({
  //       tradingPairId: TRADING_PAIR_ID,
  //       side: OrderSide.SELL,
  //       type: OrderType.LIMIT,
  //       price: '26.00',
  //       quantity: '1.5',
  //     });

  //     await new Promise((resolve) => setTimeout(resolve, 1000));

  //     // Get market depth
  //     const depth = await orderBookService.getMarketDepth(TRADING_PAIR_ID);

  //     expect(depth).toBeDefined();
  //     expect(depth.bestBid).toBe('24.00');
  //     expect(depth.bestAsk).toBe('26.00');
  //     expect(parseFloat(depth.spread)).toBeCloseTo(2.0, 2);
  //     expect(parseFloat(depth.totalBidVolume)).toBeGreaterThanOrEqual(1.0);
  //     expect(parseFloat(depth.totalAskVolume)).toBeGreaterThanOrEqual(1.5);
  //   });
  // });

  // describe('Price Matching Logic', () => {
  //   it('should match buy order when price is equal to sell order', async () => {
  //     await new Promise((resolve) => setTimeout(resolve, 500));

  //     const sellOrderDto: CreateOrderDto = {
  //       tradingPairId: TRADING_PAIR_ID,
  //       side: OrderSide.SELL,
  //       type: OrderType.LIMIT,
  //       price: '25.50',
  //       quantity: '1.0',
  //     };
  //     const sellOrder = await orderService.createOrder(sellOrderDto);

  //     await new Promise((resolve) => setTimeout(resolve, 500));

  //     const buyOrderDto: CreateOrderDto = {
  //       tradingPairId: TRADING_PAIR_ID,
  //       side: OrderSide.BUY,
  //       type: OrderType.LIMIT,
  //       price: '25.50',
  //       quantity: '1.0',
  //     };
  //     const buyOrder = await orderService.createOrder(buyOrderDto);

  //     await new Promise((resolve) => setTimeout(resolve, 1000));

  //     const updatedBuyOrder = await orderRepository.findOne({
  //       where: { id: buyOrder.id },
  //     });
  //     const updatedSellOrder = await orderRepository.findOne({
  //       where: { id: sellOrder.id },
  //     });

  //     expect(updatedBuyOrder?.status).toBe(OrderStatus.FILLED);
  //     expect(updatedSellOrder?.status).toBe(OrderStatus.FILLED);
  //   });

  //   it('should match buy order when price is higher than sell order', async () => {
  //     await new Promise((resolve) => setTimeout(resolve, 500));

  //     const sellOrderDto: CreateOrderDto = {
  //       tradingPairId: TRADING_PAIR_ID,
  //       side: OrderSide.SELL,
  //       type: OrderType.LIMIT,
  //       price: '25.00',
  //       quantity: '1.0',
  //     };
  //     const sellOrder = await orderService.createOrder(sellOrderDto);

  //     await new Promise((resolve) => setTimeout(resolve, 500));

  //     // Buy at higher price
  //     const buyOrderDto: CreateOrderDto = {
  //       tradingPairId: TRADING_PAIR_ID,
  //       side: OrderSide.BUY,
  //       type: OrderType.LIMIT,
  //       price: '26.00',
  //       quantity: '1.0',
  //     };
  //     const buyOrder = await orderService.createOrder(buyOrderDto);

  //     await new Promise((resolve) => setTimeout(resolve, 1000));

  //     const updatedBuyOrder = await orderRepository.findOne({
  //       where: { id: buyOrder.id },
  //     });
  //     const updatedSellOrder = await orderRepository.findOne({
  //       where: { id: sellOrder.id },
  //     });

  //     expect(updatedBuyOrder?.status).toBe(OrderStatus.FILLED);
  //     expect(updatedSellOrder?.status).toBe(OrderStatus.FILLED);

  //     // Check trade executed at seller's price (price-time priority)
  //     const trades = await dataSource.query(
  //       'SELECT * FROM trades WHERE buy_order_id = $1 AND sell_order_id = $2',
  //       [buyOrder.id, sellOrder.id],
  //     );
  //     expect(trades[0].price).toBe('25.00'); // Should match at seller's price
  //   });

  //   it('should NOT match when buy price is lower than sell price', async () => {
  //     await new Promise((resolve) => setTimeout(resolve, 500));

  //     const sellOrderDto: CreateOrderDto = {
  //       tradingPairId: TRADING_PAIR_ID,
  //       side: OrderSide.SELL,
  //       type: OrderType.LIMIT,
  //       price: '28.00',
  //       quantity: '1.0',
  //     };
  //     const sellOrder = await orderService.createOrder(sellOrderDto);

  //     await new Promise((resolve) => setTimeout(resolve, 500));

  //     // Buy at lower price
  //     const buyOrderDto: CreateOrderDto = {
  //       tradingPairId: TRADING_PAIR_ID,
  //       side: OrderSide.BUY,
  //       type: OrderType.LIMIT,
  //       price: '27.00',
  //       quantity: '1.0',
  //     };
  //     const buyOrder = await orderService.createOrder(buyOrderDto);

  //     await new Promise((resolve) => setTimeout(resolve, 1000));

  //     const updatedBuyOrder = await orderRepository.findOne({
  //       where: { id: buyOrder.id },
  //     });
  //     const updatedSellOrder = await orderRepository.findOne({
  //       where: { id: sellOrder.id },
  //     });

  //     // Both orders should remain open
  //     expect(updatedBuyOrder?.status).toBe(OrderStatus.OPEN);
  //     expect(updatedSellOrder?.status).toBe(OrderStatus.OPEN);
  //     expect(updatedBuyOrder?.filledQuantity).toBe('0');
  //     expect(updatedSellOrder?.filledQuantity).toBe('0');
  //   });
  // });

  // describe('Trade Fee Calculation', () => {
  //   it('should calculate and store trade fees', async () => {
  //     await new Promise((resolve) => setTimeout(resolve, 500));

  //     const sellOrderDto: CreateOrderDto = {
  //       tradingPairId: TRADING_PAIR_ID,
  //       side: OrderSide.SELL,
  //       type: OrderType.LIMIT,
  //       price: '100.00',
  //       quantity: '1.0',
  //     };
  //     const sellOrder = await orderService.createOrder(sellOrderDto);

  //     await new Promise((resolve) => setTimeout(resolve, 500));

  //     const buyOrderDto: CreateOrderDto = {
  //       tradingPairId: TRADING_PAIR_ID,
  //       side: OrderSide.BUY,
  //       type: OrderType.LIMIT,
  //       price: '100.00',
  //       quantity: '1.0',
  //     };
  //     const buyOrder = await orderService.createOrder(buyOrderDto);

  //     await new Promise((resolve) => setTimeout(resolve, 1000));

  //     // Check trade fees (0.1% = 0.001 rate)
  //     const trades = await dataSource.query(
  //       'SELECT * FROM trades WHERE buy_order_id = $1 AND sell_order_id = $2',
  //       [buyOrder.id, sellOrder.id],
  //     );

  //     expect(trades).toBeDefined();
  //     expect(trades.length).toBeGreaterThan(0);

  //     const trade = trades[0];
  //     const expectedBuyerFee = parseFloat(trade.quantity) * 0.001; // 0.1% of quantity
  //     const expectedSellerFee =
  //       parseFloat(trade.price) * parseFloat(trade.quantity) * 0.001; // 0.1% of total value

  //     expect(parseFloat(trade.buyer_fee)).toBeCloseTo(expectedBuyerFee, 6);
  //     expect(parseFloat(trade.seller_fee)).toBeCloseTo(expectedSellerFee, 6);
  //   });
  // });

  // describe('Order Status Transitions', () => {
  //   it('should transition order from OPEN to PARTIALLY_FILLED to FILLED', async () => {
  //     await new Promise((resolve) => setTimeout(resolve, 500));

  //     // Create a buy order
  //     const buyOrderDto: CreateOrderDto = {
  //       tradingPairId: TRADING_PAIR_ID,
  //       side: OrderSide.BUY,
  //       type: OrderType.LIMIT,
  //       price: '30.00',
  //       quantity: '2.0',
  //     };
  //     const buyOrder = await orderService.createOrder(buyOrderDto);

  //     await new Promise((resolve) => setTimeout(resolve, 500));

  //     // Check initial status
  //     let updatedOrder = await orderRepository.findOne({
  //       where: { id: buyOrder.id },
  //     });
  //     expect(updatedOrder?.status).toBe(OrderStatus.OPEN);

  //     // Partially fill with first sell order
  //     const sellOrder1Dto: CreateOrderDto = {
  //       tradingPairId: TRADING_PAIR_ID,
  //       side: OrderSide.SELL,
  //       type: OrderType.LIMIT,
  //       price: '30.00',
  //       quantity: '1.0',
  //     };
  //     await orderService.createOrder(sellOrder1Dto);

  //     await new Promise((resolve) => setTimeout(resolve, 1000));

  //     updatedOrder = await orderRepository.findOne({
  //       where: { id: buyOrder.id },
  //     });
  //     expect(updatedOrder?.status).toBe(OrderStatus.PARTIALLY_FILLED);
  //     expect(updatedOrder?.filledQuantity).toBe('1.0');

  //     // Complete fill with second sell order
  //     const sellOrder2Dto: CreateOrderDto = {
  //       tradingPairId: TRADING_PAIR_ID,
  //       side: OrderSide.SELL,
  //       type: OrderType.LIMIT,
  //       price: '30.00',
  //       quantity: '1.0',
  //     };
  //     await orderService.createOrder(sellOrder2Dto);

  //     await new Promise((resolve) => setTimeout(resolve, 1000));

  //     updatedOrder = await orderRepository.findOne({
  //       where: { id: buyOrder.id },
  //     });
  //     expect(updatedOrder?.status).toBe(OrderStatus.FILLED);
  //     expect(updatedOrder?.filledQuantity).toBe('2.0');
  //   });
  // });

  // describe('Order Book Price Priority', () => {
  //   it('should match with best price first (lowest ask for buy orders)', async () => {
  //     await new Promise((resolve) => setTimeout(resolve, 500));

  //     // Create multiple sell orders at different prices
  //     const highPriceSellDto: CreateOrderDto = {
  //       tradingPairId: TRADING_PAIR_ID,
  //       side: OrderSide.SELL,
  //       type: OrderType.LIMIT,
  //       price: '32.00',
  //       quantity: '1.0',
  //     };
  //     const highPriceSell = await orderService.createOrder(highPriceSellDto);

  //     await new Promise((resolve) => setTimeout(resolve, 300));

  //     const lowPriceSellDto: CreateOrderDto = {
  //       tradingPairId: TRADING_PAIR_ID,
  //       side: OrderSide.SELL,
  //       type: OrderType.LIMIT,
  //       price: '31.00',
  //       quantity: '1.0',
  //     };
  //     const lowPriceSell = await orderService.createOrder(lowPriceSellDto);

  //     await new Promise((resolve) => setTimeout(resolve, 500));

  //     // Create a buy order that can match both
  //     const buyOrderDto: CreateOrderDto = {
  //       tradingPairId: TRADING_PAIR_ID,
  //       side: OrderSide.BUY,
  //       type: OrderType.LIMIT,
  //       price: '32.00',
  //       quantity: '1.0',
  //     };
  //     const buyOrder = await orderService.createOrder(buyOrderDto);

  //     await new Promise((resolve) => setTimeout(resolve, 1000));

  //     // Should match with lower price sell order first
  //     const updatedLowPriceSell = await orderRepository.findOne({
  //       where: { id: lowPriceSell.id },
  //     });
  //     const updatedHighPriceSell = await orderRepository.findOne({
  //       where: { id: highPriceSell.id },
  //     });

  //     expect(updatedLowPriceSell?.status).toBe(OrderStatus.FILLED);
  //     expect(updatedHighPriceSell?.status).toBe(OrderStatus.OPEN); // Should still be open

  //     // Verify trade executed at best price
  //     const trades = await dataSource.query(
  //       'SELECT * FROM trades WHERE buy_order_id = $1',
  //       [buyOrder.id],
  //     );
  //     expect(trades[0].price).toBe('31.00');
  //   });
  // });

  // describe('Concurrent Order Processing', () => {
  //   it('should handle multiple orders created simultaneously', async () => {
  //     await new Promise((resolve) => setTimeout(resolve, 500));

  //     // Create multiple orders concurrently
  //     const orderPromises = [
  //       orderService.createOrder({
  //         tradingPairId: TRADING_PAIR_ID,
  //         side: OrderSide.BUY,
  //         type: OrderType.LIMIT,
  //         price: '25.00',
  //         quantity: '0.5',
  //       }),
  //       orderService.createOrder({
  //         tradingPairId: TRADING_PAIR_ID,
  //         side: OrderSide.SELL,
  //         type: OrderType.LIMIT,
  //         price: '25.50',
  //         quantity: '0.5',
  //       }),
  //       orderService.createOrder({
  //         tradingPairId: TRADING_PAIR_ID,
  //         side: OrderSide.BUY,
  //         type: OrderType.LIMIT,
  //         price: '24.50',
  //         quantity: '1.0',
  //       }),
  //     ];

  //     const orders = await Promise.all(orderPromises);

  //     expect(orders).toHaveLength(3);
  //     orders.forEach((order) => {
  //       expect(order).toBeDefined();
  //       expect(order.id).toBeDefined();
  //       expect(order.status).toBe(OrderStatus.OPEN);
  //     });

  //     // Wait for potential matching
  //     await new Promise((resolve) => setTimeout(resolve, 1500));

  //     // All orders should be created successfully
  //     for (const order of orders) {
  //       const dbOrder = await orderRepository.findOne({
  //         where: { id: order.id },
  //       });
  //       expect(dbOrder).toBeDefined();
  //     }
  //   });
  // });
});
