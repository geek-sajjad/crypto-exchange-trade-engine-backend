import { Repository } from 'typeorm';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { OrderEntiry } from '../entities/order.entity';

@Injectable()
export class OrderRepository {
  constructor(
    @InjectRepository(OrderEntiry)
    private readonly orderRepo: Repository<OrderEntiry>,
  ) {}

  async save(orderData: Partial<OrderEntiry>): Promise<OrderEntiry> {
    const order = this.orderRepo.create(orderData);
    return await this.orderRepo.save(order);
  }

  async findOne(options: {
    where: { id: string };
  }): Promise<OrderEntiry | null> {
    return await this.orderRepo.findOne(options);
  }
}
