import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ReconcilationService } from './reconcilation.service';
import { OrderEntity } from '../order/entities/order.entity';

/**
 * Reconciliation Module
 * Uses the global Redis module for Redis client
 */
@Module({
  imports: [TypeOrmModule.forFeature([OrderEntity])],
  providers: [ReconcilationService],
  exports: [ReconcilationService],
})
export class ReconcilationModule {}
