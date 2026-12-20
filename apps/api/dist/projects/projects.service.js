"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ProjectsService = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const cursor_1 = require("../common/cursor");
const i18n_1 = require("../common/i18n");
const revalidate_service_1 = require("../common/revalidate.service");
const tags_1 = require("../common/tags");
const prisma_service_1 = require("../prisma/prisma.service");
const upload_refs_1 = require("../uploads/upload-refs");
const INCLUDE = {
    translations: true,
    tags: { orderBy: { name: 'asc' } },
    category: { include: { translations: true } },
};
let ProjectsService = class ProjectsService {
    constructor(prisma, revalidate) {
        this.prisma = prisma;
        this.revalidate = revalidate;
    }
    async list(query) {
        const after = query.cursor && (0, cursor_1.decodeCursor)(query.cursor, { s: 'number', i: 'cuid' });
        const rows = await this.prisma.project.findMany({
            where: {
                status: client_1.PublishStatus.PUBLISHED,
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
            nextCursor: rows.length > query.limit ? (0, cursor_1.encodeCursor)({ s: last.sortOrder, i: last.id }) : null,
        };
    }
    async getBySlug(slug, locale) {
        const row = await this.prisma.project.findFirst({
            where: { slug, status: client_1.PublishStatus.PUBLISHED },
            include: INCLUDE,
        });
        if (!row)
            throw new common_1.NotFoundException();
        return toPublic(row, locale, true);
    }
    listForAdmin() {
        return this.prisma.project.findMany({
            orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
            take: 200,
            include: INCLUDE,
        });
    }
    async create(dto) {
        const row = await (0, tags_1.withTagRetry)(() => this.prisma.project.create({
            data: {
                ...scalars(dto),
                tags: { connectOrCreate: (0, tags_1.connectTags)(dto.tags) },
                translations: { create: dto.translations },
            },
            include: INCLUDE,
        }));
        return row;
    }
    async replace(id, dto) {
        const before = await this.findFiles(id);
        const row = await (0, tags_1.withTagRetry)(() => this.prisma.$transaction(async (tx) => {
            const tagsBefore = await (0, tags_1.tagIdsOf)(tx, { projectId: id });
            const updated = await tx.project.update({
                where: { id },
                data: {
                    ...scalars(dto),
                    tags: { set: [], connectOrCreate: (0, tags_1.connectTags)(dto.tags) },
                    translations: { deleteMany: {}, create: dto.translations },
                },
                include: INCLUDE,
            });
            await (0, tags_1.deleteUnusedTags)(tx, tagsBefore);
            return updated;
        }));
        await this.revalidate.notify('projects');
        await (0, upload_refs_1.releaseUploads)(this.prisma, before);
        return row;
    }
    async setStatus(id, status) {
        const current = await this.prisma.project.findUnique({ where: { id } });
        if (!current)
            throw new common_1.NotFoundException();
        const row = await this.prisma.project.update({
            where: { id },
            data: {
                status,
                publishedAt: status === client_1.PublishStatus.PUBLISHED ? (current.publishedAt ?? new Date()) : undefined,
            },
            include: INCLUDE,
        });
        await this.revalidate.notify('projects');
        return row;
    }
    async remove(id) {
        const before = await this.findFiles(id);
        await this.prisma.$transaction(async (tx) => {
            const tagsBefore = await (0, tags_1.tagIdsOf)(tx, { projectId: id });
            await tx.project.delete({ where: { id } });
            await (0, tags_1.deleteUnusedTags)(tx, tagsBefore);
        });
        await this.revalidate.notify('projects');
        await (0, upload_refs_1.releaseUploads)(this.prisma, before);
    }
    async findFiles(id) {
        const row = await this.prisma.project.findUnique({
            where: { id },
            select: {
                imageUrl: true,
                url: true,
                githubUrl: true,
                translations: { select: { descriptionMd: true, summary: true } },
            },
        });
        if (!row)
            return [];
        return (0, upload_refs_1.uploadIdsIn)([
            row.imageUrl,
            row.url,
            row.githubUrl,
            ...row.translations.flatMap((t) => [t.descriptionMd, t.summary]),
        ]);
    }
};
exports.ProjectsService = ProjectsService;
exports.ProjectsService = ProjectsService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        revalidate_service_1.RevalidateService])
], ProjectsService);
function scalars(dto) {
    return {
        slug: dto.slug,
        imageUrl: dto.imageUrl ?? null,
        url: dto.url ?? null,
        githubUrl: dto.githubUrl ?? null,
        categoryId: dto.categoryId ?? null,
        sortOrder: dto.sortOrder,
    };
}
function toPublic(p, locale, withDescription) {
    const t = (0, i18n_1.pickTranslation)(p.translations, locale);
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
            label: (0, i18n_1.pickTranslation)(p.category.translations, locale)?.label ?? p.category.slug,
        },
        tags: p.tags.map((tag) => ({ slug: tag.slug, name: tag.name })),
        publishedAt: p.publishedAt,
    };
}
//# sourceMappingURL=projects.service.js.map