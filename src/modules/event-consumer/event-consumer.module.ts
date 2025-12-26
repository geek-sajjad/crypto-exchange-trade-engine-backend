import { Module } from '@nestjs/common';
import { EventConsumerService } from './event-consumer.service';
import { ConfigService } from '@nestjs/config';
import { configRedis } from 'src/config/redis.config';
import { OrderModule } from '../order/order.module';
// import { WalletModule } from '../wallet/wallet.module';
// import { TradingModule } from '../trading/trading.module';
// import { NotificationModule } from '../notification/notification.module';

@Module({
  imports: [OrderModule],
  providers: [
    EventConsumerService,
    {
      provide: 'REDIS_CLIENT',
      useFactory: (configService: ConfigService) => {
        return configRedis(configService);
      },
      inject: [ConfigService],
    },
  ],
})
export class EventConsumerModule {}
