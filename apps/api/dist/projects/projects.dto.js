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
exports.ProjectDto = exports.ProjectTranslationDto = exports.ListProjectsQuery = exports.SLUG_PATTERN = void 0;
const swagger_1 = require("@nestjs/swagger");
const client_1 = require("@prisma/client");
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
const i18n_1 = require("../common/i18n");
const validators_1 = require("../common/validators");
exports.SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
class ListProjectsQuery extends i18n_1.LangQuery {
    constructor() {
        super(...arguments);
        this.limit = 12;
    }
}
exports.ListProjectsQuery = ListProjectsQuery;
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'Category slug' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.Matches)(exports.SLUG_PATTERN),
    __metadata("design:type", String)
], ListProjectsQuery.prototype, "category", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'Tag slug' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.Matches)(exports.SLUG_PATTERN),
    __metadata("design:type", String)
], ListProjectsQuery.prototype, "tag", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'nextCursor from the previous page, passed back unchanged' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(200),
    __metadata("design:type", String)
], ListProjectsQuery.prototype, "cursor", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ default: 12, maximum: 50 }),
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    (0, class_validator_1.Max)(50),
    __metadata("design:type", Object)
], ListProjectsQuery.prototype, "limit", void 0);
class ProjectTranslationDto {
}
exports.ProjectTranslationDto = ProjectTranslationDto;
__decorate([
    (0, swagger_1.ApiProperty)({ enum: client_1.Locale }),
    (0, class_validator_1.IsEnum)(client_1.Locale),
    __metadata("design:type", String)
], ProjectTranslationDto.prototype, "locale", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(160),
    __metadata("design:type", String)
], ProjectTranslationDto.prototype, "title", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(1000),
    __metadata("design:type", String)
], ProjectTranslationDto.prototype, "summary", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ description: 'Markdown. Render it without raw HTML.' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(20_000),
    __metadata("design:type", String)
], ProjectTranslationDto.prototype, "descriptionMd", void 0);
class ProjectDto {
}
exports.ProjectDto = ProjectDto;
__decorate([
    (0, swagger_1.ApiProperty)({ example: 'toza-platform' }),
    (0, class_validator_1.Matches)(exports.SLUG_PATTERN),
    (0, class_validator_1.MaxLength)(120),
    __metadata("design:type", String)
], ProjectDto.prototype, "slug", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, validators_1.IsLinkTarget)(),
    __metadata("design:type", String)
], ProjectDto.prototype, "imageUrl", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, validators_1.IsLinkTarget)(),
    __metadata("design:type", String)
], ProjectDto.prototype, "url", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, validators_1.IsLinkTarget)(),
    __metadata("design:type", String)
], ProjectDto.prototype, "githubUrl", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(40),
    __metadata("design:type", String)
], ProjectDto.prototype, "categoryId", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(10_000),
    __metadata("design:type", Number)
], ProjectDto.prototype, "sortOrder", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: [String], example: ['Next.js', 'NestJS'] }),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMaxSize)(20),
    (0, class_validator_1.IsString)({ each: true }),
    (0, class_validator_1.MaxLength)(60, { each: true }),
    __metadata("design:type", Array)
], ProjectDto.prototype, "tags", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: [ProjectTranslationDto] }),
    (0, class_validator_1.IsArray)(),
    (0, validators_1.IsTranslationSet)(),
    (0, class_validator_1.ValidateNested)({ each: true }),
    (0, class_transformer_1.Type)(() => ProjectTranslationDto),
    __metadata("design:type", Array)
], ProjectDto.prototype, "translations", void 0);
//# sourceMappingURL=projects.dto.js.map