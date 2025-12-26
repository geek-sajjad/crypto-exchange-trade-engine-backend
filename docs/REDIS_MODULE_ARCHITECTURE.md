# Redis Module Architecture

## Overview

This document describes the modular Redis architecture implemented in the core-exchange-backend application. The architecture follows SOLID principles to ensure maintainability, testability, and extensibility.

## Architecture Components

### 1. Redis Module (`src/modules/redis/`)

The core module that provides Redis functionality to the entire application.

#### Structure:
```
src/modules/redis/
├── abstracts/
│   └── base-event-handler.abstract.ts    # Base class for event handlers
├── decorators/
│   └── redis-event-handler.decorator.ts  # Decorator for marking handlers
├── interfaces/
│   ├── redis-client.interface.ts         # Redis client abstraction
│   └── redis-event.interface.ts          # Event-related interfaces
├── services/
│   └── redis-stream-consumer.service.ts  # Stream consumption service
├── examples/
│   ├── how-to-add-event-handler.example.ts
│   └── how-to-use-redis-client.example.ts
├── redis.module.ts                       # Main module definition
└── index.ts                              # Public API exports
```

#### Key Features:
- **Global Redis Client**: Single Redis connection shared across the application
- **Stream Consumer Service**: Handles Redis stream consumption with automatic acknowledgment
- **Event Handler Pattern**: Strategy pattern for handling different event types
- **Type Safety**: Full TypeScript support with interfaces and generics
- **Error Handling**: Built-in error handling and logging

### 2. Event Consumer Module (`src/modules/event-consumer/`)

Implements specific event handlers for the exchange system.

#### Structure:
```
src/modules/event-consumer/
├── handlers/
│   ├── trade-executed.handler.ts    # Handles trade execution events
│   ├── order-created.handler.ts     # Handles order creation events
│   └── index.ts
├── event-consumer.service.ts        # Orchestrates event consumption
└── event-consumer.module.ts         # Module definition
```

## SOLID Principles Implementation

### 1. Single Responsibility Principle (SRP)
- **RedisStreamConsumerService**: Only handles stream consumption logic
- **BaseEventHandler**: Only provides common handler functionality
- **Each Handler**: Handles one specific event type
- **RedisModule**: Only manages Redis infrastructure

### 2. Open/Closed Principle (OCP)
- **Adding New Handlers**: Create a new handler class without modifying existing code
- **Extending Functionality**: Extend BaseEventHandler for custom behavior
- **No Core Changes**: New event types don't require changes to the consumer service

### 3. Liskov Substitution Principle (LSP)
- All handlers extend `BaseEventHandler` and implement `IRedisEventHandler`
- Handlers can be used interchangeably by the consumer service
- Consistent interface across all event handlers

### 4. Interface Segregation Principle (ISP)
- **IRedisEventHandler**: Minimal interface with only required methods
- **IStreamConsumerConfig**: Focused configuration interface
- **IRedisEvent**: Simple event data structure

### 5. Dependency Inversion Principle (DIP)
- Services depend on abstractions (`IRedisEventHandler`, `REDIS_CLIENT_TOKEN`)
- Not on concrete implementations
- Easy to mock for testing

## Usage Examples

### Adding a New Event Handler

```typescript
import { Injectable } from '@nestjs/common';
import { EventType } from 'src/common.enums';
import { BaseEventHandler } from 'src/modules/redis';

export interface IMyEvent {
  id: string;
  data: string;
}

@Injectable()
export class MyEventHandler extends BaseEventHandler<IMyEvent> {
  constructor(
    // Inject required services
  ) {
    super(MyEventHandler.name);
  }

  getSupportedEventType(): EventType {
    return EventType.MY_EVENT;
  }

  protected async handleEvent(data: IMyEvent): Promise<void> {
    // Implement your business logic here
    this.logger.verbose(`Processing event: ${data.id}`);
  }
}
```

### Registering the Handler

```typescript
// In event-consumer.module.ts
@Module({
  imports: [RedisModule.forFeature()],
  providers: [
    EventConsumerService,
    MyEventHandler,  // Add your handler
  ],
})
export class EventConsumerModule {}

// In event-consumer.service.ts
constructor(
  private readonly redisStreamConsumer: RedisStreamConsumerService,
  private readonly myEventHandler: MyEventHandler,
) {}

async onModuleInit() {
  this.redisStreamConsumer.registerHandler(this.myEventHandler);
  
  this.redisStreamConsumer.startConsuming({
    streamName: StreamName.MY_STREAM,
    groupName: 'my-group',
    consumerName: 'my-consumer',
  });
}
```

### Using Redis Client Directly

```typescript
import { Injectable, Inject } from '@nestjs/common';
import Redis from 'ioredis';
import { REDIS_CLIENT_TOKEN } from 'src/modules/redis';

@Injectable()
export class MyService {
  constructor(
    @Inject(REDIS_CLIENT_TOKEN)
    private readonly redisClient: Redis,
  ) {}

  async cacheData(key: string, value: string): Promise<void> {
    await this.redisClient.set(key, value, 'EX', 3600);
  }
}
```

## Module Configuration

### App Module Setup

```typescript
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    RedisModule.forRoot({ isGlobal: true }),  // Global Redis module
    DatabaseModule,
    OrderModule,
    EventConsumerModule,
    // ... other modules
  ],
})
export class AppModule {}
```

### Environment Variables

```env
# Redis Configuration
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=
REDIS_DB=0
```

## Benefits of This Architecture

### 1. Maintainability
- Clear separation of concerns
- Easy to locate and modify specific functionality
- Self-documenting code structure

### 2. Testability
- Easy to mock dependencies
- Handlers can be tested in isolation
- No tight coupling between components

### 3. Extensibility
- Add new event handlers without modifying existing code
- Extend base classes for custom behavior
- Plugin-like architecture for handlers

### 4. Reusability
- Redis client can be used across all modules
- BaseEventHandler provides common functionality
- Consumer service can handle multiple streams

### 5. Type Safety
- Full TypeScript support
- Compile-time error detection
- Better IDE support and autocomplete

## Migration from Old Code

The old event consumer service has been refactored to use the new architecture:

### Before:
- Monolithic service with all logic in one file
- Hardcoded Redis client creation in each module
- Difficult to add new event types
- Mixed concerns (consumption + handling)

### After:
- Modular architecture with separated concerns
- Global Redis module with dependency injection
- Easy to add new handlers (just create a class)
- Clear separation between consumption and handling

## Best Practices

1. **One Handler Per Event Type**: Keep handlers focused on a single event type
2. **Use BaseEventHandler**: Extend the base class for common functionality
3. **Inject Dependencies**: Use constructor injection for services
4. **Type Your Events**: Define interfaces for event data
5. **Handle Errors**: Override `onError` for custom error handling
6. **Log Appropriately**: Use the built-in logger for consistency

## Testing

### Unit Testing a Handler

```typescript
describe('TradeExecutedHandler', () => {
  let handler: TradeExecutedHandler;
  let orderService: jest.Mocked<OrderService>;

  beforeEach(() => {
    orderService = {
      handleTradeExecution: jest.fn(),
    } as any;

    handler = new TradeExecutedHandler(orderService);
  });

  it('should handle trade execution', async () => {
    const event = {
      type: EventType.TRADE_EXECUTED,
      data: { tradeId: '123', /* ... */ },
      messageId: 'msg-1',
    };

    await handler.handle(event);

    expect(orderService.handleTradeExecution).toHaveBeenCalledWith(event.data);
  });
});
```

## Performance Considerations

- **Batch Processing**: Consumer processes messages in batches (default: 10)
- **Blocking Reads**: Uses XREADGROUP with BLOCK to avoid busy-waiting
- **Acknowledgment**: Messages are acknowledged after successful processing
- **Error Recovery**: Failed messages remain in the stream for retry
- **Connection Pooling**: Single Redis connection shared across the app

## Future Enhancements

Potential improvements to consider:

1. **Dead Letter Queue**: Move failed messages to a DLQ after N retries
2. **Metrics**: Add Prometheus metrics for monitoring
3. **Circuit Breaker**: Implement circuit breaker for Redis failures
4. **Message Prioritization**: Support for priority queues
5. **Batch Handlers**: Support for handlers that process multiple messages at once
6. **Dynamic Handler Registration**: Discover handlers automatically using decorators

## Conclusion

This architecture provides a solid foundation for Redis-based event consumption in the exchange system. It's designed to be easy to understand, extend, and maintain while following industry best practices and SOLID principles.

