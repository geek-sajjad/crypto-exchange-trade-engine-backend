import { Injectable, OnModuleInit, Logger } from '@nestjs/common';
import { StreamName } from 'src/common/enums/exchange.enums';
import { RedisStreamConsumerService } from 'src/redis';
import { TradeExecutedHandler } from './handlers/trade-executed.handler';
import { OrderCreatedHandler } from './handlers/order-created.handler';

/**
 * Event Consumer Service
 * Orchestrates Redis stream consumption using the modular Redis module
 * Follows Single Responsibility Principle - only handles initialization and orchestration
 * Follows Open/Closed Principle - new handlers can be added without modifying this class
 */
@Injectable()
export class EventConsumerService implements OnModuleInit {
  private readonly logger = new Logger(EventConsumerService.name);

  constructor(
    private readonly redisStreamConsumer: RedisStreamConsumerService,
    private readonly tradeExecutedHandler: TradeExecutedHandler,
    private readonly orderCreatedHandler: OrderCreatedHandler,
  ) {}

  async onModuleInit() {
    this.logger.log('Initializing event consumer service');

    // Register all event handlers
    this.registerHandlers();

    // Start consuming from different streams
    this.startConsumers();

    this.logger.log('Event consumer service initialized');
  }

  /**
   * Register all event handlers with the consumer service
   * New handlers can be easily added here
   */
  private registerHandlers(): void {
    this.redisStreamConsumer.registerHandlers([
      this.tradeExecutedHandler,
      this.orderCreatedHandler,
      // Add more handlers here as needed
    ]);
  }

  /**
   * Start consuming from all required streams
   * Each consumer runs independently in the background
   */
  private startConsumers(): void {
    // Consume trade events
    this.redisStreamConsumer
      .startConsuming({
        streamName: StreamName.TRADES,
        groupName: 'exchange-service-trades-group',
        consumerName: 'exchange-service-trades-consumer',
        batchSize: 10,
        blockTime: 5000,
      })
      .catch((error) => {
        this.logger.error('Error in trade events consumer:', error);
      });

    // You can add more consumers for different streams
    // Example: Consume order events (if needed)
    // this.redisStreamConsumer
    //   .startConsuming({
    //     streamName: StreamName.ORDERS,
    //     groupName: 'exchange-service-orders-group',
    //     consumerName: 'exchange-service-orders-consumer',
    //     batchSize: 10,
    //     blockTime: 5000,
    //   })
    //   .catch((error) => {
    //     this.logger.error('Error in order events consumer:', error);
    //   });
  }
}
