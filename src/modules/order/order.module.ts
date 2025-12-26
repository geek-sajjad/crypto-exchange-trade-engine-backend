import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OrderEntiry } from './order.entity';
import { OrderService } from './order.service';
import { OrderRepository } from './order.repository';
import { ConfigService } from '@nestjs/config';
import { configRedis } from 'src/config/redis.config';
import { TradeRepository } from './trade.repository';
import { TradeEntity } from './trade.entity';

@Module({
  imports: [TypeOrmModule.forFeature([OrderEntiry, TradeEntity])],
  providers: [
    OrderService,
    OrderRepository,
    TradeRepository,
    
    {
      provide: 'REDIS_CLIENT',
      useFactory: (configService: ConfigService) => {
        return configRedis(configService);
      },
      inject: [ConfigService],
    },
  ],
  exports: [OrderService],
})
export class OrderModule {}
