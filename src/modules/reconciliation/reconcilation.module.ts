import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ReconcilationService } from './reconcilation.service';
import { OrderEntiry } from '../order/order.entity';
import { ConfigService } from '@nestjs/config';
import { configRedis } from 'src/config/redis.config';

@Module({
  imports: [TypeOrmModule.forFeature([OrderEntiry])],
  providers: [
    ReconcilationService,
    {
      provide: 'REDIS_CLIENT',
      useFactory: (configService: ConfigService) => {
        return configRedis(configService);
      },
      inject: [ConfigService],
    },
  ],
  exports: [ReconcilationService],
})
export class ReconcilationModule {}
