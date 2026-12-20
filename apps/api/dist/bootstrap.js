"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.configureApp = configureApp;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const cookie_parser_1 = __importDefault(require("cookie-parser"));
const helmet_1 = __importDefault(require("helmet"));
const validation = {
    whitelist: true,
    transform: true,
    errorHttpStatusCode: common_1.HttpStatus.UNPROCESSABLE_ENTITY,
};
class RequestValidationPipe {
    constructor() {
        this.strict = new common_1.ValidationPipe({ ...validation, forbidNonWhitelisted: true });
        this.lenient = new common_1.ValidationPipe({ ...validation, forbidNonWhitelisted: false });
    }
    transform(value, metadata) {
        return (metadata.type === 'query' ? this.lenient : this.strict).transform(value, metadata);
    }
}
function configureApp(app) {
    const config = app.get(config_1.ConfigService);
    const express = app;
    if (config.get('TRUST_PROXY')) {
        express.set('trust proxy', 1);
    }
    app.setGlobalPrefix('api/v1');
    app.use((0, helmet_1.default)());
    app.use((0, cookie_parser_1.default)());
    app.enableCors({
        origin: config
            .getOrThrow('CORS_ORIGIN')
            .split(',')
            .map((origin) => origin.trim()),
        credentials: true,
    });
    express.useBodyParser('json', { limit: '1mb' });
    express.useBodyParser('urlencoded', { limit: '100kb', extended: false });
    app.useGlobalPipes(new RequestValidationPipe());
    app.enableShutdownHooks();
}
//# sourceMappingURL=bootstrap.js.map