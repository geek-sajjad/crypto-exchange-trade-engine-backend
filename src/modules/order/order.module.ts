import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OrderEntity } from './entities/order.entity';
import { TradeEntity } from '../trade/entities/trade.entity';
import { TradeModule } from '../trade/trade.module';
import { OrderService } from './services/order.service';
import { OrderRepository } from './repositories/order.repository';
import { MatchingEngineModule } from '../matching-engine/matching-engine.module';
import { OrderController } from './controllers/order.controller';

/**
 * Order Module
 * Uses the global Redis module for Redis client
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([OrderEntity]),
    TradeModule,
    MatchingEngineModule,
  ],
  controllers: [OrderController],
  providers: [OrderService, OrderRepository],
  exports: [OrderService],
})
export class OrderModule {}
