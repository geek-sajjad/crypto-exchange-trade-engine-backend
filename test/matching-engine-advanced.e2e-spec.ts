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

describe('Matching Engine - Advanced Scenarios (e2e)', () => {
  let app: INestApplication;
  let orderService: OrderService;
  let matchingEngineService: MatchingEngineService;
  let orderBookService: OrderBookService;
  let orderRepository: OrderRepository;
  let tradeRepository: TradeRepository;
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
    tradeRepository = moduleFixture.get<TradeRepository>(TradeRepository);
    dataSource = moduleFixture.get<DataSource>(DataSource);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await dataSource.query('DELETE FROM trades');
    await dataSource.query('DELETE FROM orders');
  });

  describe('Complex Matching Scenarios', () => {
    it('should handle cascade matching across multiple price levels', async () => {
      await new Promise((resolve) => setTimeout(resolve, 500));

      // Create a ladder of sell orders at different prices
      const sellOrders = [
        { price: '25.00', quantity: '0.5' },
        { price: '25.50', quantity: '0.5' },
        { price: '26.00', quantity: '0.5' },
      ];

      for (const sell of sellOrders) {
        await orderService.createOrder({
          tradingPairId: TRADING_PAIR_ID,
          side: OrderSide.SELL,
          type: OrderType.LIMIT,
          price: sell.price,
          quantity: sell.quantity,
        });
        await new Promise((resolve) => setTimeout(resolve, 300));
      }

      await new Promise((resolve) => setTimeout(resolve, 500));

      // Create a large buy order that crosses multiple price levels
      const buyOrder = await orderService.createOrder({
        tradingPairId: TRADING_PAIR_ID,
        side: OrderSide.BUY,
        type: OrderType.LIMIT,
        price: '26.00',
        quantity: '1.5',
      });

      // Wait for all matching to complete
      await new Promise((resolve) => setTimeout(resolve, 2000));

      // Check buy order filled completely
      const updatedBuyOrder = await orderRepository.findOne({
        where: { id: buyOrder.id },
      });
      expect(updatedBuyOrder?.status).toBe(OrderStatus.FILLED);
      expect(updatedBuyOrder?.filledQuantity).toBe('1.5');

      // Check trades were created at different price levels
      const trades = await dataSource.query(
        'SELECT * FROM trades WHERE buy_order_id = $1 ORDER BY price ASC',
        [buyOrder.id],
      );

      expect(trades.length).toBeGreaterThanOrEqual(2);
      // First trade should be at lowest price
      expect(parseFloat(trades[0].price)).toBeLessThanOrEqual(25.5);
    });

    it('should handle multiple buyers competing for same sell orders', async () => {
      await new Promise((resolve) => setTimeout(resolve, 500));

      // Create a sell order
      const sellOrder = await orderService.createOrder({
        tradingPairId: TRADING_PAIR_ID,
        side: OrderSide.SELL,
        type: OrderType.LIMIT,
        price: '27.00',
        quantity: '1.0',
      });

      await new Promise((resolve) => setTimeout(resolve, 500));

      // Create multiple buy orders (first one should match)
      const buyOrder1 = await orderService.createOrder({
        tradingPairId: TRADING_PAIR_ID,
        side: OrderSide.BUY,
        type: OrderType.LIMIT,
        price: '27.00',
        quantity: '0.6',
      });

      await new Promise((resolve) => setTimeout(resolve, 300));

      const buyOrder2 = await orderService.createOrder({
        tradingPairId: TRADING_PAIR_ID,
        side: OrderSide.BUY,
        type: OrderType.LIMIT,
        price: '27.00',
        quantity: '0.6',
      });

      await new Promise((resolve) => setTimeout(resolve, 1500));

      // First buy order should be filled
      const updatedBuyOrder1 = await orderRepository.findOne({
        where: { id: buyOrder1.id },
      });
      expect(updatedBuyOrder1?.status).toBe(OrderStatus.FILLED);

      // Second buy order should be partially filled or open
      const updatedBuyOrder2 = await orderRepository.findOne({
        where: { id: buyOrder2.id },
      });
      expect([OrderStatus.PARTIALLY_FILLED, OrderStatus.OPEN]).toContain(
        updatedBuyOrder2?.status,
      );

      // Sell order should be filled
      const updatedSellOrder = await orderRepository.findOne({
        where: { id: sellOrder.id },
      });
      expect(updatedSellOrder?.status).toBe(OrderStatus.FILLED);
    });

    it('should maintain order book integrity after multiple trades', async () => {
      await new Promise((resolve) => setTimeout(resolve, 500));

      // Create initial order book with multiple orders
      const orders = [
        { side: OrderSide.BUY, price: '24.00', quantity: '1.0' },
        { side: OrderSide.BUY, price: '23.50', quantity: '1.5' },
        { side: OrderSide.SELL, price: '25.00', quantity: '1.0' },
        { side: OrderSide.SELL, price: '25.50', quantity: '1.5' },
      ];

      for (const order of orders) {
        await orderService.createOrder({
          tradingPairId: TRADING_PAIR_ID,
          side: order.side,
          type: OrderType.LIMIT,
          price: order.price,
          quantity: order.quantity,
        });
        await new Promise((resolve) => setTimeout(resolve, 300));
      }

      await new Promise((resolve) => setTimeout(resolve, 1000));

      // Get initial order book state
      const initialOrderBook = await orderBookService.getOrderBook(
        TRADING_PAIR_ID,
        20,
      );

      expect(initialOrderBook.bids.length).toBeGreaterThan(0);
      expect(initialOrderBook.asks.length).toBeGreaterThan(0);

      // Execute a trade by crossing the spread
      await orderService.createOrder({
        tradingPairId: TRADING_PAIR_ID,
        side: OrderSide.BUY,
        type: OrderType.LIMIT,
        price: '25.00',
        quantity: '0.5',
      });

      await new Promise((resolve) => setTimeout(resolve, 1000));

      // Check order book still valid
      const finalOrderBook = await orderBookService.getOrderBook(
        TRADING_PAIR_ID,
        20,
      );

      expect(finalOrderBook).toBeDefined();
      expect(finalOrderBook.bids.length).toBeGreaterThan(0);
      expect(finalOrderBook.asks.length).toBeGreaterThan(0);
    });
  });

  describe('Edge Cases', () => {
    it('should handle very small quantities (precision test)', async () => {
      await new Promise((resolve) => setTimeout(resolve, 500));

      const sellOrder = await orderService.createOrder({
        tradingPairId: TRADING_PAIR_ID,
        side: OrderSide.SELL,
        type: OrderType.LIMIT,
        price: '25000.00',
        quantity: '0.00001',
      });

      await new Promise((resolve) => setTimeout(resolve, 500));

      const buyOrder = await orderService.createOrder({
        tradingPairId: TRADING_PAIR_ID,
        side: OrderSide.BUY,
        type: OrderType.LIMIT,
        price: '25000.00',
        quantity: '0.00001',
      });

      await new Promise((resolve) => setTimeout(resolve, 1000));

      const updatedBuyOrder = await orderRepository.findOne({
        where: { id: buyOrder.id },
      });
      const updatedSellOrder = await orderRepository.findOne({
        where: { id: sellOrder.id },
      });

      expect(updatedBuyOrder?.status).toBe(OrderStatus.FILLED);
      expect(updatedSellOrder?.status).toBe(OrderStatus.FILLED);
    });

    it('should handle very large quantities', async () => {
      await new Promise((resolve) => setTimeout(resolve, 500));

      const sellOrder = await orderService.createOrder({
        tradingPairId: TRADING_PAIR_ID,
        side: OrderSide.SELL,
        type: OrderType.LIMIT,
        price: '1.00',
        quantity: '1000000',
      });

      await new Promise((resolve) => setTimeout(resolve, 500));

      const buyOrder = await orderService.createOrder({
        tradingPairId: TRADING_PAIR_ID,
        side: OrderSide.BUY,
        type: OrderType.LIMIT,
        price: '1.00',
        quantity: '1000000',
      });

      await new Promise((resolve) => setTimeout(resolve, 1000));

      const updatedBuyOrder = await orderRepository.findOne({
        where: { id: buyOrder.id },
      });
      const updatedSellOrder = await orderRepository.findOne({
        where: { id: sellOrder.id },
      });

      expect(updatedBuyOrder?.status).toBe(OrderStatus.FILLED);
      expect(updatedSellOrder?.status).toBe(OrderStatus.FILLED);
      expect(updatedBuyOrder?.filledQuantity).toBe('1000000');
    });

    it('should handle matching with zero remaining quantity correctly', async () => {
      await new Promise((resolve) => setTimeout(resolve, 500));

      // Create exact matching orders
      const sellOrder = await orderService.createOrder({
        tradingPairId: TRADING_PAIR_ID,
        side: OrderSide.SELL,
        type: OrderType.LIMIT,
        price: '25.00',
        quantity: '1.234567',
      });

      await new Promise((resolve) => setTimeout(resolve, 500));

      const buyOrder = await orderService.createOrder({
        tradingPairId: TRADING_PAIR_ID,
        side: OrderSide.BUY,
        type: OrderType.LIMIT,
        price: '25.00',
        quantity: '1.234567',
      });

      await new Promise((resolve) => setTimeout(resolve, 1000));

      const updatedBuyOrder = await orderRepository.findOne({
        where: { id: buyOrder.id },
      });
      const updatedSellOrder = await orderRepository.findOne({
        where: { id: sellOrder.id },
      });

      expect(updatedBuyOrder?.status).toBe(OrderStatus.FILLED);
      expect(updatedSellOrder?.status).toBe(OrderStatus.FILLED);
      expect(parseFloat(updatedBuyOrder!.remainingQuantity)).toBeCloseTo(0, 6);
      expect(parseFloat(updatedSellOrder!.remainingQuantity)).toBeCloseTo(0, 6);
    });
  });

  describe('Order Book State Management', () => {
    it('should correctly remove filled orders from order book', async () => {
      await new Promise((resolve) => setTimeout(resolve, 500));

      const sellOrder = await orderService.createOrder({
        tradingPairId: TRADING_PAIR_ID,
        side: OrderSide.SELL,
        type: OrderType.LIMIT,
        price: '28.00',
        quantity: '1.0',
      });

      await new Promise((resolve) => setTimeout(resolve, 1000));

      // Verify order is in book
      let orderBook = await orderBookService.getOrderBook(TRADING_PAIR_ID, 20);
      const askBefore = orderBook.asks.find((ask) => ask.price === '28.00');
      expect(askBefore).toBeDefined();

      // Fill the order
      await orderService.createOrder({
        tradingPairId: TRADING_PAIR_ID,
        side: OrderSide.BUY,
        type: OrderType.LIMIT,
        price: '28.00',
        quantity: '1.0',
      });

      await new Promise((resolve) => setTimeout(resolve, 1000));

      // Verify order is removed from book
      orderBook = await orderBookService.getOrderBook(TRADING_PAIR_ID, 20);
      const askAfter = orderBook.asks.find((ask) => ask.price === '28.00');

      // Either no orders at this price, or quantity is different
      if (askAfter) {
        expect(parseFloat(askAfter.quantity)).toBeLessThan(
          parseFloat(askBefore!.quantity),
        );
      }
    });

    it('should correctly update partially filled orders in order book', async () => {
      await new Promise((resolve) => setTimeout(resolve, 500));

      const sellOrder = await orderService.createOrder({
        tradingPairId: TRADING_PAIR_ID,
        side: OrderSide.SELL,
        type: OrderType.LIMIT,
        price: '29.00',
        quantity: '2.0',
      });

      await new Promise((resolve) => setTimeout(resolve, 1000));

      // Get initial state
      let orderBook = await orderBookService.getOrderBook(TRADING_PAIR_ID, 20);
      const initialAsk = orderBook.asks.find((ask) => ask.price === '29.00');
      const initialQuantity = initialAsk ? parseFloat(initialAsk.quantity) : 0;

      // Partially fill the order
      await orderService.createOrder({
        tradingPairId: TRADING_PAIR_ID,
        side: OrderSide.BUY,
        type: OrderType.LIMIT,
        price: '29.00',
        quantity: '1.0',
      });

      await new Promise((resolve) => setTimeout(resolve, 1000));

      // Check updated state
      orderBook = await orderBookService.getOrderBook(TRADING_PAIR_ID, 20);
      const updatedAsk = orderBook.asks.find((ask) => ask.price === '29.00');

      expect(updatedAsk).toBeDefined();
      const updatedQuantity = parseFloat(updatedAsk!.quantity);
      expect(updatedQuantity).toBeCloseTo(initialQuantity - 1.0, 6);
    });
  });

  describe('Market Depth Analytics', () => {
    it('should correctly calculate total bid and ask volumes', async () => {
      await new Promise((resolve) => setTimeout(resolve, 500));

      // Create multiple buy orders
      await orderService.createOrder({
        tradingPairId: TRADING_PAIR_ID,
        side: OrderSide.BUY,
        type: OrderType.LIMIT,
        price: '24.00',
        quantity: '1.0',
      });

      await new Promise((resolve) => setTimeout(resolve, 300));

      await orderService.createOrder({
        tradingPairId: TRADING_PAIR_ID,
        side: OrderSide.BUY,
        type: OrderType.LIMIT,
        price: '23.00',
        quantity: '2.0',
      });

      await new Promise((resolve) => setTimeout(resolve, 300));

      // Create multiple sell orders
      await orderService.createOrder({
        tradingPairId: TRADING_PAIR_ID,
        side: OrderSide.SELL,
        type: OrderType.LIMIT,
        price: '26.00',
        quantity: '1.5',
      });

      await new Promise((resolve) => setTimeout(resolve, 300));

      await orderService.createOrder({
        tradingPairId: TRADING_PAIR_ID,
        side: OrderSide.SELL,
        type: OrderType.LIMIT,
        price: '27.00',
        quantity: '2.5',
      });

      await new Promise((resolve) => setTimeout(resolve, 1000));

      const depth = await orderBookService.getMarketDepth(TRADING_PAIR_ID);

      expect(parseFloat(depth.totalBidVolume)).toBeCloseTo(3.0, 6);
      expect(parseFloat(depth.totalAskVolume)).toBeCloseTo(4.0, 6);
      expect(depth.bestBid).toBe('24.00');
      expect(depth.bestAsk).toBe('26.00');
    });

    it('should calculate correct spread', async () => {
      await new Promise((resolve) => setTimeout(resolve, 500));

      await orderService.createOrder({
        tradingPairId: TRADING_PAIR_ID,
        side: OrderSide.BUY,
        type: OrderType.LIMIT,
        price: '100.00',
        quantity: '1.0',
      });

      await new Promise((resolve) => setTimeout(resolve, 300));

      await orderService.createOrder({
        tradingPairId: TRADING_PAIR_ID,
        side: OrderSide.SELL,
        type: OrderType.LIMIT,
        price: '105.00',
        quantity: '1.0',
      });

      await new Promise((resolve) => setTimeout(resolve, 1000));

      const depth = await orderBookService.getMarketDepth(TRADING_PAIR_ID);

      expect(parseFloat(depth.spread)).toBeCloseTo(5.0, 2);
    });
  });

  describe('Time Priority (FIFO)', () => {
    it('should match orders at same price in FIFO order', async () => {
      await new Promise((resolve) => setTimeout(resolve, 500));

      // Create multiple sell orders at same price
      const sellOrder1 = await orderService.createOrder({
        tradingPairId: TRADING_PAIR_ID,
        side: OrderSide.SELL,
        type: OrderType.LIMIT,
        price: '30.00',
        quantity: '1.0',
      });

      await new Promise((resolve) => setTimeout(resolve, 300));

      const sellOrder2 = await orderService.createOrder({
        tradingPairId: TRADING_PAIR_ID,
        side: OrderSide.SELL,
        type: OrderType.LIMIT,
        price: '30.00',
        quantity: '1.0',
      });

      await new Promise((resolve) => setTimeout(resolve, 500));

      // Create a buy order that matches only one
      await orderService.createOrder({
        tradingPairId: TRADING_PAIR_ID,
        side: OrderSide.BUY,
        type: OrderType.LIMIT,
        price: '30.00',
        quantity: '1.0',
      });

      await new Promise((resolve) => setTimeout(resolve, 1000));

      // First order should be filled (FIFO)
      const updatedSellOrder1 = await orderRepository.findOne({
        where: { id: sellOrder1.id },
      });
      const updatedSellOrder2 = await orderRepository.findOne({
        where: { id: sellOrder2.id },
      });

      expect(updatedSellOrder1?.status).toBe(OrderStatus.FILLED);
      expect(updatedSellOrder2?.status).toBe(OrderStatus.OPEN);
    });
  });

  describe('Performance and Scalability', () => {
    it('should handle rapid order creation without errors', async () => {
      await new Promise((resolve) => setTimeout(resolve, 500));

      const orderPromises: Promise<any>[] = [];

      // Create 20 orders rapidly
      for (let i = 0; i < 20; i++) {
        const side = i % 2 === 0 ? OrderSide.BUY : OrderSide.SELL;
        const basePrice = 25;
        const priceOffset =
          side === OrderSide.BUY ? -0.1 * (i / 2) : 0.1 * (i / 2);

        orderPromises.push(
          orderService.createOrder({
            tradingPairId: TRADING_PAIR_ID,
            side,
            type: OrderType.LIMIT,
            price: (basePrice + priceOffset).toFixed(2),
            quantity: '0.1',
          }),
        );
      }

      const orders = await Promise.all(orderPromises);

      expect(orders).toHaveLength(20);
      orders.forEach((order) => {
        expect(order).toBeDefined();
        expect(order.id).toBeDefined();
      });

      // Wait for any matching to complete
      await new Promise((resolve) => setTimeout(resolve, 2000));

      // Verify all orders are in database
      const orderCount = await dataSource.query('SELECT COUNT(*) FROM orders');
      expect(parseInt(orderCount[0].count)).toBe(20);
    });
  });

  describe('Data Consistency', () => {
    it('should maintain consistency between orders and trades', async () => {
      await new Promise((resolve) => setTimeout(resolve, 500));

      const sellOrder = await orderService.createOrder({
        tradingPairId: TRADING_PAIR_ID,
        side: OrderSide.SELL,
        type: OrderType.LIMIT,
        price: '35.00',
        quantity: '2.0',
      });

      await new Promise((resolve) => setTimeout(resolve, 500));

      const buyOrder = await orderService.createOrder({
        tradingPairId: TRADING_PAIR_ID,
        side: OrderSide.BUY,
        type: OrderType.LIMIT,
        price: '35.00',
        quantity: '2.0',
      });

      await new Promise((resolve) => setTimeout(resolve, 1000));

      // Get trade records
      const trades = await dataSource.query(
        'SELECT * FROM trades WHERE buy_order_id = $1 AND sell_order_id = $2',
        [buyOrder.id, sellOrder.id],
      );

      // Sum trade quantities
      const totalTradeQuantity = trades.reduce(
        (sum: number, trade: any) => sum + parseFloat(trade.quantity),
        0,
      );

      // Should match filled quantity
      const updatedBuyOrder = await orderRepository.findOne({
        where: { id: buyOrder.id },
      });
      expect(parseFloat(updatedBuyOrder!.filledQuantity)).toBeCloseTo(
        totalTradeQuantity,
        6,
      );
    });

    it('should not create duplicate trades for same order match', async () => {
      await new Promise((resolve) => setTimeout(resolve, 500));

      const sellOrder = await orderService.createOrder({
        tradingPairId: TRADING_PAIR_ID,
        side: OrderSide.SELL,
        type: OrderType.LIMIT,
        price: '36.00',
        quantity: '1.0',
      });

      await new Promise((resolve) => setTimeout(resolve, 500));

      const buyOrder = await orderService.createOrder({
        tradingPairId: TRADING_PAIR_ID,
        side: OrderSide.BUY,
        type: OrderType.LIMIT,
        price: '36.00',
        quantity: '1.0',
      });

      await new Promise((resolve) => setTimeout(resolve, 1000));

      // Check trade uniqueness
      const trades = await dataSource.query(
        'SELECT COUNT(*) as count FROM trades WHERE buy_order_id = $1 AND sell_order_id = $2',
        [buyOrder.id, sellOrder.id],
      );

      // Should be exactly 1 trade for exact match
      expect(parseInt(trades[0].count)).toBe(1);
    });
  });
});
