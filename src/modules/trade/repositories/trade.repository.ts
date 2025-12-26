import { Repository } from 'typeorm';
// import { OrderEntiry } from './order.entity';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { TradeEntity } from '../entities/trade.entity';

@Injectable()
export class TradeRepository {
  constructor(
    @InjectRepository(TradeEntity)
    private readonly tradeRepo: Repository<TradeEntity>,
  ) {}

  async save(tradeData: Partial<TradeEntity>): Promise<TradeEntity> {
    const trade = this.tradeRepo.create(tradeData);
    return await this.tradeRepo.save(trade);
  }

  async findOne(options: {
    where: { id: string };
  }): Promise<TradeEntity | null> {
    return await this.tradeRepo.findOne(options);
  }
}
