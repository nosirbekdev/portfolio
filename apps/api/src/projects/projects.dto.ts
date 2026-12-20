import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Locale } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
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
import { LangQuery } from '../common/i18n';
import { IsLinkTarget, IsTranslationSet } from '../common/validators';

export const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export class ListProjectsQuery extends LangQuery {
  @ApiPropertyOptional({ description: 'Category slug' })
  @IsOptional()
  @Matches(SLUG_PATTERN)
  category?: string;

  @ApiPropertyOptional({ description: 'Tag slug' })
  @IsOptional()
  @Matches(SLUG_PATTERN)
  tag?: string;

  @ApiPropertyOptional({ description: 'nextCursor from the previous page, passed back unchanged' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  cursor?: string;

  @ApiPropertyOptional({ default: 12, maximum: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit = 12;
}

export class ProjectTranslationDto {
  @ApiProperty({ enum: Locale })
  @IsEnum(Locale)
  locale!: Locale;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  title!: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  summary!: string;

  @ApiPropertyOptional({ description: 'Markdown. Render it without raw HTML.' })
  @IsOptional()
  @IsString()
  @MaxLength(20_000)
  descriptionMd?: string;
}

export class ProjectDto {
  @ApiProperty({ example: 'toza-platform' })
  @Matches(SLUG_PATTERN)
  @MaxLength(120)
  slug!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsLinkTarget()
  imageUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsLinkTarget()
  url?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsLinkTarget()
  githubUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  categoryId?: string;

  @ApiProperty()
  @IsInt()
  @Min(0)
  @Max(10_000)
  sortOrder!: number;

  @ApiProperty({ type: [String], example: ['Next.js', 'NestJS'] })
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(60, { each: true })
  tags!: string[];

  @ApiProperty({ type: [ProjectTranslationDto] })
  @IsArray()
  @IsTranslationSet()
  @ValidateNested({ each: true })
  @Type(() => ProjectTranslationDto)
  translations!: ProjectTranslationDto[];
}
