import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

@Entity('trades')
// @Index(['buyOrderId'])
// @Index(['sellOrderId'])
// @Index(['buyerId'])
// @Index(['sellerId'])
// @Index(['tradingPairId', 'executedAt'])
export class TradeEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'trading_pair_id' })
  // @Index()
  tradingPairId: string;

  @Column({ name: 'buy_order_id', type: 'uuid' })
  buyOrderId: string;

  @Column({ name: 'sell_order_id', type: 'uuid' })
  sellOrderId: string;

  @Column({
    type: 'decimal',
    precision: 36,
    scale: 18,
  })
  price: string;

  @Column({
    type: 'decimal',
    precision: 36,
    scale: 18,
  })
  quantity: string;

  // @Column({ name: 'buyer_id', type: 'uuid' })
  // buyerId: string;

  // @Column({ name: 'seller_id', type: 'uuid' })
  // sellerId: string;

  @Column({
    name: 'buyer_fee',
    type: 'decimal',
    precision: 36,
    scale: 18,
    default: '0',
  })
  buyerFee: string;

  @Column({
    name: 'seller_fee',
    type: 'decimal',
    precision: 36,
    scale: 18,
    default: '0',
  })
  sellerFee: string;

  @CreateDateColumn({ name: 'executed_at' })
  executedAt: Date;
}
