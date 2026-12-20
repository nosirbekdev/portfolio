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
exports.Env = void 0;
exports.validateEnv = validateEnv;
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
const admin_password_1 = require("../auth/admin-password");
const BooleanFlag = () => (0, class_transformer_1.Transform)(({ obj, key }) => {
    const raw = obj[key];
    if (typeof raw === 'boolean')
        return raw;
    return typeof raw === 'string' && raw.trim().toLowerCase() === 'true';
});
class Env {
    constructor() {
        this.NODE_ENV = 'production';
        this.PORT = 4000;
        this.ACCESS_TOKEN_TTL_SECONDS = 900;
        this.REFRESH_TOKEN_TTL_DAYS = 30;
        this.TRUST_PROXY = false;
    }
}
exports.Env = Env;
__decorate([
    (0, class_validator_1.IsIn)(['development', 'test', 'production']),
    __metadata("design:type", String)
], Env.prototype, "NODE_ENV", void 0);
__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    (0, class_validator_1.Max)(65535),
    __metadata("design:type", Number)
], Env.prototype, "PORT", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.IsNotEmpty)(),
    __metadata("design:type", String)
], Env.prototype, "DATABASE_URL", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.IsNotEmpty)(),
    (0, class_validator_1.NotContains)('*'),
    __metadata("design:type", String)
], Env.prototype, "CORS_ORIGIN", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(32),
    (0, class_validator_1.NotContains)('change-me'),
    __metadata("design:type", String)
], Env.prototype, "JWT_SECRET", void 0);
__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(60),
    (0, class_validator_1.Max)(3600),
    __metadata("design:type", Number)
], Env.prototype, "ACCESS_TOKEN_TTL_SECONDS", void 0);
__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    (0, class_validator_1.Max)(90),
    __metadata("design:type", Number)
], Env.prototype, "REFRESH_TOKEN_TTL_DAYS", void 0);
__decorate([
    BooleanFlag(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], Env.prototype, "TRUST_PROXY", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(32),
    __metadata("design:type", String)
], Env.prototype, "PROXY_SECRET", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEmail)(),
    (0, class_validator_1.MaxLength)(254),
    __metadata("design:type", String)
], Env.prototype, "ADMIN_EMAIL", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], Env.prototype, "ADMIN_PASSWORD", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], Env.prototype, "TG_BOT_API", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], Env.prototype, "TG_CHAT_ID", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.IsUrl)({ require_tld: false, require_protocol: true, protocols: ['http', 'https'] }),
    __metadata("design:type", String)
], Env.prototype, "WEB_REVALIDATE_URL", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(32),
    __metadata("design:type", String)
], Env.prototype, "WEB_REVALIDATE_SECRET", void 0);
function validateEnv(raw) {
    const cleaned = Object.fromEntries(Object.entries(raw).filter(([, v]) => v !== ''));
    const env = (0, class_transformer_1.plainToInstance)(Env, cleaned, { enableImplicitConversion: true });
    const errors = (0, class_validator_1.validateSync)(env, { skipMissingProperties: false });
    const lines = errors.map((e) => `  ${e.property}: ${Object.values(e.constraints ?? {}).join(', ')}`);
    if (env.NODE_ENV === 'production' &&
        typeof env.WEB_REVALIDATE_URL === 'string' &&
        !env.WEB_REVALIDATE_URL.startsWith('https://')) {
        lines.push('  WEB_REVALIDATE_URL: must be an https URL in production');
    }
    if (typeof env.ADMIN_PASSWORD === 'string') {
        const problem = (0, admin_password_1.adminPasswordProblem)(env.ADMIN_PASSWORD);
        if (problem)
            lines.push(`  ADMIN_PASSWORD: ${problem}`);
    }
    const pairs = [
        ['WEB_REVALIDATE_URL', 'WEB_REVALIDATE_SECRET'],
        ['TG_BOT_API', 'TG_CHAT_ID'],
    ];
    for (const [a, b] of pairs) {
        if ((env[a] === undefined) !== (env[b] === undefined)) {
            lines.push(`  ${a} / ${b}: set both or neither`);
        }
    }
    if (lines.length > 0) {
        throw new Error(`Invalid environment:\n${lines.join('\n')}`);
    }
    return env;
}
//# sourceMappingURL=env.validation.js.map