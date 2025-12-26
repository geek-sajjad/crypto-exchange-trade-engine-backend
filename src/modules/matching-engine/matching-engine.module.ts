import { Module } from '@nestjs/common';
import { MatchingEngineService } from './matching-engine.service';
import { OrderBookService } from './order-book.service';
import { ConfigService } from '@nestjs/config';
import { configRedis } from 'src/config/redis.config';

@Module({
  providers: [
    MatchingEngineService,
    OrderBookService,
    {
      provide: 'REDIS_CLIENT',
      useFactory: async (configService: ConfigService) => {
        return await configRedis(configService);
      },
      inject: [ConfigService],
    },
  ],
  exports: [MatchingEngineService, OrderBookService],
})
export class MatchingEngineModule {}
