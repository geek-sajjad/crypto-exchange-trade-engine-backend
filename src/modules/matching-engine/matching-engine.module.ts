import { Module } from '@nestjs/common';
import { MatchingEngineService } from './services/matching-engine.service';
import { OrderBookService } from './services/order-book.service';

/**
 * Matching Engine Module
 * Uses the global Redis module for Redis client
 */
@Module({
  providers: [MatchingEngineService, OrderBookService],
  exports: [MatchingEngineService, OrderBookService],
})
export class MatchingEngineModule {}
