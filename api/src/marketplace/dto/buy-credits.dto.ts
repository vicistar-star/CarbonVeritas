import { IsNumber, IsPositive } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class BuyCreditsDto {
  @ApiProperty({ example: 10 })
  @IsNumber()
  @IsPositive()
  amount!: number;
}
