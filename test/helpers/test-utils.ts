import { DataSource } from 'typeorm';
import { OrderService } from '../../src/modules/order/services/order.service';
import { CreateOrderDto } from '../../src/modules/order/dto/create-order.dto';
import { OrderSide, OrderType } from '../../src/common/enums/exchange.enums';
import { OrderEntity } from 'src/modules/order/entities/order.entity';

/**
 * Helper utilities for e2e tests
 */

/**
 * Clean up database tables
 */
export async function cleanupDatabase(dataSource: DataSource): Promise<void> {
  await dataSource.query('DELETE FROM trades');
  await dataSource.query('DELETE FROM orders');
}

/**
 * Wait for async operations to complete
 */
export function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Create a limit order with default values
 */
export async function createLimitOrder(
  orderService: OrderService,
  overrides: Partial<CreateOrderDto> = {},
) {
  const defaultOrder: CreateOrderDto = {
    tradingPairId: '1',
    side: OrderSide.BUY,
    type: OrderType.LIMIT,
    price: '25.00',
    quantity: '1.0',
  };

  return await orderService.createOrder({
    ...defaultOrder,
    ...overrides,
  });
}

/**
 * Create a market order with default values
 */
export async function createMarketOrder(
  orderService: OrderService,
  overrides: Partial<CreateOrderDto> = {},
) {
  const defaultOrder: CreateOrderDto = {
    tradingPairId: '1',
    side: OrderSide.BUY,
    type: OrderType.MARKET,
    price: '0',
    quantity: '1.0',
  };

  return await orderService.createOrder({
    ...defaultOrder,
    ...overrides,
  });
}

/**
 * Create multiple orders with delays
 */
export async function createOrdersWithDelay(
  orderService: OrderService,
  orders: Partial<CreateOrderDto>[],
  delayMs: number = 300,
) {
  const createdOrders: OrderEntity[] = [];

  for (const order of orders) {
    const createdOrder = await createLimitOrder(orderService, order);
    createdOrders.push(createdOrder);
    await wait(delayMs);
  }

  return createdOrders;
}

/**
 * Get total trade quantity for an order
 */
export async function getTotalTradeQuantityForOrder(
  dataSource: DataSource,
  orderId: string,
  side: 'buy' | 'sell',
): Promise<number> {
  const column = side === 'buy' ? 'buy_order_id' : 'sell_order_id';
  const trades = await dataSource.query(
    `SELECT SUM(CAST(quantity AS DECIMAL)) as total FROM trades WHERE ${column} = $1`,
    [orderId],
  );

  return trades[0]?.total ? parseFloat(trades[0].total) : 0;
}

/**
 * Create an order book ladder (multiple orders at different price levels)
 */
export async function createOrderBookLadder(
  orderService: OrderService,
  config: {
    side: OrderSide;
    basePrice: number;
    priceStep: number;
    quantity: string;
    levels: number;
  },
) {
  const orders: OrderEntity[] = [];

  for (let i = 0; i < config.levels; i++) {
    const priceAdjustment =
      config.side === OrderSide.BUY
        ? -config.priceStep * i
        : config.priceStep * i;

    const price = (config.basePrice + priceAdjustment).toFixed(2);

    const order = await createLimitOrder(orderService, {
      side: config.side,
      price,
      quantity: config.quantity,
    });

    orders.push(order);
    await wait(300);
  }

  return orders;
}

/**
 * Assert order quantities are approximately equal
 */
export function assertQuantitiesEqual(
  actual: string,
  expected: string | number,
  precision: number = 6,
): void {
  const actualNum = parseFloat(actual);
  const expectedNum =
    typeof expected === 'string' ? parseFloat(expected) : expected;

  expect(actualNum).toBeCloseTo(expectedNum, precision);
}

/**
 * Get order count by status
 */
export async function getOrderCountByStatus(
  dataSource: DataSource,
  status: string,
): Promise<number> {
  const result = await dataSource.query(
    'SELECT COUNT(*) as count FROM orders WHERE status = $1',
    [status],
  );

  return parseInt(result[0].count);
}

/**
 * Get trade count for trading pair
 */
export async function getTradeCountForPair(
  dataSource: DataSource,
  tradingPairId: string,
): Promise<number> {
  const result = await dataSource.query(
    'SELECT COUNT(*) as count FROM trades WHERE trading_pair_id = $1',
    [tradingPairId],
  );

  return parseInt(result[0].count);
}
