import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { DocumentStatus, SerialStatus, StockMovementType } from '@prisma/client';
import { PaginationQuery } from '../common/pagination';

export class GoodsReceiptItemDto {
  @IsUUID() productId: string;
  @Type(() => Number) @IsInt() @Min(1) @Max(10000) quantity: number;
  @Type(() => Number) @IsNumber({ maxDecimalPlaces: 4 }) @Min(0) @Max(999_999_999) unitCost: number;
  @IsOptional() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(100) discountPercent?: number;
  @IsOptional() @IsArray() @ArrayMaxSize(10000) @IsString({ each: true }) @MaxLength(80, { each: true }) serialNumbers?: string[];
}

export class GoodsReceiptDto {
  @IsUUID() supplierId: string;
  @IsUUID() warehouseId: string;
  @IsOptional() @IsString() @MaxLength(60) supplierInvoiceNumber?: string | null;
  @IsOptional() @IsDateString() supplierInvoiceDate?: string | null;
  @IsOptional() @IsString() @MaxLength(2000) notes?: string | null;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(500) @ValidateNested({ each: true }) @Type(() => GoodsReceiptItemDto) items: GoodsReceiptItemDto[];
}

export class GoodsReceiptQuery extends PaginationQuery {
  @IsOptional() @IsEnum(DocumentStatus) status?: DocumentStatus;
  @IsOptional() @IsUUID() supplierId?: string;
}

export class StockQuery extends PaginationQuery {
  @IsOptional() @IsUUID() warehouseId?: string;
  @IsOptional() @IsUUID() categoryId?: string;
  @IsOptional() @IsIn(['in', 'low', 'out']) stock?: 'in' | 'low' | 'out';
}

export class MovementQuery extends PaginationQuery {
  @IsOptional() @IsUUID() productId?: string;
  @IsOptional() @IsUUID() warehouseId?: string;
  @IsOptional() @IsEnum(StockMovementType) type?: StockMovementType;
  @IsOptional() @IsDateString() from?: string;
  @IsOptional() @IsDateString() to?: string;
}

export class SerialQuery extends PaginationQuery {
  @IsOptional() @IsEnum(SerialStatus) status?: SerialStatus;
  @IsOptional() @IsUUID() productId?: string;
  @IsOptional() @IsUUID() warehouseId?: string;
  @IsOptional() @Transform(({ value }) => String(value).trim()) @IsString() @MaxLength(80) code?: string;
}
