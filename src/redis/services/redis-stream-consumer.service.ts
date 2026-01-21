import { Injectable, Inject, Logger, OnModuleDestroy } from '@nestjs/common';
import { EventType } from 'src/common/enums/exchange.enums';
import {
  IRedisEvent,
  IRedisEventHandler,
  IRedisStreamMessage,
  IStreamConsumerConfig,
} from '../interfaces/redis-event.interface';
import { REDIS_CLIENT_TOKEN } from '../interfaces/redis-client.interface';
import Redis from 'ioredis';
import { RedisClientFactory } from '../factories/redis-client.factory';

interface ConsumerContext {
  active: boolean;
  client: Redis | null;
}

/**
 * Redis Stream Consumer Service
 * Follows Single Responsibility Principle - only handles stream consumption
 * Follows Open/Closed Principle - can be extended with new handlers without modification
 * Follows Dependency Inversion - depends on abstractions (IRedisEventHandler)
 */
@Injectable()
export class RedisStreamConsumerService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisStreamConsumerService.name);
  private readonly eventHandlers = new Map<EventType, IRedisEventHandler>();
  // private readonly activeConsumers = new Map<string, boolean>();
  private readonly activeConsumers = new Map<string, ConsumerContext>();

  constructor(
    // @Inject(REDIS_CLIENT_TOKEN)
    // private readonly redisClient: Redis,

    private readonly redisFactroy: RedisClientFactory,
  ) {}

  /**
   * Register an event handler for a specific event type
   * Follows Strategy Pattern - different strategies for different events
   */
  registerHandler(handler: IRedisEventHandler): void {
    const eventType = handler.getSupportedEventType();

    if (this.eventHandlers.has(eventType)) {
      this.logger.warn(
        `Handler for event type ${eventType} already registered. Overwriting...`,
      );
    }

    this.eventHandlers.set(eventType, handler);
    this.logger.verbose(`Registered handler for event type: ${eventType}`);
  }

  /**
   * Register multiple handlers at once
   */
  registerHandlers(handlers: IRedisEventHandler[]): void {
    handlers.forEach((handler) => this.registerHandler(handler));
  }

  /**
   * Start consuming from a stream
   * This runs in an infinite loop and should be called with proper error handling
   */
  async startConsuming(config: IStreamConsumerConfig): Promise<void> {
    const {
      streamName,
      groupName,
      consumerName,
      batchSize = 10,
      blockTime = 5000,
    } = config;

    const consumerKey = `${streamName}:${groupName}`;

    if (this.activeConsumers.get(consumerKey)) {
      this.logger.warn(
        `Consumer for ${consumerKey} is already active. Skipping...`,
      );
      return;
    }

    const redisClient = this.redisFactroy.createRedisClient();

    this.activeConsumers.set(consumerKey, {
      active: true,
      client: redisClient,
    });

    // Ensure consumer group exists
    await this.ensureConsumerGroup(streamName, groupName, redisClient);

    this.logger.log(
      `Starting consumer: ${consumerName} for stream: ${streamName}, group: ${groupName}`,
    );

    // Start the consumption loop
    console.log('consumerKey', consumerKey);
    console.log(this.activeConsumers.get(consumerKey)?.active);
    while (this.activeConsumers.get(consumerKey)?.active) {
      console.log('running llop');
      try {
        await this.consumeBatch(
          streamName,
          groupName,
          consumerName,
          batchSize,
          blockTime,
          redisClient,
        );
      } catch (error) {
        this.logger.error(
          `Error in consumption loop for ${streamName}:`,
          error,
        );
        // Wait before retrying to avoid tight error loops
        await this.sleep(5000);
      }
    }

    this.logger.log(`Consumer stopped for ${consumerKey}`);
  }

  /**
   * Stop consuming from a specific stream
   */
  async stopConsuming(streamName: string, groupName: string): Promise<void> {
    const consumerKey = `${streamName}:${groupName}`;
    const consumer = this.activeConsumers.get(consumerKey);
    if (consumer) {
      consumer.client = null;
      consumer.active = false;
    }
    // this.activeConsumers.set(consumerKey, {
    //   active: false,
    // });
    this.logger.log(`Stopping consumer for ${consumerKey}`);
  }

  /**
   * Stop all active consumers on module destroy
   */
  async onModuleDestroy(): Promise<void> {
    this.logger.log('Stopping all active consumers...');
    this.activeConsumers.forEach((_, key) => {
      const consumer = this.activeConsumers.get(key);
      if (consumer) {
        consumer.client = null;
        consumer.active = false;
      }
      // this.activeConsumers.set(key, false);
    });
  }

  /**
   * Ensure consumer group exists, create if not
   */
  private async ensureConsumerGroup(
    streamName: string,
    groupName: string,
    redisClient: Redis,
  ): Promise<void> {
    try {
      await redisClient.xgroup(
        'CREATE',
        streamName,
        groupName,
        '0',
        'MKSTREAM',
      );
      this.logger.verbose(
        `Created consumer group: ${groupName} for stream: ${streamName}`,
      );
    } catch (error: any) {
      if (error.message.includes('BUSYGROUP')) {
        this.logger.verbose(
          `Consumer group already exists: ${groupName} for stream: ${streamName}`,
        );
      } else {
        throw error;
      }
    }
  }

  /**
   * Consume a batch of messages from the stream
   */
  private async consumeBatch(
    streamName: string,
    groupName: string,
    consumerName: string,
    batchSize: number,
    blockTime: number,
    redisClient: Redis,
  ): Promise<void> {
    console.log('blocktime', blockTime.toString());
    const messages = await redisClient.xreadgroup(
      'GROUP',
      groupName,
      consumerName,
      'COUNT',
      batchSize.toString(),
      'BLOCK',
      blockTime.toString(),
      'STREAMS',
      streamName,
      '>',
    );

    if (!messages || messages.length === 0) {
      return;
    }

    for (const stream of messages) {
      const streamArray = stream as [string, Array<[string, string[]]>];
      const streamMessages = streamArray[1] || [];

      for (const message of streamMessages) {
        await this.processMessage(message, streamName, groupName, redisClient);
      }
    }
  }

  /**
   * Process a single message from the stream
   */
  private async processMessage(
    message: [string, string[]],
    streamName: string,
    groupName: string,
    redisClient: Redis,
  ): Promise<void> {
    const messageId = message[0];
    const fields = this.parseMessageFields(message[1]);

    try {
      // Parse the event
      const event = this.parseEvent(messageId, fields);

      // Find and execute the appropriate handler
      const handler = this.eventHandlers.get(event.type);

      if (!handler) {
        this.logger.warn(
          `No handler registered for event type: ${event.type}. Skipping message ${messageId}`,
        );
      } else {
        console.log('running evenet handler');
        await handler.handle(event);
      }

      // Acknowledge the message
      await redisClient.xack(streamName, groupName, messageId);
      this.logger.debug(`Acknowledged message: ${messageId}`);
    } catch (error) {
      this.logger.error(`Error processing message ${messageId}:`, error);
      // Note: In production, you might want to implement dead-letter queue or retry logic
    }
  }

  /**
   * Parse message fields from Redis stream format
   */
  private parseMessageFields(fields: string[]): Record<string, string> {
    const messageData: Record<string, string> = {};
    for (let i = 0; i < fields.length; i += 2) {
      messageData[fields[i]] = fields[i + 1];
    }
    return messageData;
  }

  /**
   * Parse event from message fields
   */
  private parseEvent(
    messageId: string,
    fields: Record<string, string>,
  ): IRedisEvent {
    const type = fields.type as EventType;
    const dataString = fields.data;

    let data: any;
    try {
      data = JSON.parse(dataString);
    } catch (error) {
      this.logger.warn(
        `Failed to parse JSON data for message ${messageId}, using raw string`,
      );
      data = dataString;
    }

    return {
      type,
      data,
      messageId,
    };
  }

  /**
   * Sleep utility for waiting
   */
  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
