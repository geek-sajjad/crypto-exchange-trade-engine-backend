import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OrderEntiry } from './entities/order.entity';
import { TradeEntity } from '../trade/entities/trade.entity';
import { TradeModule } from '../trade/trade.module';
import { OrderService } from './services/order.service';
import { OrderRepository } from './repositories/order.repository';

/**
 * Order Module
 * Uses the global Redis module for Redis client
 */
@Module({
  imports: [TypeOrmModule.forFeature([OrderEntiry]), TradeModule],
  providers: [OrderService, OrderRepository],
  exports: [OrderService],
})
export class OrderModule {}
