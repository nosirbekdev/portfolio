"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AppModule = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const core_1 = require("@nestjs/core");
const throttler_1 = require("@nestjs/throttler");
const crypto_1 = require("crypto");
const nestjs_pino_1 = require("nestjs-pino");
const auth_module_1 = require("./auth/auth.module");
const client_throttler_guard_1 = require("./auth/client-throttler.guard");
const categories_module_1 = require("./categories/categories.module");
const common_module_1 = require("./common/common.module");
const problem_filter_1 = require("./common/problem.filter");
const env_validation_1 = require("./config/env.validation");
const contact_module_1 = require("./contact/contact.module");
const experiences_module_1 = require("./experiences/experiences.module");
const health_controller_1 = require("./health/health.controller");
const prisma_module_1 = require("./prisma/prisma.module");
const profile_module_1 = require("./profile/profile.module");
const projects_module_1 = require("./projects/projects.module");
const uploads_module_1 = require("./uploads/uploads.module");
const REQUEST_ID = /^[A-Za-z0-9-]{8,64}$/;
let AppModule = class AppModule {
};
exports.AppModule = AppModule;
exports.AppModule = AppModule = __decorate([
    (0, common_1.Module)({
        imports: [
            config_1.ConfigModule.forRoot({ isGlobal: true, validate: env_validation_1.validateEnv }),
            nestjs_pino_1.LoggerModule.forRootAsync({
                inject: [config_1.ConfigService],
                useFactory: (config) => {
                    const nodeEnv = config.get('NODE_ENV', { infer: true });
                    return {
                        pinoHttp: {
                            level: nodeEnv === 'test' ? 'silent' : 'info',
                            genReqId: (req) => {
                                const given = req.headers['x-request-id'];
                                return typeof given === 'string' && REQUEST_ID.test(given) ? given : (0, crypto_1.randomUUID)();
                            },
                            redact: [
                                'req.headers.authorization',
                                'req.headers.cookie',
                                'req.headers["x-proxy-secret"]',
                                'res.headers["set-cookie"]',
                            ],
                            autoLogging: { ignore: (req) => req.url?.startsWith('/api/v1/health') ?? false },
                            transport: nodeEnv === 'development'
                                ? { target: 'pino-pretty', options: { singleLine: true } }
                                : undefined,
                        },
                    };
                },
            }),
            throttler_1.ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }, client_throttler_guard_1.loginIpThrottler]),
            prisma_module_1.PrismaModule,
            common_module_1.CommonModule,
            auth_module_1.AuthModule,
            profile_module_1.ProfileModule,
            categories_module_1.CategoriesModule,
            projects_module_1.ProjectsModule,
            experiences_module_1.ExperiencesModule,
            contact_module_1.ContactModule,
            uploads_module_1.UploadsModule,
        ],
        controllers: [health_controller_1.HealthController],
        providers: [
            { provide: core_1.APP_GUARD, useClass: client_throttler_guard_1.ClientThrottlerGuard },
            { provide: core_1.APP_FILTER, useClass: problem_filter_1.ProblemFilter },
        ],
    })
], AppModule);
//# sourceMappingURL=app.module.js.map