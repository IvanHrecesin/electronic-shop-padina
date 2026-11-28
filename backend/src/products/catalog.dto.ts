import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { AttributeDataType, ProductStatus } from '@prisma/client';
import { PaginationQuery } from '../common/pagination';

const toBool = ({ value }: { value: unknown }) => value === true || value === 'true' || value === '1';

// ---------------- Categories ----------------

export class CategoryDto {
  @IsString() @MinLength(2) @MaxLength(120) name: string;
  @IsOptional() @IsString() @MaxLength(120) nameEn?: string | null;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() parentId?: string | null;
  @IsOptional() @IsString() @MaxLength(1000) description?: string | null;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(10000) sortOrder?: number;
}

export class CategoryQuery {
  @IsOptional() @Transform(toBool) @IsBoolean() includeArchived?: boolean;
}

export class AssignBrandsDto {
  @IsArray() @IsUUID('all', { each: true }) brandIds: string[];
}

export class AttributeDefinitionDto {
  @ApiProperty({ example: 'capacity_l' })
  @Matches(/^[a-z][a-z0-9_]{1,49}$/, { message: 'validation.attributeCode' })
  code: string;
  @IsString() @MinLength(1) @MaxLength(100) labelSr: string;
  @IsString() @MinLength(1) @MaxLength(100) labelEn: string;
  @IsEnum(AttributeDataType) dataType: AttributeDataType;
  @IsOptional() @IsString() @MaxLength(20) unit?: string | null;
  @IsOptional() @IsArray() @IsString({ each: true }) @MaxLength(60, { each: true }) options?: string[];
  @IsOptional() @IsBoolean() isRequired?: boolean;
  @IsOptional() @IsBoolean() isFilterable?: boolean;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) sortOrder?: number;
}

// ---------------- Brands ----------------

export class BrandDto {
  @IsString() @MinLength(1) @MaxLength(80) name: string;
  @IsOptional() @IsString() @MaxLength(200) website?: string | null;
  @IsOptional() @IsString() @MaxLength(1000) description?: string | null;
  @IsOptional() @IsString() @MaxLength(300) serviceContact?: string | null;
  @IsOptional() @IsString() @MaxLength(50) servicePhone?: string | null;
  @IsOptional() @IsString() @MaxLength(120) serviceEmail?: string | null;
}

export class BrandQuery extends PaginationQuery {
  @IsOptional() @Transform(toBool) @IsBoolean() includeArchived?: boolean;
}

// ---------------- Products ----------------

export class AttributeValueDto {
  @IsUUID() definitionId: string;
  @ApiPropertyOptional({ oneOf: [{ type: 'string' }, { type: 'number' }, { type: 'boolean' }] })
  @IsOptional()
  value?: string | number | boolean | null;
}

export class ProductDto {
  @IsString() @MinLength(2) @MaxLength(200) name: string;
  @ApiPropertyOptional({ description: 'Generated automatically when empty' })
  @IsOptional() @IsString() @MaxLength(60) @Matches(/^[A-Za-z0-9._\-/]*$/, { message: 'validation.sku' }) sku?: string;
  @IsOptional() @IsString() @MaxLength(60) internalCode?: string | null;
  @IsOptional() @ValidateIf((_, v) => v !== null && v !== '') @Matches(/^\d{8,14}$/, { message: 'validation.ean' }) ean?: string | null;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() brandId?: string | null;
  @IsOptional() @IsString() @MaxLength(120) model?: string | null;
  @IsUUID() categoryId: string;
  @IsOptional() @IsString() @MaxLength(5000) description?: string | null;
  @IsUUID() taxCategoryId: string;
  @IsOptional() @IsString() @MaxLength(10) unit?: string;
  @ApiPropertyOptional({ description: 'Ignored on update for users without products.view_cost' })
  @IsOptional() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(999_999_999) purchasePrice?: number;
  @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(999_999_999) retailPrice: number;
  @IsOptional() @ValidateIf((_, v) => v !== null) @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) discountPrice?: number | null;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(100000) minStock?: number;
  @IsOptional() @ValidateIf((_, v) => v !== null) @Type(() => Number) @IsInt() @Min(0) @Max(240) warrantyMonths?: number | null;
  @IsOptional() @IsBoolean() trackSerial?: boolean;
  @IsOptional() @IsEnum(ProductStatus) status?: ProductStatus;
  @IsOptional() @IsString() @MaxLength(60) color?: string | null;
  @IsOptional() @ValidateIf((_, v) => v !== null) @Type(() => Number) @IsInt() @Min(0) @Max(100000) widthMm?: number | null;
  @IsOptional() @ValidateIf((_, v) => v !== null) @Type(() => Number) @IsInt() @Min(0) @Max(100000) heightMm?: number | null;
  @IsOptional() @ValidateIf((_, v) => v !== null) @Type(() => Number) @IsInt() @Min(0) @Max(100000) depthMm?: number | null;
  @IsOptional() @ValidateIf((_, v) => v !== null) @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) weightKg?: number | null;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() defaultSupplierId?: string | null;
  @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => AttributeValueDto) attributes?: AttributeValueDto[];
  @IsOptional() @IsString() @MaxLength(200) priceChangeReason?: string;
}

export class ProductQuery extends PaginationQuery {
  @IsOptional() @IsUUID() brandId?: string;
  @IsOptional() @IsUUID() categoryId?: string;
  @IsOptional() @IsEnum(ProductStatus) status?: ProductStatus;
  @IsOptional() @IsIn(['in', 'low', 'out']) stock?: 'in' | 'low' | 'out';
  @IsOptional() @IsIn(['name', 'sku', 'retailPrice', 'createdAt']) sortBy?: 'name' | 'sku' | 'retailPrice' | 'createdAt';
}

export class ProductImageUpdateDto {
  @IsOptional() @IsBoolean() isPrimary?: boolean;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) sortOrder?: number;
  @IsOptional() @IsString() @MaxLength(200) alt?: string | null;
}
