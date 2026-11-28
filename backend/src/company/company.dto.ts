import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { CostingMethod, WarehouseType } from '@prisma/client';

export class UpdateCompanyDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(200) name?: string;
  @IsOptional() @IsString() @MaxLength(200) legalName?: string | null;
  @ApiPropertyOptional({ description: '9 digits' })
  @IsOptional() @ValidateIf((_, v) => v !== null && v !== '') @Matches(/^\d{9}$/, { message: 'validation.pib' }) pib?: string | null;
  @ApiPropertyOptional({ description: '8 digits (matični broj)' })
  @IsOptional() @ValidateIf((_, v) => v !== null && v !== '') @Matches(/^\d{8}$/, { message: 'validation.registrationNumber' }) registrationNumber?: string | null;
  @IsOptional() @IsString() @MaxLength(10) activityCode?: string | null;
  @IsOptional() @IsString() @MaxLength(200) address?: string | null;
  @IsOptional() @IsString() @MaxLength(100) city?: string | null;
  @IsOptional() @IsString() @MaxLength(10) postalCode?: string | null;
  @IsOptional() @IsString() @MaxLength(50) phone?: string | null;
  @IsOptional() @ValidateIf((_, v) => v !== null && v !== '') @IsEmail() email?: string | null;
  @IsOptional() @IsString() @MaxLength(200) website?: string | null;
  @IsOptional() @IsString() @MaxLength(40) bankAccount?: string | null;
}

export class UpdateSettingsDto {
  @IsOptional() @IsIn(['sr', 'en']) defaultLanguage?: string;
  /** Only weighted average costing is implemented; FIFO is reserved for a later phase. */
  @IsOptional() @IsEnum(CostingMethod) @IsIn([CostingMethod.WEIGHTED_AVERAGE], { message: 'settings.costingNotSupported' }) costingMethod?: CostingMethod;
  @IsOptional() @ValidateIf((_, v) => v !== null) @Type(() => Number) @IsInt() @Min(0) @Max(240) defaultWarrantyMonths?: number | null;
  @IsOptional() @IsBoolean() lowStockAlertsEnabled?: boolean;
  @IsOptional() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(100) maxDiscountPercent?: number;
  @IsOptional() @IsString() @MaxLength(500) receiptFooter?: string | null;
}

export class LocationDto {
  @IsString() @MinLength(1) @MaxLength(20) code: string;
  @IsString() @MinLength(2) @MaxLength(120) name: string;
  @IsOptional() @IsString() @MaxLength(200) address?: string | null;
  @IsOptional() @IsString() @MaxLength(100) city?: string | null;
  @IsOptional() @IsString() @MaxLength(50) phone?: string | null;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class WarehouseDto {
  @IsString() @MinLength(1) @MaxLength(20) code: string;
  @IsString() @MinLength(2) @MaxLength(120) name: string;
  @IsOptional() @IsEnum(WarehouseType) type?: WarehouseType;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsString() locationId?: string | null;
  @IsOptional() @IsBoolean() isDefault?: boolean;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class TaxCategoryDto {
  @IsString() @MinLength(1) @MaxLength(20) code: string;
  @ApiPropertyOptional({ description: 'Fiscal tax label as configured on the PFR' })
  @IsString() @MinLength(1) @MaxLength(4) label: string;
  @IsString() @MinLength(2) @MaxLength(100) name: string;
  @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(100) rate: number;
  @IsOptional() @IsBoolean() isDefault?: boolean;
  @IsOptional() @IsBoolean() isActive?: boolean;
}
