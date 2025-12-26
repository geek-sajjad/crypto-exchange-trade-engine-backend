import { Module } from '@nestjs/common';
import { TradeRepository } from './repositories/trade.repository';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TradeEntity } from './entities/trade.entity';

@Module({
  imports: [TypeOrmModule.forFeature([TradeEntity])],
  providers: [TradeRepository],
  exports: [TradeRepository],
})
export class TradeModule {}
