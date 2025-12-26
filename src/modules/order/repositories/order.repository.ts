import { Repository } from 'typeorm';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { OrderEntity } from '../entities/order.entity';

@Injectable()
export class OrderRepository {
  constructor(
    @InjectRepository(OrderEntity)
    private readonly orderRepo: Repository<OrderEntity>,
  ) {}

  async save(orderData: Partial<OrderEntity>): Promise<OrderEntity> {
    const order = this.orderRepo.create(orderData);
    return await this.orderRepo.save(order);
  }

  async findOne(options: {
    where: { id: string };
  }): Promise<OrderEntity | null> {
    return await this.orderRepo.findOne(options);
  }
}
