import { Transform } from 'class-transformer';
import { IsBoolean, IsEmail, IsEnum, IsIn, IsOptional, IsString, Matches, MaxLength, ValidateIf } from 'class-validator';
import { CustomerType } from '@prisma/client';
import { PaginationQuery } from '../common/pagination';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const present = (_: object, v: unknown) => v !== null && v !== undefined && v !== '';

export class CustomerDto {
  @IsEnum(CustomerType) type: CustomerType;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(80) firstName?: string | null;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(80) lastName?: string | null;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(200) companyName?: string | null;
  @IsOptional() @ValidateIf(present) @Matches(/^\d{9}$/, { message: 'validation.pib' }) pib?: string | null;
  @IsOptional() @ValidateIf(present) @Matches(/^\d{8}$/, { message: 'validation.registrationNumber' }) registrationNumber?: string | null;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(200) address?: string | null;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(100) city?: string | null;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(10) postalCode?: string | null;
  @IsOptional() @ValidateIf(present) @Matches(/^[+\d][\d\s/-]{5,24}$/, { message: 'validation.phone' }) phone?: string | null;
  @IsOptional() @ValidateIf(present) @IsEmail({}, { message: 'validation.email' }) @MaxLength(254) email?: string | null;
  @IsOptional() @IsString() @MaxLength(2000) notes?: string | null;
  @IsOptional() @IsBoolean() marketingConsent?: boolean;
}

export class CustomerQuery extends PaginationQuery {
  @IsOptional() @IsEnum(CustomerType) type?: CustomerType;
  @IsOptional() @IsIn(['name', 'createdAt']) sortBy?: 'name' | 'createdAt';
}
