import {
  Inject,
  Injectable,
  Logger,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import Redis from 'ioredis';
import { OrderEntiry } from '../order/order.entity';
import { OrderStatus, StreamName, EventType } from 'src/common.enums';

interface Cursor {
  createdAt: Date;
  price: string | null;
  id: string;
}

@Injectable()
export class ReconcilationService implements OnApplicationBootstrap {
  private readonly logger = new Logger(ReconcilationService.name);

  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
    @Inject('REDIS_CLIENT')
    private readonly redisClient: Redis,
  ) {}

  /**
   * Lifecycle hook that runs after the application has fully started.
   * Automatically reconciles orders to Redis stream on startup.
   */
  async onApplicationBootstrap(): Promise<void> {
    this.logger.log('Application bootstrap: Starting order reconciliation...');
    try {
      const totalProcessed = await this.reconcileOrdersToRedisStream();
      this.logger.log(
        `Application bootstrap: Order reconciliation completed successfully. Total orders processed: ${totalProcessed}`,
      );
    } catch (error) {
      this.logger.error(
        'Application bootstrap: Failed to reconcile orders to Redis stream',
        error,
      );
      // Don't throw - allow the application to continue even if reconciliation fails
    }
  }

  /**
   * Reads all orders with OPEN or PARTIALLY_FILLED status from database
   * in batches using cursor-based pagination and sends them to Redis streams
   * in sorted order (by createdAt, then price).
   *
   * @param batchSize - Number of orders to process per batch (default: 100)
   * @returns Total number of orders processed
   */
  async reconcileOrdersToRedisStream(batchSize: number = 100): Promise<number> {
    this.logger.log(
      `Starting order reconciliation to Redis stream with batch size: ${batchSize}`,
    );

    // Check if Redis stream is empty before proceeding
    const streamLength = await this.redisClient.xlen(StreamName.ORDERS);
    if (streamLength > 0) {
      this.logger.warn(
        `Redis stream is not empty (${streamLength} entries). Reconciliation aborted to prevent duplicates.`,
      );
      return 0;
    }

    let totalProcessed = 0;
    let cursor: Cursor | null = null;
    let hasMore = true;

    while (hasMore) {
      const batch = await this.fetchOrderBatch(cursor, batchSize);

      if (batch.length === 0) {
        hasMore = false;
        break;
      }

      // Send batch to Redis stream in order
      await this.sendBatchToRedisStream(batch);

      totalProcessed += batch.length;
      this.logger.debug(
        `Processed batch: ${batch.length} orders (Total: ${totalProcessed})`,
      );

      // Update cursor for next iteration
      if (batch.length < batchSize) {
        hasMore = false;
      } else {
        const lastOrder = batch[batch.length - 1];
        cursor = {
          createdAt: lastOrder.createdAt,
          price: lastOrder.price,
          id: lastOrder.id,
        };
      }
    }

    this.logger.log(
      `Order reconciliation completed. Total orders processed: ${totalProcessed}`,
    );

    return totalProcessed;
  }

  /**
   * Fetches a batch of orders using cursor-based pagination.
   * Orders are sorted by createdAt ASC, then price ASC, then id ASC.
   */
  private async fetchOrderBatch(
    cursor: Cursor | null,
    batchSize: number,
  ): Promise<OrderEntiry[]> {
    const queryBuilder = this.dataSource
      .getRepository(OrderEntiry)
      .createQueryBuilder('order')
      .where('order.status IN (:...statuses)', {
        statuses: [OrderStatus.OPEN, OrderStatus.PARTIALLY_FILLED],
      })
      .orderBy('order.createdAt', 'ASC')
      .addOrderBy('order.price', 'ASC', 'NULLS LAST')
      .addOrderBy('order.id', 'ASC')
      .limit(batchSize);

    // Apply cursor condition for pagination
    if (cursor) {
      // Handle cursor-based pagination with proper NULL handling
      // Since we sort by createdAt ASC, price ASC (NULLS LAST), id ASC
      // We need to find orders that come after the cursor position
      if (cursor.price === null) {
        // If cursor price is NULL, we've already processed all non-NULL prices
        // for this createdAt. Get orders with createdAt > cursor OR
        // (createdAt = cursor AND price IS NULL AND id > cursor)
        queryBuilder.andWhere(
          `(
            order.createdAt > :cursorCreatedAt OR
            (order.createdAt = :cursorCreatedAt AND order.price IS NULL AND order.id > :cursorId)
          )`,
          {
            cursorCreatedAt: cursor.createdAt,
            cursorId: cursor.id,
          },
        );
      } else {
        // If cursor price is NOT NULL, compare normally
        queryBuilder.andWhere(
          `(
            order.createdAt > :cursorCreatedAt OR
            (order.createdAt = :cursorCreatedAt AND order.price IS NULL) OR
            (order.createdAt = :cursorCreatedAt AND order.price IS NOT NULL AND (
              CAST(order.price AS DECIMAL) > CAST(:cursorPrice AS DECIMAL) OR
              (CAST(order.price AS DECIMAL) = CAST(:cursorPrice AS DECIMAL) AND order.id > :cursorId)
            ))
          )`,
          {
            cursorCreatedAt: cursor.createdAt,
            cursorPrice: cursor.price,
            cursorId: cursor.id,
          },
        );
      }
    }

    return await queryBuilder.getMany();
  }

  /**
   * Sends a batch of orders to Redis stream.
   * Each order is sent as an ORDER_CREATED event to maintain consistency.
   */
  private async sendBatchToRedisStream(orders: OrderEntiry[]): Promise<void> {
    const pipeline = this.redisClient.pipeline();

    for (const order of orders) {
      // Format order data similar to publishOrderCreatedEvent in OrderService
      const orderData = {
        orderId: order.id,
        tradingPairId: order.tradingPairId,
        side: order.side,
        type: order.type,
        price: order.price,
        quantity: order.quantity,
        filledQuantity: order.filledQuantity,
        status: order.status,
        createdAt: order.createdAt.toISOString(),
      };

      pipeline.xadd(
        StreamName.ORDERS,
        '*',
        'type',
        EventType.ORDER_CREATED,
        'data',
        JSON.stringify(orderData),
      );
    }

    await pipeline.exec();
    this.logger.verbose(`Sent ${orders.length} orders to Redis stream`);
  }
}
