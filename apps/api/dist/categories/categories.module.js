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
exports.CategoriesModule = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const client_1 = require("@prisma/client");
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
const auth_decorators_1 = require("../auth/auth.decorators");
const cache_1 = require("../common/cache");
const i18n_1 = require("../common/i18n");
const revalidate_service_1 = require("../common/revalidate.service");
const validators_1 = require("../common/validators");
const prisma_service_1 = require("../prisma/prisma.service");
class CategoryTranslationDto {
}
__decorate([
    (0, swagger_1.ApiProperty)({ enum: client_1.Locale }),
    (0, class_validator_1.IsEnum)(client_1.Locale),
    __metadata("design:type", String)
], CategoryTranslationDto.prototype, "locale", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(80),
    __metadata("design:type", String)
], CategoryTranslationDto.prototype, "label", void 0);
class CategoryDto {
}
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'full-stack' }),
    (0, class_validator_1.Matches)(/^[a-z0-9]+(-[a-z0-9]+)*$/),
    (0, class_validator_1.MaxLength)(80),
    __metadata("design:type", String)
], CategoryDto.prototype, "slug", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(10_000),
    __metadata("design:type", Number)
], CategoryDto.prototype, "sortOrder", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: [CategoryTranslationDto] }),
    (0, class_validator_1.IsArray)(),
    (0, validators_1.IsTranslationSet)(),
    (0, class_validator_1.ValidateNested)({ each: true }),
    (0, class_transformer_1.Type)(() => CategoryTranslationDto),
    __metadata("design:type", Array)
], CategoryDto.prototype, "translations", void 0);
let CategoriesService = class CategoriesService {
    constructor(prisma, revalidate) {
        this.prisma = prisma;
        this.revalidate = revalidate;
    }
    async list(locale) {
        const rows = await this.prisma.category.findMany({
            orderBy: [{ sortOrder: 'asc' }, { slug: 'asc' }],
            include: { translations: true },
        });
        return rows.map((c) => ({
            slug: c.slug,
            label: (0, i18n_1.pickTranslation)(c.translations, locale)?.label ?? c.slug,
        }));
    }
    listForAdmin() {
        return this.prisma.category.findMany({
            orderBy: [{ sortOrder: 'asc' }, { slug: 'asc' }],
            include: { translations: true },
        });
    }
    async create(dto) {
        const row = await this.prisma.category.create({
            data: { slug: dto.slug, sortOrder: dto.sortOrder, translations: { create: dto.translations } },
            include: { translations: true },
        });
        await this.revalidate.notify('categories');
        return row;
    }
    async replace(id, dto) {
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
    async remove(id) {
        await this.prisma.category.delete({ where: { id } });
        await this.revalidate.notify('categories', 'projects');
    }
};
CategoriesService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        revalidate_service_1.RevalidateService])
], CategoriesService);
let CategoriesController = class CategoriesController {
    constructor(categories) {
        this.categories = categories;
    }
    list(query) {
        return this.categories.list(query.lang);
    }
    listForAdmin() {
        return this.categories.listForAdmin();
    }
    create(dto) {
        return this.categories.create(dto);
    }
    replace(id, dto) {
        return this.categories.replace(id, dto);
    }
    remove(id) {
        return this.categories.remove(id);
    }
};
__decorate([
    (0, auth_decorators_1.Public)(),
    (0, cache_1.PublicCache)(),
    (0, common_1.Get)('categories'),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [i18n_1.LangQuery]),
    __metadata("design:returntype", void 0)
], CategoriesController.prototype, "list", null);
__decorate([
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.Get)('admin/categories'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], CategoriesController.prototype, "listForAdmin", null);
__decorate([
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.Post)('admin/categories'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [CategoryDto]),
    __metadata("design:returntype", void 0)
], CategoriesController.prototype, "create", null);
__decorate([
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.Put)('admin/categories/:id'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, CategoryDto]),
    __metadata("design:returntype", void 0)
], CategoriesController.prototype, "replace", null);
__decorate([
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.Delete)('admin/categories/:id'),
    (0, common_1.HttpCode)(204),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], CategoriesController.prototype, "remove", null);
CategoriesController = __decorate([
    (0, swagger_1.ApiTags)('categories'),
    (0, common_1.Controller)(),
    __metadata("design:paramtypes", [CategoriesService])
], CategoriesController);
let CategoriesModule = class CategoriesModule {
};
exports.CategoriesModule = CategoriesModule;
exports.CategoriesModule = CategoriesModule = __decorate([
    (0, common_1.Module)({
        controllers: [CategoriesController],
        providers: [CategoriesService],
    })
], CategoriesModule);
//# sourceMappingURL=categories.module.js.map