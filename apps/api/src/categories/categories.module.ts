import { Body, Controller, Delete, Get, HttpCode, Injectable, Module, Param, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiTags } from '@nestjs/swagger';
import { Locale } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  IsInt,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Public } from '../auth/auth.decorators';
import { PublicCache } from '../common/cache';
import { LangQuery, pickTranslation } from '../common/i18n';
import { RevalidateService } from '../common/revalidate.service';
import { IsTranslationSet } from '../common/validators';
import { PrismaService } from '../prisma/prisma.service';

class CategoryTranslationDto {
  @ApiProperty({ enum: Locale })
  @IsEnum(Locale)
  locale!: Locale;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  label!: string;
}

class CategoryDto {
  @ApiProperty({ example: 'full-stack' })
  @Matches(/^[a-z0-9]+(-[a-z0-9]+)*$/)
  @MaxLength(80)
  slug!: string;

  @ApiProperty()
  @IsInt()
  @Min(0)
  @Max(10_000)
  sortOrder!: number;

  @ApiProperty({ type: [CategoryTranslationDto] })
  @IsArray()
  @IsTranslationSet()
  @ValidateNested({ each: true })
  @Type(() => CategoryTranslationDto)
  translations!: CategoryTranslationDto[];
}

@Injectable()
class CategoriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly revalidate: RevalidateService,
  ) {}

  async list(locale: Locale) {
    // A handful of rows by design, so no pagination.
    const rows = await this.prisma.category.findMany({
      orderBy: [{ sortOrder: 'asc' }, { slug: 'asc' }],
      include: { translations: true },
    });
    return rows.map((c) => ({
      slug: c.slug,
      label: pickTranslation(c.translations, locale)?.label ?? c.slug,
    }));
  }

  listForAdmin() {
    return this.prisma.category.findMany({
      orderBy: [{ sortOrder: 'asc' }, { slug: 'asc' }],
      include: { translations: true },
    });
  }

  async create(dto: CategoryDto) {
    const row = await this.prisma.category.create({
      data: { slug: dto.slug, sortOrder: dto.sortOrder, translations: { create: dto.translations } },
      include: { translations: true },
    });
    await this.revalidate.notify('categories');
    return row;
  }

  async replace(id: string, dto: CategoryDto) {
    const row = await this.prisma.category.update({
      where: { id },
      data: {
        slug: dto.slug,
        sortOrder: dto.sortOrder,
        translations: { deleteMany: {}, create: dto.translations },
      },
      include: { translations: true },
    });
    await this.revalidate.notify('categories', 'projects');
    return row;
  }

  async remove(id: string) {
    // Projects keep existing; their category becomes empty (ON DELETE SET NULL).
    await this.prisma.category.delete({ where: { id } });
    await this.revalidate.notify('categories', 'projects');
  }
}

@ApiTags('categories')
@Controller()
class CategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  @Public()
  @PublicCache()
  @Get('categories')
  list(@Query() query: LangQuery) {
    return this.categories.list(query.lang);
  }

  @ApiBearerAuth()
  @Get('admin/categories')
  listForAdmin() {
    return this.categories.listForAdmin();
  }

  @ApiBearerAuth()
  @Post('admin/categories')
  create(@Body() dto: CategoryDto) {
    return this.categories.create(dto);
  }

  @ApiBearerAuth()
  @Put('admin/categories/:id')
  replace(@Param('id') id: string, @Body() dto: CategoryDto) {
    return this.categories.replace(id, dto);
  }

  @ApiBearerAuth()
  @Delete('admin/categories/:id')
  @HttpCode(204)
  remove(@Param('id') id: string) {
    return this.categories.remove(id);
  }
}

@Module({
  controllers: [CategoriesController],
  providers: [CategoriesService],
})
export class CategoriesModule {}
