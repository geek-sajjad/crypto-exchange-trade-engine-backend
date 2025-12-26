import { Injectable, Logger } from '@nestjs/common';
import {
  EventType,
  OrderSide,
  OrderType,
} from 'src/common/enums/exchange.enums';
import { BaseEventHandler } from 'src/redis';

/**
 * Event data interface for order creation
 */
export interface IOrderCreatedEvent {
  orderId: string;
  tradingPairId: string;
  side: OrderSide;
  type: OrderType;
  price?: string;
  quantity: string;
  baseCryptoId: number;
  quoteCryptoId: number;
  matchingStrategy: string;
  createdAt: string;
}

/**
 * Handler for ORDER_CREATED events
 * Example handler - can be extended with actual business logic
 */
@Injectable()
export class OrderCreatedHandler extends BaseEventHandler<IOrderCreatedEvent> {
  constructor() {
    super(OrderCreatedHandler.name);
  }

  getSupportedEventType(): EventType {
    return EventType.ORDER_CREATED;
  }

  protected async handleEvent(data: IOrderCreatedEvent): Promise<void> {
    this.logger.verbose(`Processing order created: ${data.orderId}`);

    // Implement your business logic here
    // For example:
    // - Send notifications
    // - Update analytics
    // - Trigger webhooks
    // - etc.

    this.logger.verbose(`Order created event processed: ${data.orderId}`);
  }
}
