import { Injectable } from '@nestjs/common';
import { EventType } from 'src/common/enums/exchange.enums';
import { OrderService } from 'src/modules/order/services/order.service';
import { BaseEventHandler } from 'src/redis';

/**
 * Event data interface for trade execution
 */
export interface ITradeExecutedEvent {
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
  timestamp: Date;
}

/**
 * Handler for TRADE_EXECUTED events
 * Follows Single Responsibility Principle - only handles trade execution
 * Extends BaseEventHandler for common functionality
 */
@Injectable()
export class TradeExecutedHandler extends BaseEventHandler<ITradeExecutedEvent> {
  constructor(private readonly orderService: OrderService) {
    super(TradeExecutedHandler.name);
  }

  getSupportedEventType(): EventType {
    return EventType.TRADE_EXECUTED;
  }

  protected async handleEvent(data: ITradeExecutedEvent): Promise<void> {
    this.logger.verbose(`Processing trade executed: ${data.tradeId}`);

    // Delegate to order service to handle the business logic
    await this.orderService.handleTradeExecution(data);

    this.logger.verbose(
      `Trade processed: tradeId=${data.tradeId}, buyerId=${data.buyerId}, sellerId=${data.sellerId}`,
    );
  }

  /**
   * Custom error handling for trade execution failures
   */
  async onError(
    event: { type: EventType; data: ITradeExecutedEvent; messageId: string },
    error: Error,
  ): Promise<void> {
    this.logger.error(
      `Failed to process trade ${event.data.tradeId}: ${error.message}`,
      error.stack,
    );

    // Here you could implement additional error handling:
    // - Send to dead letter queue
    // - Trigger alerts
    // - Rollback operations
    // - etc.
  }
}
