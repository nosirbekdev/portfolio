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
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ExperiencesModule = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const client_1 = require("@prisma/client");
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
const auth_decorators_1 = require("../auth/auth.decorators");
const cache_1 = require("../common/cache");
const i18n_1 = require("../common/i18n");
const revalidate_service_1 = require("../common/revalidate.service");
const tags_1 = require("../common/tags");
const validators_1 = require("../common/validators");
const prisma_service_1 = require("../prisma/prisma.service");
const upload_refs_1 = require("../uploads/upload-refs");
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const PUBLIC_LIST_CAP = 100;
const ADMIN_LIST_CAP = 200;
const INCLUDE = { translations: true, tags: { orderBy: { name: 'asc' } } };
class ExperienceTranslationDto {
}
__decorate([
    (0, swagger_1.ApiProperty)({ enum: client_1.Locale }),
    (0, class_validator_1.IsEnum)(client_1.Locale),
    __metadata("design:type", String)
], ExperienceTranslationDto.prototype, "locale", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(160),
    __metadata("design:type", String)
], ExperienceTranslationDto.prototype, "title", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(1000),
    __metadata("design:type", String)
], ExperienceTranslationDto.prototype, "summary", void 0);
class ExperienceDto {
}
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, validators_1.IsLinkTarget)(),
    __metadata("design:type", String)
], ExperienceDto.prototype, "imageUrl", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, validators_1.IsLinkTarget)(),
    __metadata("design:type", String)
], ExperienceDto.prototype, "certificateUrl", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, validators_1.IsLinkTarget)(),
    __metadata("design:type", String)
], ExperienceDto.prototype, "url", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: '2023-02-01', description: 'Leave out for an undated entry' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.Matches)(DATE_PATTERN),
    __metadata("design:type", String)
], ExperienceDto.prototype, "startedAt", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: '2024-06-30' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.Matches)(DATE_PATTERN),
    __metadata("design:type", String)
], ExperienceDto.prototype, "endedAt", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'Finished, whether or not the end date is known' }),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], ExperienceDto.prototype, "isCompleted", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(10_000),
    __metadata("design:type", Number)
], ExperienceDto.prototype, "sortOrder", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: [String] }),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMaxSize)(20),
    (0, class_validator_1.IsString)({ each: true }),
    (0, class_validator_1.MaxLength)(60, { each: true }),
    __metadata("design:type", Array)
], ExperienceDto.prototype, "tags", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: [ExperienceTranslationDto] }),
    (0, class_validator_1.IsArray)(),
    (0, validators_1.IsTranslationSet)(),
    (0, class_validator_1.ValidateNested)({ each: true }),
    (0, class_transformer_1.Type)(() => ExperienceTranslationDto),
    __metadata("design:type", Array)
], ExperienceDto.prototype, "translations", void 0);
function invalid(message) {
    return new common_1.UnprocessableEntityException({ message: [message] });
}
function toDate(value, field) {
    const date = new Date(`${value}T00:00:00.000Z`);
    if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
        throw invalid(`${field} is not a real date`);
    }
    return date;
}
function scalars(dto) {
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
const day = (date) => date?.toISOString().slice(0, 10) ?? null;
let ExperiencesService = class ExperiencesService {
    constructor(prisma, revalidate) {
        this.prisma = prisma;
        this.revalidate = revalidate;
    }
    async list(locale) {
        const rows = await this.prisma.experience.findMany({
            where: { status: client_1.PublishStatus.PUBLISHED },
            orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
            take: PUBLIC_LIST_CAP,
            include: INCLUDE,
        });
        return rows.map((e) => {
            const t = (0, i18n_1.pickTranslation)(e.translations, locale);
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
    create(dto) {
        const data = scalars(dto);
        return (0, tags_1.withTagRetry)(() => this.prisma.experience.create({
            data: {
                ...data,
                tags: { connectOrCreate: (0, tags_1.connectTags)(dto.tags) },
                translations: { create: dto.translations },
            },
            include: INCLUDE,
        }));
    }
    async replace(id, dto) {
        const data = scalars(dto);
        const before = await this.findFiles(id);
        const row = await (0, tags_1.withTagRetry)(() => this.prisma.$transaction(async (tx) => {
            const tagsBefore = await (0, tags_1.tagIdsOf)(tx, { experienceId: id });
            const updated = await tx.experience.update({
                where: { id },
                data: {
                    ...data,
                    tags: { set: [], connectOrCreate: (0, tags_1.connectTags)(dto.tags) },
                    translations: { deleteMany: {}, create: dto.translations },
                },
                include: INCLUDE,
            });
            await (0, tags_1.deleteUnusedTags)(tx, tagsBefore);
            return updated;
        }));
        await this.revalidate.notify('experiences');
        await (0, upload_refs_1.releaseUploads)(this.prisma, before);
        return row;
    }
    async setStatus(id, status) {
        const found = await this.prisma.experience.updateMany({ where: { id }, data: { status } });
        if (found.count === 0)
            throw new common_1.NotFoundException();
        await this.revalidate.notify('experiences');
        return this.prisma.experience.findUnique({ where: { id }, include: INCLUDE });
    }
    async remove(id) {
        const before = await this.findFiles(id);
        await this.prisma.$transaction(async (tx) => {
            const tagsBefore = await (0, tags_1.tagIdsOf)(tx, { experienceId: id });
            await tx.experience.delete({ where: { id } });
            await (0, tags_1.deleteUnusedTags)(tx, tagsBefore);
        });
        await this.revalidate.notify('experiences');
        await (0, upload_refs_1.releaseUploads)(this.prisma, before);
    }
    async findFiles(id) {
        const row = await this.prisma.experience.findUnique({
            where: { id },
            select: {
                imageUrl: true,
                certificateUrl: true,
                url: true,
                translations: { select: { summary: true } },
            },
        });
        if (!row)
            return [];
        return (0, upload_refs_1.uploadIdsIn)([
            row.imageUrl,
            row.certificateUrl,
            row.url,
            ...row.translations.map((t) => t.summary),
        ]);
    }
};
ExperiencesService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        revalidate_service_1.RevalidateService])
], ExperiencesService);
let ExperiencesController = class ExperiencesController {
    constructor(experiences) {
        this.experiences = experiences;
    }
    list(query) {
        return this.experiences.list(query.lang);
    }
    listForAdmin() {
        return this.experiences.listForAdmin();
    }
    create(dto) {
        return this.experiences.create(dto);
    }
    replace(id, dto) {
        return this.experiences.replace(id, dto);
    }
    publish(id) {
        return this.experiences.setStatus(id, client_1.PublishStatus.PUBLISHED);
    }
    unpublish(id) {
        return this.experiences.setStatus(id, client_1.PublishStatus.DRAFT);
    }
    remove(id) {
        return this.experiences.remove(id);
    }
};
__decorate([
    (0, auth_decorators_1.Public)(),
    (0, cache_1.PublicCache)(),
    (0, common_1.Get)('experiences'),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [i18n_1.LangQuery]),
    __metadata("design:returntype", void 0)
], ExperiencesController.prototype, "list", null);
__decorate([
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.Get)('admin/experiences'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], ExperiencesController.prototype, "listForAdmin", null);
__decorate([
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.Post)('admin/experiences'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [ExperienceDto]),
    __metadata("design:returntype", void 0)
], ExperiencesController.prototype, "create", null);
__decorate([
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.Put)('admin/experiences/:id'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, ExperienceDto]),
    __metadata("design:returntype", void 0)
], ExperiencesController.prototype, "replace", null);
__decorate([
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.Post)('admin/experiences/:id/publish'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], ExperiencesController.prototype, "publish", null);
__decorate([
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.Post)('admin/experiences/:id/unpublish'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], ExperiencesController.prototype, "unpublish", null);
__decorate([
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.Delete)('admin/experiences/:id'),
    (0, common_1.HttpCode)(204),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], ExperiencesController.prototype, "remove", null);
ExperiencesController = __decorate([
    (0, swagger_1.ApiTags)('experiences'),
    (0, common_1.Controller)(),
    __metadata("design:paramtypes", [ExperiencesService])
], ExperiencesController);
let ExperiencesModule = class ExperiencesModule {
};
exports.ExperiencesModule = ExperiencesModule;
exports.ExperiencesModule = ExperiencesModule = __decorate([
    (0, common_1.Module)({
        controllers: [ExperiencesController],
        providers: [ExperiencesService],
    })
], ExperiencesModule);
//# sourceMappingURL=experiences.module.js.map