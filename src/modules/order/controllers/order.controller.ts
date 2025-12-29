import { Controller, Get, Logger } from '@nestjs/common';
import { OrderService } from '../services/order.service';
import { OrderEntity } from '../entities/order.entity';

@Controller('orders')
export class OrderController {
  private readonly logger = new Logger(OrderController.name);

  constructor(private readonly orderService: OrderService) {}

  @Get('create-test')
  async createTestOrder(): Promise<OrderEntity> {
    this.logger.log('Manual test: Creating order via GET endpoint');
    return await this.orderService.createOrder();
  }
}

