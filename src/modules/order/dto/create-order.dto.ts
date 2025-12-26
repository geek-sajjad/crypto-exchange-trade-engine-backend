import { IsEnum, IsNotEmpty, IsString, IsUUID } from 'class-validator';
import { OrderSide, OrderType } from 'src/common.enums';

export class CreateOrderDto {
  @IsUUID()
  @IsNotEmpty()
  tradingPairId: string;

  @IsEnum(OrderSide)
  @IsNotEmpty()
  side: OrderSide;

  @IsEnum(OrderType)
  @IsNotEmpty()
  type: OrderType;

  // @ValidateIf((o) => o.type === OrderType.LIMIT)
  @IsString()
  @IsNotEmpty()
  price: string;

  @IsString()
  @IsNotEmpty()
  quantity: string;
}
