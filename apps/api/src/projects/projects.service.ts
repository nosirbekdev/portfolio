import { Injectable, NotFoundException } from '@nestjs/common';
import { Locale, Prisma, PublishStatus } from '@prisma/client';
import { decodeCursor, encodeCursor } from '../common/cursor';
import { pickTranslation } from '../common/i18n';
import { RevalidateService } from '../common/revalidate.service';
import { connectTags, deleteUnusedTags, tagIdsOf, withTagRetry } from '../common/tags';
import { PrismaService } from '../prisma/prisma.service';
import { releaseUploads, uploadIdsIn } from '../uploads/upload-refs';
import { ListProjectsQuery, ProjectDto } from './projects.dto';

const INCLUDE = {
  translations: true,
  tags: { orderBy: { name: 'asc' as const } },
  category: { include: { translations: true } },
};
type ProjectRow = Prisma.ProjectGetPayload<{ include: typeof INCLUDE }>;

@Injectable()
export class ProjectsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly revalidate: RevalidateService,
  ) {}

  async list(query: ListProjectsQuery) {
    // Rows after the cursor in (sortOrder, id) order; matches the orderBy below.
    const after = query.cursor && decodeCursor(query.cursor, { s: 'number', i: 'cuid' });
    // One extra row tells us whether another page exists without a COUNT.
    const rows = await this.prisma.project.findMany({
      where: {
        status: PublishStatus.PUBLISHED,
        category: query.category ? { slug: query.category } : undefined,
        tags: query.tag ? { some: { slug: query.tag } } : undefined,
        OR: after
          ? [{ sortOrder: { gt: after.s } }, { sortOrder: after.s, id: { gt: after.i } }]
          : undefined,
      },
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
      take: query.limit + 1,
      include: INCLUDE,
    });

    const page = rows.slice(0, query.limit);
    const last = page[page.length - 1];
    return {
      items: page.map((p) => toPublic(p, query.lang, false)),
      nextCursor: rows.length > query.limit ? encodeCursor({ s: last.sortOrder, i: last.id }) : null,
    };
  }

  async getBySlug(slug: string, locale: Locale) {
    const row = await this.prisma.project.findFirst({
      // Drafts answer 404, the same as a slug that does not exist.
      where: { slug, status: PublishStatus.PUBLISHED },
      include: INCLUDE,
    });
    if (!row) throw new NotFoundException();
    return toPublic(row, locale, true);
  }

  listForAdmin() {
    return this.prisma.project.findMany({
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
      take: 200,
      include: INCLUDE,
    });
  }

  async create(dto: ProjectDto) {
    const row = await withTagRetry(() =>
      this.prisma.project.create({
        data: {
          ...scalars(dto),
          tags: { connectOrCreate: connectTags(dto.tags) },
          translations: { create: dto.translations },
        },
        include: INCLUDE,
      }),
    );
    // Created as a draft, so nothing public changed yet.
    return row;
  }

  async replace(id: string, dto: ProjectDto) {
    const before = await this.findFiles(id);
    // One transaction, retried whole: tags the project dropped go with the save that dropped them.
    const row = await withTagRetry(() =>
      this.prisma.$transaction(async (tx) => {
        const tagsBefore = await tagIdsOf(tx, { projectId: id });
        const updated = await tx.project.update({
          where: { id },
          data: {
            ...scalars(dto),
            tags: { set: [], connectOrCreate: connectTags(dto.tags) },
            translations: { deleteMany: {}, create: dto.translations },
          },
          include: INCLUDE,
        });
        await deleteUnusedTags(tx, tagsBefore);
        return updated;
      }),
    );
    await this.revalidate.notify('projects');
    // Files the project no longer uses go, unless another record shares them.
    await releaseUploads(this.prisma, before);
    return row;
  }

  async setStatus(id: string, status: PublishStatus) {
    const current = await this.prisma.project.findUnique({ where: { id } });
    if (!current) throw new NotFoundException();
    const row = await this.prisma.project.update({
      where: { id },
      data: {
        status,
        // First publish date is kept across unpublish/republish.
        publishedAt:
          status === PublishStatus.PUBLISHED ? (current.publishedAt ?? new Date()) : undefined,
      },
      include: INCLUDE,
    });
    await this.revalidate.notify('projects');
    return row;
  }

  async remove(id: string) {
    const before = await this.findFiles(id);
    await this.prisma.$transaction(async (tx) => {
      const tagsBefore = await tagIdsOf(tx, { projectId: id });
      await tx.project.delete({ where: { id } });
      // Tags only this project used go with it; shared ones stay.
      await deleteUnusedTags(tx, tagsBefore);
    });
    await this.revalidate.notify('projects');
    await releaseUploads(this.prisma, before);
  }

  /** Uploads the project points at, from its addresses and its descriptions. */
  private async findFiles(id: string): Promise<string[]> {
    const row = await this.prisma.project.findUnique({
      where: { id },
      select: {
        imageUrl: true,
        url: true,
        githubUrl: true,
        translations: { select: { descriptionMd: true, summary: true } },
      },
    });
    if (!row) return [];
    return uploadIdsIn([
      row.imageUrl,
      row.url,
      row.githubUrl,
      ...row.translations.flatMap((t) => [t.descriptionMd, t.summary]),
    ]);
  }
}

function scalars(dto: ProjectDto) {
  return {
    slug: dto.slug,
    imageUrl: dto.imageUrl ?? null,
    url: dto.url ?? null,
    githubUrl: dto.githubUrl ?? null,
    categoryId: dto.categoryId ?? null,
    sortOrder: dto.sortOrder,
  };
}

function toPublic(p: ProjectRow, locale: Locale, withDescription: boolean) {
  const t = pickTranslation(p.translations, locale);
  return {
    slug: p.slug,
    locale: t?.locale ?? locale,
    title: t?.title ?? p.slug,
    summary: t?.summary ?? '',
    descriptionMd: withDescription ? (t?.descriptionMd ?? null) : undefined,
    imageUrl: p.imageUrl,
    url: p.url,
    githubUrl: p.githubUrl,
    category: p.category && {
      slug: p.category.slug,
      label: pickTranslation(p.category.translations, locale)?.label ?? p.category.slug,
    },
    tags: p.tags.map((tag) => ({ slug: tag.slug, name: tag.name })),
    publishedAt: p.publishedAt,
  };
}
