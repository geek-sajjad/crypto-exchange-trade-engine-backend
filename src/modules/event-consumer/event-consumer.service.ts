import { Injectable, Inject, OnModuleInit, Logger } from '@nestjs/common';
import { EventType, StreamName } from 'src/common.enums';
import { OrderService } from '../order/order.service';
import Redis from 'ioredis';
// import { WalletService } from '../wallet/wallet.service';
// import { TradingService } from '../trading/trading.service';
// import { NotificationService } from '../notification/notification.service';
// import {
//   StreamName,
//   EventType,
//   NotificationType,
//   ITradeExecutedEvent,
//   IOrderFilledEvent,
//   IOrderPartiallyFilledEvent,
// } from "@exchange/types";
// import { createthis.logger } from "@exchange/utils";

// const this.logger = createthis.logger("event-consumer");

// My Note: orders must be event-source
@Injectable()
export class EventConsumerService implements OnModuleInit {
  private logger: Logger = new Logger(EventConsumerService.name);

  constructor(
    @Inject('REDIS_CLIENT')
    private readonly redisClient: Redis,
    private readonly orderService: OrderService,
    // private readonly walletService: WalletService,
    // private readonly tradingService: TradingService,
    // private readonly notificationService: NotificationService,
  ) {}

  async onModuleInit() {
    this.logger.debug('running consumer module');

    // check to see could we have two while true loops?

    // Start consuming events from matching engine
    this.consumeTradeEvents().catch((error) => {
      this.logger.error('Error in trade event consumer:', error);
    });

    // this.consumeOrderEvents().catch((error) => {
    //   this.logger.error('Error in order event consumer:', error);
    // });
  }

  private async consumeTradeEvents() {
    const groupName = 'exchange-service-trades-group';
    const consumerName = 'exchange-service-trades-consumer';

    try {
      await this.redisClient.xgroup(
        'CREATE',
        StreamName.TRADES,
        groupName,
        '0',
        'MKSTREAM',
      );
      this.logger.verbose(`Created consumer group: ${groupName}`);
    } catch (error) {
      this.logger.verbose(`Consumer group already exists: ${groupName}`);
    }

    while (true) {
      try {
        const messages = await this.redisClient.xreadgroup(
          'GROUP',
          groupName,
          consumerName,
          'COUNT',
          '10',
          'BLOCK',
          '5000',
          'STREAMS',
          StreamName.TRADES,
          '>',
        );

        if (messages && messages.length > 0) {
          for (const stream of messages) {
            // stream is [streamName, [message1, message2, ...]]
            // where each message is [id, [field1, value1, field2, value2, ...]]
            const streamArray = stream as [string, Array<[string, string[]]>];
            const streamName = streamArray[0];
            const streamMessages = streamArray[1] || [];

            for (const message of streamMessages) {
              await this.handleTradeMessage(message, groupName);
            }
          }
        }
      } catch (error) {
        this.logger.error('Error consuming trade events:', error);
        await new Promise((resolve) => setTimeout(resolve, 5000));
      }
    }
  }

  // This is not going to run because there is no order event produced by the matching engine, unless it's going to be produced by itself.
  // Acctuly this is going to run by itself.
  // private async consumeOrderEvents() {
  //   const groupName = 'exchange-service-orders-group';
  //   const consumerName = 'exchange-service-orders-consumer';

  //   try {
  //     await this.redisClient.xGroupCreate(StreamName.ORDERS, groupName, '0', {
  //       MKSTREAM: true,
  //     });
  //     this.logger.verbose(`Created consumer group: ${groupName}`);
  //   } catch (error) {
  //     this.logger.verbose(`Consumer group already exists: ${groupName}`);
  //   }

  //   while (true) {
  //     try {
  //       const messages = await this.redisClient.xReadGroup(
  //         groupName,
  //         consumerName,
  //         [
  //           {
  //             key: StreamName.ORDERS,
  //             id: '>',
  //           },
  //         ],
  //         {
  //           COUNT: 10,
  //           BLOCK: 5000,
  //         },
  //       );

  //       if (messages && messages.length > 0) {
  //         for (const stream of messages) {
  //           for (const message of stream.messages) {
  //             await this.handleOrderMessage(message, groupName);
  //           }
  //         }
  //       }
  //     } catch (error) {
  //       this.logger.error('Error consuming order events:', error);
  //       await new Promise((resolve) => setTimeout(resolve, 5000));
  //     }
  //   }
  // }

  private async handleTradeMessage(message: any, groupName: string) {
    this.logger.debug('handle trademessage');
    try {
      console.log('message', message);
      // ioredis returns fields as an array of alternating key-value pairs
      const fields = message[1] || [];
      const messageData: Record<string, string> = {};
      for (let i = 0; i < fields.length; i += 2) {
        messageData[fields[i]] = fields[i + 1];
      }

      const type = messageData.type;
      const data = messageData.data;

      if (type === EventType.TRADE_EXECUTED) {
        const event: ITradeExecutedEvent = JSON.parse(data);
        this.logger.verbose(`Processing trade executed: ${event.tradeId}`);

        // Record the trade in the database
        await this.orderService.handleTradeExecution(event);

        // Update wallet balances
        // await this.walletService.processTradeBalances(event);

        this.logger.verbose(
          `Trade processed: tradeId=${event.tradeId}, buyerId=${event.buyerId}, sellerId=${event.sellerId}`,
        );
      }

      // message[0] is the message ID
      await this.redisClient.xack(StreamName.TRADES, groupName, message[0]);
    } catch (error) {
      this.logger.error('Error handling trade message:', error);
    }
  }

  // This seems to be useless.
  // private async handleOrderMessage(message: any, groupName: string) {
  //   try {
  //     const { type, data } = message.message;

  //     if (type === EventType.ORDER_FILLED) {
  //       const event: IOrderFilledEvent = JSON.parse(data);
  //       this.logger.verbose(`Processing order filled: ${event.orderId}`);

  //       // Update order status
  //       await this.tradingService.markOrderAsFilled(event.orderId);

  //       // Send notification
  //       await this.notificationService.sendNotification(
  //         event.userId,
  //         NotificationType.ORDER_FILLED,
  //         'Order Filled',
  //         `Your order has been filled completely.`,
  //         { orderId: event.orderId },
  //       );
  //     } else if (type === EventType.ORDER_PARTIALLY_FILLED) {
  //       const event: IOrderPartiallyFilledEvent = JSON.parse(data);
  //       this.logger.verbose(
  //         `Processing order partially filled: ${event.orderId}`,
  //       );

  //       // Update order status
  //       await this.tradingService.markOrderAsPartiallyFilled(
  //         event.orderId,
  //         event.filledQuantity,
  //       );

  //       // Send notification
  //       await this.notificationService.sendNotification(
  //         event.userId,
  //         NotificationType.ORDER_PARTIALLY_FILLED,
  //         'Order Partially Filled',
  //         `Your order has been partially filled.`,
  //         { orderId: event.orderId },
  //       );
  //     }

  //     await this.redisClient.xAck(StreamName.ORDERS, groupName, message.id);
  //   } catch (error) {
  //     this.logger.error('Error handling order message:', error);
  //   }
  // }
}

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
