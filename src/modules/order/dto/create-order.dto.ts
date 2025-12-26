import { OrderSide, OrderType } from 'src/common/enums/exchange.enums';

/**
 * DTO for creating an order
 * Note: Install class-validator and class-transformer for validation decorators
 */
export class CreateOrderDto {
  tradingPairId: string;
  side: OrderSide;
  type: OrderType;
  price: string;
  quantity: string;
}
