import { EventType } from 'src/common/enums/exchange.enums';

/**
 * Redis stream message structure
 */
export interface IRedisStreamMessage {
  id: string;
  fields: Record<string, string>;
}

/**
 * Parsed Redis event data
 */
export interface IRedisEvent<T = any> {
  type: EventType;
  data: T;
  messageId: string;
}

/**
 * Consumer configuration for a specific stream
 */
export interface IStreamConsumerConfig {
  streamName: string;
  groupName: string;
  consumerName: string;
  batchSize?: number;
  blockTime?: number; // in milliseconds
}

/**
 * Event handler interface - follows Open/Closed Principle
 * New event handlers can be added without modifying existing code
 */
export interface IRedisEventHandler<T = any> {
  /**
   * The event type this handler supports
   */
  getSupportedEventType(): EventType;

  /**
   * Handle the event
   * @param event The parsed event data
   * @returns Promise that resolves when handling is complete
   */
  handle(event: IRedisEvent<T>): Promise<void>;

  /**
   * Optional: Handle errors that occur during event processing
   * @param event The event that caused the error
   * @param error The error that occurred
   */
  onError?(event: IRedisEvent<T>, error: Error): Promise<void>;
}
