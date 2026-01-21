import { Injectable, Logger } from '@nestjs/common';
import {
  EventType,
  OrderSide,
  OrderType,
} from 'src/common/enums/exchange.enums';
import { MatchingEngineService } from 'src/modules/matching-engine/services/matching-engine.service';
import { BaseEventHandler } from 'src/redis';

/**
 * Event data interface for order creation
 */
export interface IOrderCreatedEvent {
  orderId: string;
  userId: string;
  tradingPairId: string;
  side: OrderSide;
  type: OrderType;
  price?: string;
  quantity: string;
  baseCryptoId: string;
  quoteCryptoId: string;
  matchingStrategy: string;
  createdAt: string;
}

/**
 * Handler for ORDER_CREATED events
 * Example handler - can be extended with actual business logic
 */
@Injectable()
export class OrderCreatedHandler extends BaseEventHandler<IOrderCreatedEvent> {
  constructor(private readonly matchingEngineService: MatchingEngineService) {
    super(OrderCreatedHandler.name);
  }

  getSupportedEventType(): EventType {
    return EventType.ORDER_CREATED;
  }

  protected async handleEvent(data: IOrderCreatedEvent): Promise<void> {
    try {
      this.logger.debug(`Processing order created: ${data.orderId}`);

      // Only process local orders (not external)
      if (data.matchingStrategy === 'local') {
        console.time("matchingEngineTimeStart");
        await this.matchingEngineService.processOrder(data);
        console.timeEnd('matchingEngineTimeStart');
        this.logger.debug(`Order executed successfully: ${data.orderId}`);
      } else {
        this.logger.debug(
          `Skipping external order: ${data.orderId}, strategy=${data.matchingStrategy}`,
        );
      }
    } catch (error) {
      this.logger.error(
        `Error handling order created event for order ${data.orderId}:`,
        error,
      );
      throw error; // Re-throw to allow retry mechanism
    }
  }
}
