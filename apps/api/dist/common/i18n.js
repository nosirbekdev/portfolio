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
exports.LangQuery = exports.LOCALES = exports.DEFAULT_LOCALE = void 0;
exports.pickTranslation = pickTranslation;
exports.slugify = slugify;
const swagger_1 = require("@nestjs/swagger");
const client_1 = require("@prisma/client");
const class_validator_1 = require("class-validator");
exports.DEFAULT_LOCALE = client_1.Locale.uz;
exports.LOCALES = [client_1.Locale.uz, client_1.Locale.ru, client_1.Locale.en];
class LangQuery {
    constructor() {
        this.lang = exports.DEFAULT_LOCALE;
    }
}
exports.LangQuery = LangQuery;
__decorate([
    (0, swagger_1.ApiPropertyOptional)({ enum: client_1.Locale, default: exports.DEFAULT_LOCALE }),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEnum)(client_1.Locale),
    __metadata("design:type", String)
], LangQuery.prototype, "lang", void 0);
function pickTranslation(translations, locale) {
    return (translations.find((t) => t.locale === locale) ??
        translations.find((t) => t.locale === exports.DEFAULT_LOCALE) ??
        translations[0]);
}
const CYRILLIC = {
    а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'zh', з: 'z', и: 'i', й: 'y',
    к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f',
    х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
    ў: 'o', қ: 'q', ғ: 'g', ҳ: 'h',
};
const SYMBOLS = { '+': 'plus', '#': 'sharp' };
function slugify(input) {
    return input
        .toLowerCase()
        .trim()
        .replace(/[\u0400-\u04ff]/g, (c) => CYRILLIC[c] ?? '-')
        .replace(/[+#]/g, (c) => `-${SYMBOLS[c]}-`)
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
}
//# sourceMappingURL=i18n.js.map