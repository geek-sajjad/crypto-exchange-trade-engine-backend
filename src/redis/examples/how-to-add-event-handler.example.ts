/**
 * EXAMPLE: How to Add a New Event Handler
 *
 * This file demonstrates how to add new event handlers to the Redis event consumer
 * following SOLID principles. The architecture makes it easy to extend without
 * modifying existing code (Open/Closed Principle).
 */

import { Injectable } from '@nestjs/common';
import { EventType } from 'src/common/enums/exchange.enums';
import { BaseEventHandler } from '../abstracts/base-event-handler.abstract';

/**
 * Step 1: Define your event data interface
 * This ensures type safety for your event handler
 */
export interface INotificationEvent {
  userId: string;
  type: 'email' | 'sms' | 'push';
  title: string;
  message: string;
  metadata?: Record<string, any>;
}

/**
 * Step 2: Create your event handler by extending BaseEventHandler
 * The BaseEventHandler provides common functionality like logging and error handling
 */
@Injectable()
export class NotificationEventHandler extends BaseEventHandler<INotificationEvent> {
  /**
   * Inject any services you need in the constructor
   * For example: NotificationService, EmailService, etc.
   */
  constructor() {
    // private readonly notificationService: NotificationService,
    super(NotificationEventHandler.name);
  }

  /**
   * Step 3: Specify which event type this handler supports
   * This is used by the RedisStreamConsumerService to route events
   */
  getSupportedEventType(): EventType {
    return EventType.NOTIFICATION_SENT;
  }

  /**
   * Step 4: Implement the business logic for handling the event
   * This method is called when an event of the specified type is received
   */
  protected async handleEvent(data: INotificationEvent): Promise<void> {
    this.logger.verbose(`Processing notification for user: ${data.userId}`);

    // Implement your business logic here
    // For example:
    // await this.notificationService.send(data);

    this.logger.verbose(
      `Notification sent successfully to user: ${data.userId}`,
    );
  }

  /**
   * Step 5 (Optional): Override error handling if you need custom behavior
   * The default error handler just logs the error
   */
  async onError(
    event: { type: EventType; data: INotificationEvent; messageId: string },
    error: Error,
  ): Promise<void> {
    // Custom error handling
    this.logger.error(
      `Failed to send notification to ${event.data.userId}: ${error.message}`,
      error.stack,
    );

    // You could:
    // - Send to a dead letter queue
    // - Trigger alerts
    // - Retry with backoff
    // - Store failure in database for later investigation
  }
}

/**
 * Step 6: Register your handler in the consuming module
 *
 * In your module (e.g., event-consumer.module.ts):
 *
 * @Module({
 *   imports: [RedisModule.forFeature()],
 *   providers: [
 *     EventConsumerService,
 *     NotificationEventHandler,  // Add your handler here
 *   ],
 * })
 * export class EventConsumerModule {}
 *
 *
 * Step 7: Register your handler with the consumer service
 *
 * In your service (e.g., event-consumer.service.ts):
 *
 * constructor(
 *   private readonly redisStreamConsumer: RedisStreamConsumerService,
 *   private readonly notificationHandler: NotificationEventHandler,
 * ) {}
 *
 * async onModuleInit() {
 *   // Register your handler
 *   this.redisStreamConsumer.registerHandler(this.notificationHandler);
 *
 *   // Or register multiple handlers at once
 *   this.redisStreamConsumer.registerHandlers([
 *     this.notificationHandler,
 *     // ... other handlers
 *   ]);
 * }
 *
 *
 * That's it! Your handler is now ready to process events from Redis streams.
 * The architecture takes care of:
 * - Stream consumption
 * - Message acknowledgment
 * - Error handling
 * - Logging
 * - Type safety
 */

/**
 * ADVANCED USAGE: Multiple Streams
 *
 * If you need to consume from multiple streams, just start additional consumers:
 *
 * async onModuleInit() {
 *   // Register all handlers
 *   this.redisStreamConsumer.registerHandlers([...handlers]);
 *
 *   // Start consumer for stream 1
 *   this.redisStreamConsumer.startConsuming({
 *     streamName: StreamName.NOTIFICATIONS,
 *     groupName: 'notification-group',
 *     consumerName: 'notification-consumer',
 *     batchSize: 10,
 *     blockTime: 5000,
 *   });
 *
 *   // Start consumer for stream 2
 *   this.redisStreamConsumer.startConsuming({
 *     streamName: StreamName.ORDERS,
 *     groupName: 'order-group',
 *     consumerName: 'order-consumer',
 *     batchSize: 20,
 *     blockTime: 3000,
 *   });
 * }
 */

/**
 * SOLID PRINCIPLES IN ACTION:
 *
 * 1. Single Responsibility Principle (SRP):
 *    - Each handler has ONE responsibility: handling one type of event
 *    - RedisStreamConsumerService: only handles stream consumption
 *    - BaseEventHandler: only provides common handler functionality
 *
 * 2. Open/Closed Principle (OCP):
 *    - System is open for extension (add new handlers)
 *    - System is closed for modification (no need to change existing code)
 *
 * 3. Liskov Substitution Principle (LSP):
 *    - All handlers extend BaseEventHandler and can be used interchangeably
 *
 * 4. Interface Segregation Principle (ISP):
 *    - IRedisEventHandler interface is focused and minimal
 *    - Handlers only implement what they need
 *
 * 5. Dependency Inversion Principle (DIP):
 *    - RedisStreamConsumerService depends on IRedisEventHandler abstraction
 *    - Not on concrete handler implementations
 *    - Easy to test with mock handlers
 */
