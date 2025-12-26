import {
  OrderSide,
  OrderStatus,
  OrderType,
} from 'src/common/enums/exchange.enums';
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
// import { OrderSide, OrderType, OrderStatus } from '@exchange/types';

@Entity('orders')
// @Index(['userId', 'tradingPairId'])
// @Index(['status', 'createdAt'])
// @Index(['tradingPairId', 'status'])
export class OrderEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  //   @Column({ name: 'user_id', type: 'uuid' })
  //   @Index()
  //   userId: string;

  @Column({ name: 'trading_pair_id', type: 'int' })
  @Index()
  tradingPairId: number;

  @Column({
    type: 'enum',
    enum: OrderSide,
  })
  side: OrderSide;

  @Column({
    type: 'enum',
    enum: OrderType,
  })
  type: OrderType;

  //   TODO: research on the decimal scale
  @Column({
    type: 'decimal',
    precision: 36,
    scale: 18,
    nullable: true,
  })
  price: string;

  @Column({
    type: 'decimal',
    precision: 36,
    scale: 18,
  })
  quantity: string;

  @Column({
    name: 'filled_quantity',
    type: 'decimal',
    precision: 36,
    scale: 18,
    default: '0',
  })
  filledQuantity: string;

  @Column({
    type: 'enum',
    enum: OrderStatus,
    default: OrderStatus.OPEN,
  })
  @Index()
  status: OrderStatus;

  //   @Column({ name: 'lock_id', type: 'uuid', nullable: true })
  //   lockId: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  get remainingQuantity(): string {
    return (
      parseFloat(this.quantity) - parseFloat(this.filledQuantity)
    ).toString();
  }
}
