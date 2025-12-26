import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ReconcilationService } from './reconcilation.service';
import { OrderEntiry } from '../order/entities/order.entity';

/**
 * Reconciliation Module
 * Uses the global Redis module for Redis client
 */
@Module({
  imports: [TypeOrmModule.forFeature([OrderEntiry])],
  providers: [ReconcilationService],
  exports: [ReconcilationService],
})
export class ReconcilationModule {}
