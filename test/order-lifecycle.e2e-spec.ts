import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { AppModule } from '../src/app.module';
import { OrderService } from '../src/modules/order/services/order.service';
import { MatchingEngineService } from '../src/modules/matching-engine/services/matching-engine.service';
import { OrderBookService } from '../src/modules/matching-engine/services/order-book.service';
import { OrderRepository } from '../src/modules/order/repositories/order.repository';
import {
  OrderSide,
  OrderType,
  OrderStatus,
} from '../src/common/enums/exchange.enums';
import { DataSource } from 'typeorm';
import {
  cleanupDatabase,
  wait,
  createLimitOrder,
  createOrdersWithDelay,
  getTotalTradeQuantityForOrder,
  createOrderBookLadder,
  assertQuantitiesEqual,
  getOrderCountByStatus,
  getTradeCountForPair,
} from './helpers/test-utils';

describe('Order Lifecycle (e2e)', () => {
  let app: INestApplication;
  let orderService: OrderService;
  let matchingEngineService: MatchingEngineService;
  let orderBookService: OrderBookService;
  let orderRepository: OrderRepository;
  let dataSource: DataSource;

  const TRADING_PAIR_ID = '1';

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();

    orderService = moduleFixture.get<OrderService>(OrderService);
    matchingEngineService = moduleFixture.get<MatchingEngineService>(
      MatchingEngineService,
    );
    orderBookService = moduleFixture.get<OrderBookService>(OrderBookService);
    orderRepository = moduleFixture.get<OrderRepository>(OrderRepository);
    dataSource = moduleFixture.get<DataSource>(DataSource);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await cleanupDatabase(dataSource);
  });

  describe('Complete Order Lifecycle', () => {
    // it('should complete full lifecycle: create -> match -> fill -> record trade', async () => {
    //   await wait(500);

    //   // Step 1: Create sell order
    //   const sellOrder = await createLimitOrder(orderService, {
    //     side: OrderSide.SELL,
    //     price: '50.00',
    //     quantity: '2.0',
    //   });

    //   expect(sellOrder.status).toBe(OrderStatus.OPEN);
    //   await wait(500);

    //   // Step 2: Verify order is in order book
    //   const orderBook = await orderBookService.getOrderBook(
    //     TRADING_PAIR_ID,
    //     20,
    //   );
    //   const sellOrderInBook = orderBook.asks.find(
    //     (ask) => ask.price === '50.00',
    //   );
    //   expect(sellOrderInBook).toBeDefined();

    //   // Step 3: Create matching buy order
    //   const buyOrder = await createLimitOrder(orderService, {
    //     side: OrderSide.BUY,
    //     price: '50.00',
    //     quantity: '2.0',
    //   });

    //   await wait(1000);

    //   // Step 4: Verify orders are filled
    //   const updatedBuyOrder = await orderRepository.findOne({
    //     where: { id: buyOrder.id },
    //   });
    //   const updatedSellOrder = await orderRepository.findOne({
    //     where: { id: sellOrder.id },
    //   });

    //   expect(updatedBuyOrder?.status).toBe(OrderStatus.FILLED);
    //   expect(updatedSellOrder?.status).toBe(OrderStatus.FILLED);

    //   // Step 5: Verify trade was recorded
    //   const tradeCount = await getTradeCountForPair(
    //     dataSource,
    //     TRADING_PAIR_ID,
    //   );
    //   expect(tradeCount).toBeGreaterThan(0);

    //   // Step 6: Verify trade quantity matches filled quantity
    //   const tradeQuantity = await getTotalTradeQuantityForOrder(
    //     dataSource,
    //     buyOrder.id,
    //     'buy',
    //   );
    //   assertQuantitiesEqual(updatedBuyOrder!.filledQuantity, tradeQuantity);
    // });

    // it('should handle partial fill lifecycle correctly', async () => {
    //   await wait(500);

    //   // Create large buy order
    //   const buyOrder = await createLimitOrder(orderService, {
    //     side: OrderSide.BUY,
    //     price: '45.00',
    //     quantity: '5.0',
    //   });

    //   await wait(500);

    //   // Fill partially with smaller sell order
    //   const sellOrder1 = await createLimitOrder(orderService, {
    //     side: OrderSide.SELL,
    //     price: '45.00',
    //     quantity: '2.0',
    //   });

    //   await wait(1000);

    //   // Check partial fill status
    //   let updatedBuyOrder = await orderRepository.findOne({ where: { id: buyOrder.id } });
    //   expect(updatedBuyOrder?.status).toBe(OrderStatus.PARTIALLY_FILLED);
    //   expect(updatedBuyOrder?.filledQuantity).toBe('2.0');

    //   // Fill more
    //   const sellOrder2 = await createLimitOrder(orderService, {
    //     side: OrderSide.SELL,
    //     price: '45.00',
    //     quantity: '2.0',
    //   });

    //   await wait(1000);

    //   updatedBuyOrder = await orderRepository.findOne({ where: { id: buyOrder.id } });
    //   expect(updatedBuyOrder?.filledQuantity).toBe('4.0');
    //   expect(updatedBuyOrder?.status).toBe(OrderStatus.PARTIALLY_FILLED);

    //   // Complete fill
    //   const sellOrder3 = await createLimitOrder(orderService, {
    //     side: OrderSide.SELL,
    //     price: '45.00',
    //     quantity: '1.0',
    //   });

    //   await wait(1000);

    //   updatedBuyOrder = await orderRepository.findOne({ where: { id: buyOrder.id } });
    //   expect(updatedBuyOrder?.status).toBe(OrderStatus.FILLED);
    //   expect(updatedBuyOrder?.filledQuantity).toBe('5.0');
    // });
  });

  //   describe('Order Book Ladder Tests', () => {
  //     it('should create and match against buy side ladder', async () => {
  //       await wait(500);

  //       // Create buy ladder (decreasing prices)
  //       const buyOrders = await createOrderBookLadder(orderService, {
  //         side: OrderSide.BUY,
  //         basePrice: 50.0,
  //         priceStep: 1.0,
  //         quantity: '1.0',
  //         levels: 5,
  //       });

  //       expect(buyOrders).toHaveLength(5);
  //       await wait(1000);

  //       // Verify order book has all buy orders
  //       const orderBook = await orderBookService.getOrderBook(TRADING_PAIR_ID, 20);
  //       expect(orderBook.bids.length).toBeGreaterThanOrEqual(5);

  //       // Create sell order that matches best bid
  //       const sellOrder = await createLimitOrder(orderService, {
  //         side: OrderSide.SELL,
  //         price: '50.00',
  //         quantity: '1.0',
  //       });

  //       await wait(1000);

  //       // Best bid should be matched
  //       const bestBuyOrder = await orderRepository.findOne({ where: { id: buyOrders[0].id } });
  //       expect(bestBuyOrder?.status).toBe(OrderStatus.FILLED);
  //     });

  //     it('should create and match against sell side ladder', async () => {
  //       await wait(500);

  //       // Create sell ladder (increasing prices)
  //       const sellOrders = await createOrderBookLadder(orderService, {
  //         side: OrderSide.SELL,
  //         basePrice: 55.0,
  //         priceStep: 1.0,
  //         quantity: '1.0',
  //         levels: 5,
  //       });

  //       expect(sellOrders).toHaveLength(5);
  //       await wait(1000);

  //       // Create buy order that matches best ask
  //       const buyOrder = await createLimitOrder(orderService, {
  //         side: OrderSide.BUY,
  //         price: '55.00',
  //         quantity: '1.0',
  //       });

  //       await wait(1000);

  //       // Best ask should be matched
  //       const bestSellOrder = await orderRepository.findOne({ where: { id: sellOrders[0].id } });
  //       expect(bestSellOrder?.status).toBe(OrderStatus.FILLED);
  //     });

  //     it('should match through multiple ladder levels', async () => {
  //       await wait(500);

  //       // Create sell ladder
  //       await createOrderBookLadder(orderService, {
  //         side: OrderSide.SELL,
  //         basePrice: 60.0,
  //         priceStep: 0.5,
  //         quantity: '0.5',
  //         levels: 6,
  //       });

  //       await wait(1000);

  //       // Create large buy order that sweeps through multiple levels
  //       const buyOrder = await createLimitOrder(orderService, {
  //         side: OrderSide.BUY,
  //         price: '62.00',
  //         quantity: '3.0',
  //       });

  //       await wait(2000);

  //       // Buy order should be filled
  //       const updatedBuyOrder = await orderRepository.findOne({ where: { id: buyOrder.id } });
  //       expect(updatedBuyOrder?.status).toBe(OrderStatus.FILLED);
  //       expect(updatedBuyOrder?.filledQuantity).toBe('3.0');

  //       // Should have created multiple trades
  //       const tradeCount = await dataSource.query(
  //         'SELECT COUNT(*) as count FROM trades WHERE buy_order_id = $1',
  //         [buyOrder.id]
  //       );
  //       expect(parseInt(tradeCount[0].count)).toBeGreaterThanOrEqual(2);
  //     });
  //   });

  //   describe('Batch Order Creation', () => {
  //     it('should handle batch order creation with delays', async () => {
  //       await wait(500);

  //       const orderConfigs = [
  //         { side: OrderSide.BUY, price: '40.00', quantity: '1.0' },
  //         { side: OrderSide.SELL, price: '42.00', quantity: '1.0' },
  //         { side: OrderSide.BUY, price: '39.00', quantity: '1.5' },
  //         { side: OrderSide.SELL, price: '43.00', quantity: '1.5' },
  //       ];

  //       const orders = await createOrdersWithDelay(orderService, orderConfigs, 400);

  //       expect(orders).toHaveLength(4);
  //       await wait(1000);

  //       // All orders should be created
  //       for (const order of orders) {
  //         const dbOrder = await orderRepository.findOne({ where: { id: order.id } });
  //         expect(dbOrder).toBeDefined();
  //       }

  //       // Check order book has all orders
  //       const orderBook = await orderBookService.getOrderBook(TRADING_PAIR_ID, 20);
  //       expect(orderBook.bids.length).toBeGreaterThanOrEqual(2);
  //       expect(orderBook.asks.length).toBeGreaterThanOrEqual(2);
  //     });
  //   });

  //   describe('Order Status Statistics', () => {
  //     it('should track order statuses correctly', async () => {
  //       await wait(500);

  //       // Create some open orders
  //       await createLimitOrder(orderService, {
  //         side: OrderSide.BUY,
  //         price: '30.00',
  //         quantity: '1.0',
  //       });

  //       await wait(300);

  //       await createLimitOrder(orderService, {
  //         side: OrderSide.SELL,
  //         price: '32.00',
  //         quantity: '1.0',
  //       });

  //       await wait(300);

  //       // Create matching orders (will be filled)
  //       const sellOrder = await createLimitOrder(orderService, {
  //         side: OrderSide.SELL,
  //         price: '31.00',
  //         quantity: '1.0',
  //       });

  //       await wait(500);

  //       await createLimitOrder(orderService, {
  //         side: OrderSide.BUY,
  //         price: '31.00',
  //         quantity: '1.0',
  //       });

  //       await wait(1000);

  //       // Check status counts
  //       const openCount = await getOrderCountByStatus(dataSource, OrderStatus.OPEN);
  //       const filledCount = await getOrderCountByStatus(dataSource, OrderStatus.FILLED);

  //       expect(openCount).toBeGreaterThanOrEqual(2);
  //       expect(filledCount).toBeGreaterThanOrEqual(2);
  //     });
  //   });

  //   describe('Market Depth Changes', () => {
  //     it('should update market depth as orders are added and filled', async () => {
  //       await wait(500);

  //       // Initial depth should be zero
  //       let depth = await orderBookService.getMarketDepth(TRADING_PAIR_ID);
  //       const initialBidVolume = parseFloat(depth.totalBidVolume);
  //       const initialAskVolume = parseFloat(depth.totalAskVolume);

  //       // Add buy orders
  //       await createLimitOrder(orderService, {
  //         side: OrderSide.BUY,
  //         price: '35.00',
  //         quantity: '2.0',
  //       });

  //       await wait(500);

  //       await createLimitOrder(orderService, {
  //         side: OrderSide.BUY,
  //         price: '34.00',
  //         quantity: '3.0',
  //       });

  //       await wait(1000);

  //       // Check increased bid volume
  //       depth = await orderBookService.getMarketDepth(TRADING_PAIR_ID);
  //       expect(parseFloat(depth.totalBidVolume)).toBeGreaterThan(initialBidVolume);
  //       expect(parseFloat(depth.totalBidVolume)).toBeCloseTo(5.0, 1);

  //       // Add and match sell order
  //       await createLimitOrder(orderService, {
  //         side: OrderSide.SELL,
  //         price: '35.00',
  //         quantity: '2.0',
  //       });

  //       await wait(1000);

  //       // Bid volume should decrease after matching
  //       depth = await orderBookService.getMarketDepth(TRADING_PAIR_ID);
  //       expect(parseFloat(depth.totalBidVolume)).toBeCloseTo(3.0, 1);
  //     });

  //     it('should update best bid and ask correctly', async () => {
  //       await wait(500);

  //       // Add initial orders
  //       await createLimitOrder(orderService, {
  //         side: OrderSide.BUY,
  //         price: '48.00',
  //         quantity: '1.0',
  //       });

  //       await wait(300);

  //       await createLimitOrder(orderService, {
  //         side: OrderSide.SELL,
  //         price: '52.00',
  //         quantity: '1.0',
  //       });

  //       await wait(1000);

  //       let depth = await orderBookService.getMarketDepth(TRADING_PAIR_ID);
  //       expect(depth.bestBid).toBe('48.00');
  //       expect(depth.bestAsk).toBe('52.00');

  //       // Add better bid
  //       await createLimitOrder(orderService, {
  //         side: OrderSide.BUY,
  //         price: '49.00',
  //         quantity: '1.0',
  //       });

  //       await wait(1000);

  //       depth = await orderBookService.getMarketDepth(TRADING_PAIR_ID);
  //       expect(depth.bestBid).toBe('49.00');

  //       // Add better ask
  //       await createLimitOrder(orderService, {
  //         side: OrderSide.SELL,
  //         price: '51.00',
  //         quantity: '1.0',
  //       });

  //       await wait(1000);

  //       depth = await orderBookService.getMarketDepth(TRADING_PAIR_ID);
  //       expect(depth.bestAsk).toBe('51.00');
  //     });
  //   });

  //   describe('Trade History and Order Relationship', () => {
  //     it('should correctly link trades to orders', async () => {
  //       await wait(500);

  //       const sellOrder = await createLimitOrder(orderService, {
  //         side: OrderSide.SELL,
  //         price: '55.00',
  //         quantity: '2.5',
  //       });

  //       await wait(500);

  //       const buyOrder = await createLimitOrder(orderService, {
  //         side: OrderSide.BUY,
  //         price: '55.00',
  //         quantity: '2.5',
  //       });

  //       await wait(1000);

  //       // Get trades
  //       const trades = await dataSource.query(
  //         'SELECT * FROM trades WHERE buy_order_id = $1 AND sell_order_id = $2',
  //         [buyOrder.id, sellOrder.id]
  //       );

  //       expect(trades.length).toBeGreaterThan(0);

  //       trades.forEach((trade: any) => {
  //         expect(trade.buy_order_id).toBe(buyOrder.id);
  //         expect(trade.sell_order_id).toBe(sellOrder.id);
  //         expect(trade.trading_pair_id).toBe(TRADING_PAIR_ID);
  //         expect(parseFloat(trade.price)).toBeCloseTo(55.0, 2);
  //       });
  //     });

  //     it('should maintain correct total quantities across multiple trades', async () => {
  //       await wait(500);

  //       // Create buy order that will be filled by multiple sell orders
  //       const buyOrder = await createLimitOrder(orderService, {
  //         side: OrderSide.BUY,
  //         price: '58.00',
  //         quantity: '4.0',
  //       });

  //       await wait(500);

  //       // Fill with multiple sell orders
  //       await createLimitOrder(orderService, {
  //         side: OrderSide.SELL,
  //         price: '58.00',
  //         quantity: '1.5',
  //       });

  //       await wait(800);

  //       await createLimitOrder(orderService, {
  //         side: OrderSide.SELL,
  //         price: '58.00',
  //         quantity: '1.0',
  //       });

  //       await wait(800);

  //       await createLimitOrder(orderService, {
  //         side: OrderSide.SELL,
  //         price: '58.00',
  //         quantity: '1.5',
  //       });

  //       await wait(1000);

  //       // Sum all trade quantities for buy order
  //       const totalTradeQty = await getTotalTradeQuantityForOrder(dataSource, buyOrder.id, 'buy');

  //       // Should match filled quantity
  //       const updatedBuyOrder = await orderRepository.findOne({ where: { id: buyOrder.id } });
  //       assertQuantitiesEqual(updatedBuyOrder!.filledQuantity, totalTradeQty);
  //       expect(updatedBuyOrder?.status).toBe(OrderStatus.FILLED);
  //     });
  //   });

  //   describe('Remaining Quantity Calculations', () => {
  //     it('should calculate remaining quantity correctly throughout lifecycle', async () => {
  //       await wait(500);

  //       const buyOrder = await createLimitOrder(orderService, {
  //         side: OrderSide.BUY,
  //         price: '42.00',
  //         quantity: '10.0',
  //       });

  //       await wait(500);

  //       // Initial remaining quantity
  //       let order = await orderRepository.findOne({ where: { id: buyOrder.id } });
  //       assertQuantitiesEqual(order!.remainingQuantity, 10.0);

  //       // Partial fill 1
  //       await createLimitOrder(orderService, {
  //         side: OrderSide.SELL,
  //         price: '42.00',
  //         quantity: '3.0',
  //       });

  //       await wait(1000);

  //       order = await orderRepository.findOne({ where: { id: buyOrder.id } });
  //       assertQuantitiesEqual(order!.remainingQuantity, 7.0);

  //       // Partial fill 2
  //       await createLimitOrder(orderService, {
  //         side: OrderSide.SELL,
  //         price: '42.00',
  //         quantity: '4.0',
  //       });

  //       await wait(1000);

  //       order = await orderRepository.findOne({ where: { id: buyOrder.id } });
  //       assertQuantitiesEqual(order!.remainingQuantity, 3.0);

  //       // Complete fill
  //       await createLimitOrder(orderService, {
  //         side: OrderSide.SELL,
  //         price: '42.00',
  //         quantity: '3.0',
  //       });

  //       await wait(1000);

  //       order = await orderRepository.findOne({ where: { id: buyOrder.id } });
  //       assertQuantitiesEqual(order!.remainingQuantity, 0);
  //       expect(order?.status).toBe(OrderStatus.FILLED);
  //     });
  //   });
});
