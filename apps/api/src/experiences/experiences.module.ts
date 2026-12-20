import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Post,
  Put,
  Query,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Locale, PublishStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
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
import { Public } from '../auth/auth.decorators';
import { PublicCache } from '../common/cache';
import { LangQuery, pickTranslation } from '../common/i18n';
import { RevalidateService } from '../common/revalidate.service';
import { connectTags, deleteUnusedTags, tagIdsOf, withTagRetry } from '../common/tags';
import { IsLinkTarget, IsTranslationSet } from '../common/validators';
import { PrismaService } from '../prisma/prisma.service';
import { releaseUploads, uploadIdsIn } from '../uploads/upload-refs';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
/**
 * Experiences are a short, hand-kept list (courses, jobs), so they are returned whole
 * rather than paged. The caps only bound a response if the table ever grows unexpectedly;
 * rows past them are not shown, so revisit with pagination long before reaching them.
 */
const PUBLIC_LIST_CAP = 100;
const ADMIN_LIST_CAP = 200;
const INCLUDE = { translations: true, tags: { orderBy: { name: 'asc' as const } } };

class ExperienceTranslationDto {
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
}

class ExperienceDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsLinkTarget()
  imageUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsLinkTarget()
  certificateUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsLinkTarget()
  url?: string;

  @ApiPropertyOptional({ example: '2023-02-01', description: 'Leave out for an undated entry' })
  @IsOptional()
  @Matches(DATE_PATTERN)
  startedAt?: string;

  @ApiPropertyOptional({ example: '2024-06-30' })
  @IsOptional()
  @Matches(DATE_PATTERN)
  endedAt?: string;

  @ApiProperty({ description: 'Finished, whether or not the end date is known' })
  @IsBoolean()
  isCompleted!: boolean;

  @ApiProperty()
  @IsInt()
  @Min(0)
  @Max(10_000)
  sortOrder!: number;

  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(60, { each: true })
  tags!: string[];

  @ApiProperty({ type: [ExperienceTranslationDto] })
  @IsArray()
  @IsTranslationSet()
  @ValidateNested({ each: true })
  @Type(() => ExperienceTranslationDto)
  translations!: ExperienceTranslationDto[];
}

/**
 * Rule failures are reported like the ValidationPipe's: code VALIDATION_FAILED and an
 * `errors` line that starts with the field name, so the admin form can place each one.
 */
function invalid(message: string): UnprocessableEntityException {
  return new UnprocessableEntityException({ message: [message] });
}

function toDate(value: string, field: string): Date {
  const date = new Date(`${value}T00:00:00.000Z`);
  // Catches values that match the pattern but are not real dates, like 2024-02-31.
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw invalid(`${field} is not a real date`);
  }
  return date;
}

function scalars(dto: ExperienceDto) {
  const startedAt = dto.startedAt ? toDate(dto.startedAt, 'startedAt') : null;
  const endedAt = dto.endedAt ? toDate(dto.endedAt, 'endedAt') : null;
  if (endedAt && !startedAt) {
    throw invalid('startedAt is required when endedAt is set');
  }
  if (endedAt && startedAt && endedAt < startedAt) {
    throw invalid('endedAt must not be before startedAt');
  }
  if (endedAt && !dto.isCompleted) {
    throw invalid('isCompleted must be true when endedAt is set');
  }
  return {
    imageUrl: dto.imageUrl ?? null,
    certificateUrl: dto.certificateUrl ?? null,
    url: dto.url ?? null,
    startedAt,
    endedAt,
    isCompleted: dto.isCompleted,
    sortOrder: dto.sortOrder,
  };
}

const day = (date: Date | null) => date?.toISOString().slice(0, 10) ?? null;

@Injectable()
class ExperiencesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly revalidate: RevalidateService,
  ) {}

  async list(locale: Locale) {
    const rows = await this.prisma.experience.findMany({
      where: { status: PublishStatus.PUBLISHED },
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
      take: PUBLIC_LIST_CAP,
      include: INCLUDE,
    });
    return rows.map((e) => {
      const t = pickTranslation(e.translations, locale);
      return {
        id: e.id,
        locale: t?.locale ?? locale,
        title: t?.title ?? '',
        summary: t?.summary ?? '',
        imageUrl: e.imageUrl,
        certificateUrl: e.certificateUrl,
        url: e.url,
        startedAt: day(e.startedAt),
        endedAt: day(e.endedAt),
        isCompleted: e.isCompleted,
        tags: e.tags.map((tag) => ({ slug: tag.slug, name: tag.name })),
      };
    });
  }

  listForAdmin() {
    return this.prisma.experience.findMany({
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
      take: ADMIN_LIST_CAP,
      include: INCLUDE,
    });
  }

  create(dto: ExperienceDto) {
    const data = scalars(dto);
    return withTagRetry(() =>
      this.prisma.experience.create({
        data: {
          ...data,
          tags: { connectOrCreate: connectTags(dto.tags) },
          translations: { create: dto.translations },
        },
        include: INCLUDE,
      }),
    );
  }

  async replace(id: string, dto: ExperienceDto) {
    const data = scalars(dto);
    const before = await this.findFiles(id);
    // One transaction, retried whole: tags the entry dropped go with the save that dropped them.
    const row = await withTagRetry(() =>
      this.prisma.$transaction(async (tx) => {
        const tagsBefore = await tagIdsOf(tx, { experienceId: id });
        const updated = await tx.experience.update({
          where: { id },
          data: {
            ...data,
            tags: { set: [], connectOrCreate: connectTags(dto.tags) },
            translations: { deleteMany: {}, create: dto.translations },
          },
          include: INCLUDE,
        });
        await deleteUnusedTags(tx, tagsBefore);
        return updated;
      }),
    );
    await this.revalidate.notify('experiences');
    // Files the entry no longer uses go, unless another record shares them.
    await releaseUploads(this.prisma, before);
    return row;
  }

  async setStatus(id: string, status: PublishStatus) {
    const found = await this.prisma.experience.updateMany({ where: { id }, data: { status } });
    if (found.count === 0) throw new NotFoundException();
    await this.revalidate.notify('experiences');
    return this.prisma.experience.findUnique({ where: { id }, include: INCLUDE });
  }

  async remove(id: string) {
    const before = await this.findFiles(id);
    await this.prisma.$transaction(async (tx) => {
      const tagsBefore = await tagIdsOf(tx, { experienceId: id });
      await tx.experience.delete({ where: { id } });
      // Tags only this entry used go with it; shared ones stay.
      await deleteUnusedTags(tx, tagsBefore);
    });
    await this.revalidate.notify('experiences');
    await releaseUploads(this.prisma, before);
  }

  /** Uploads the entry points at (image, certificate, link). */
  private async findFiles(id: string): Promise<string[]> {
    const row = await this.prisma.experience.findUnique({
      where: { id },
      select: {
        imageUrl: true,
        certificateUrl: true,
        url: true,
        translations: { select: { summary: true } },
      },
    });
    if (!row) return [];
    return uploadIdsIn([
      row.imageUrl,
      row.certificateUrl,
      row.url,
      ...row.translations.map((t) => t.summary),
    ]);
  }
}

@ApiTags('experiences')
@Controller()
class ExperiencesController {
  constructor(private readonly experiences: ExperiencesService) {}

  @Public()
  @PublicCache()
  @Get('experiences')
  list(@Query() query: LangQuery) {
    return this.experiences.list(query.lang);
  }

  @ApiBearerAuth()
  @Get('admin/experiences')
  listForAdmin() {
    return this.experiences.listForAdmin();
  }

  @ApiBearerAuth()
  @Post('admin/experiences')
  create(@Body() dto: ExperienceDto) {
    return this.experiences.create(dto);
  }

  @ApiBearerAuth()
  @Put('admin/experiences/:id')
  replace(@Param('id') id: string, @Body() dto: ExperienceDto) {
    return this.experiences.replace(id, dto);
  }

  @ApiBearerAuth()
  @Post('admin/experiences/:id/publish')
  @HttpCode(200)
  publish(@Param('id') id: string) {
    return this.experiences.setStatus(id, PublishStatus.PUBLISHED);
  }

  @ApiBearerAuth()
  @Post('admin/experiences/:id/unpublish')
  @HttpCode(200)
  unpublish(@Param('id') id: string) {
    return this.experiences.setStatus(id, PublishStatus.DRAFT);
  }

  @ApiBearerAuth()
  @Delete('admin/experiences/:id')
  @HttpCode(204)
  remove(@Param('id') id: string) {
    return this.experiences.remove(id);
  }
}

@Module({
  controllers: [ExperiencesController],
  providers: [ExperiencesService],
})
export class ExperiencesModule {}
