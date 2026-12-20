import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { LinkKind, Locale } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { IsLinkTarget, IsTranslationSet } from '../common/validators';

export class ProfileTranslationDto {
  @ApiProperty({ enum: Locale })
  @IsEnum(Locale)
  locale!: Locale;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  fullName!: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  headline!: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(600)
  bio!: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  location!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsLinkTarget()
  resumeUrl?: string;

  @ApiPropertyOptional({ type: [String], example: ['Oʻzbek (ona tili)', 'Ingliz (A2)'] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(8)
  @IsString({ each: true })
  @MaxLength(60, { each: true })
  languages?: string[];
}

export class ProfileLinkDto {
  @ApiProperty({ enum: LinkKind })
  @IsEnum(LinkKind)
  kind!: LinkKind;

  @ApiProperty({ description: 'http(s) URL, or mailto: for EMAIL links' })
  @IsString()
  @MaxLength(2048)
  url!: string;
}

export class UpsertProfileDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsLinkTarget()
  avatarUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  @MaxLength(254)
  email?: string;

  @ApiPropertyOptional({ example: '+998 90 123 45 67' })
  @IsOptional()
  @Matches(/^(?=.{7,32}$)\+?[0-9 ()-]+$/)
  phone?: string;

  @ApiProperty()
  @IsInt()
  @Min(1990)
  @Max(2100)
  careerStartYear!: number;

  @ApiProperty()
  @IsBoolean()
  openToWork!: boolean;

  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMaxSize(24)
  @IsString({ each: true })
  @MaxLength(40, { each: true })
  skills!: string[];

  @ApiProperty({ type: [ProfileTranslationDto] })
  @IsArray()
  @IsTranslationSet()
  @ValidateNested({ each: true })
  @Type(() => ProfileTranslationDto)
  translations!: ProfileTranslationDto[];

  @ApiProperty({ type: [ProfileLinkDto] })
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => ProfileLinkDto)
  links!: ProfileLinkDto[];
}
