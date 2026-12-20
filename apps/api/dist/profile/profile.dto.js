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
exports.UpsertProfileDto = exports.ProfileLinkDto = exports.ProfileTranslationDto = void 0;
const swagger_1 = require("@nestjs/swagger");
const client_1 = require("@prisma/client");
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
const validators_1 = require("../common/validators");
class ProfileTranslationDto {
}
exports.ProfileTranslationDto = ProfileTranslationDto;
__decorate([
    (0, swagger_1.ApiProperty)({ enum: client_1.Locale }),
    (0, class_validator_1.IsEnum)(client_1.Locale),
    __metadata("design:type", String)
], ProfileTranslationDto.prototype, "locale", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(120),
    __metadata("design:type", String)
], ProfileTranslationDto.prototype, "fullName", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(160),
    __metadata("design:type", String)
], ProfileTranslationDto.prototype, "headline", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(600),
    __metadata("design:type", String)
], ProfileTranslationDto.prototype, "bio", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(120),
    __metadata("design:type", String)
], ProfileTranslationDto.prototype, "location", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, validators_1.IsLinkTarget)(),
    __metadata("design:type", String)
], ProfileTranslationDto.prototype, "resumeUrl", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ type: [String], example: ['Oʻzbek (ona tili)', 'Ingliz (A2)'] }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMaxSize)(8),
    (0, class_validator_1.IsString)({ each: true }),
    (0, class_validator_1.MaxLength)(60, { each: true }),
    __metadata("design:type", Array)
], ProfileTranslationDto.prototype, "languages", void 0);
class ProfileLinkDto {
}
exports.ProfileLinkDto = ProfileLinkDto;
__decorate([
    (0, swagger_1.ApiProperty)({ enum: client_1.LinkKind }),
    (0, class_validator_1.IsEnum)(client_1.LinkKind),
    __metadata("design:type", String)
], ProfileLinkDto.prototype, "kind", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ description: 'http(s) URL, or mailto: for EMAIL links' }),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(2048),
    __metadata("design:type", String)
], ProfileLinkDto.prototype, "url", void 0);
class UpsertProfileDto {
}
exports.UpsertProfileDto = UpsertProfileDto;
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, validators_1.IsLinkTarget)(),
    __metadata("design:type", String)
], UpsertProfileDto.prototype, "avatarUrl", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)(),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEmail)(),
    (0, class_validator_1.MaxLength)(254),
    __metadata("design:type", String)
], UpsertProfileDto.prototype, "email", void 0);
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ example: '+998 90 123 45 67' }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.Matches)(/^(?=.{7,32}$)\+?[0-9 ()-]+$/),
    __metadata("design:type", String)
], UpsertProfileDto.prototype, "phone", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1990),
    (0, class_validator_1.Max)(2100),
    __metadata("design:type", Number)
], UpsertProfileDto.prototype, "careerStartYear", void 0);
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], UpsertProfileDto.prototype, "openToWork", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: [String] }),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMaxSize)(24),
    (0, class_validator_1.IsString)({ each: true }),
    (0, class_validator_1.MaxLength)(40, { each: true }),
    __metadata("design:type", Array)
], UpsertProfileDto.prototype, "skills", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: [ProfileTranslationDto] }),
    (0, class_validator_1.IsArray)(),
    (0, validators_1.IsTranslationSet)(),
    (0, class_validator_1.ValidateNested)({ each: true }),
    (0, class_transformer_1.Type)(() => ProfileTranslationDto),
    __metadata("design:type", Array)
], UpsertProfileDto.prototype, "translations", void 0);
__decorate([
    (0, swagger_1.ApiProperty)({ type: [ProfileLinkDto] }),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMaxSize)(10),
    (0, class_validator_1.ValidateNested)({ each: true }),
    (0, class_transformer_1.Type)(() => ProfileLinkDto),
    __metadata("design:type", Array)
], UpsertProfileDto.prototype, "links", void 0);
//# sourceMappingURL=profile.dto.js.map