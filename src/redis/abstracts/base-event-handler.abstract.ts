import { Logger } from '@nestjs/common';
import { EventType } from 'src/common/enums/exchange.enums';
import {
  IRedisEvent,
  IRedisEventHandler,
} from '../interfaces/redis-event.interface';

/**
 * Abstract base class for event handlers
 * Provides common functionality and logging
 * Follows Template Method Pattern
 */
export abstract class BaseEventHandler<
  T = any,
> implements IRedisEventHandler<T> {
  protected readonly logger: Logger;

  constructor(loggerContext?: string) {
    this.logger = new Logger(loggerContext || this.constructor.name);
  }

  /**
   * Must be implemented by derived classes
   */
  abstract getSupportedEventType(): EventType;

  /**
   * Must be implemented by derived classes
   */
  protected abstract handleEvent(data: T): Promise<void>;

  /**
   * Template method that handles the event with logging and error handling
   */
  async handle(event: IRedisEvent<T>): Promise<void> {
    try {
      this.logger.debug(
        `Handling event: ${event.type} (messageId: ${event.messageId})`,
      );

      await this.handleEvent(event.data);

      this.logger.verbose(
        `Successfully handled event: ${event.type} (messageId: ${event.messageId})`,
      );
    } catch (error) {
      this.logger.error(
        `Error handling event ${event.type} (messageId: ${event.messageId}):`,
        error,
      );

      if (this.onError) {
        await this.onError(event, error as Error);
      }

      throw error;
    }
  }

  /**
   * Optional error handler - can be overridden by derived classes
   */
  async onError(event: IRedisEvent<T>, error: Error): Promise<void> {
    // Default implementation - just log the error
    this.logger.error(`Error in event handler for ${event.type}:`, error.stack);
  }
}
