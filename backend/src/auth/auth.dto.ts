import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsIn, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class LoginDto {
  @ApiProperty({ example: 'admin@padina.local' })
  @IsEmail()
  @MaxLength(254)
  email: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  password: string;
}

export const PASSWORD_RULE = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{10,}$/;

export class ChangePasswordDto {
  @IsString()
  @MaxLength(200)
  currentPassword: string;

  @ApiProperty({ description: 'Min 10 characters, upper, lower case and a digit' })
  @IsString()
  @MaxLength(200)
  @Matches(PASSWORD_RULE, { message: 'validation.passwordWeak' })
  newPassword: string;
}

export class PreferencesDto {
  @ApiProperty({ enum: ['sr', 'en'] })
  @IsIn(['sr', 'en'])
  language: 'sr' | 'en';
}
