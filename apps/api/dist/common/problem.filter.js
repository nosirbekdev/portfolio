"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var ProblemFilter_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.ProblemFilter = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const CODE_BY_STATUS = {
    400: 'BAD_REQUEST',
    401: 'UNAUTHENTICATED',
    403: 'FORBIDDEN',
    404: 'NOT_FOUND',
    409: 'CONFLICT',
    413: 'PAYLOAD_TOO_LARGE',
    422: 'VALIDATION_FAILED',
    429: 'RATE_LIMITED',
};
const TITLE_BY_CODE = {
    VALIDATION_FAILED: 'Request validation failed',
    UNAUTHENTICATED: 'Authentication required',
    FORBIDDEN: 'Not allowed',
    NOT_FOUND: 'Not found',
    CONFLICT: 'Conflict',
    RATE_LIMITED: 'Too many requests',
    PAYLOAD_TOO_LARGE: 'Request body too large',
    BAD_REQUEST: 'Bad request',
    INTERNAL: 'Internal server error',
};
function isBodyParserError(err) {
    if (typeof err !== 'object' || err === null)
        return false;
    const { type, status } = err;
    return (typeof type === 'string' &&
        typeof status === 'number' &&
        status >= 400 &&
        status < 500);
}
let ProblemFilter = ProblemFilter_1 = class ProblemFilter {
    constructor() {
        this.logger = new common_1.Logger(ProblemFilter_1.name);
    }
    catch(exception, host) {
        const ctx = host.switchToHttp();
        const req = ctx.getRequest();
        const res = ctx.getResponse();
        const problem = this.toProblem(exception);
        if (problem.status >= 500) {
            this.logger.error({ err: exception, method: req.method, path: req.path }, 'Unhandled exception');
        }
        res.setHeader('Cache-Control', 'no-store');
        res.status(problem.status).json({
            status: problem.status,
            code: problem.code,
            title: TITLE_BY_CODE[problem.code],
            detail: problem.detail,
            errors: problem.errors,
            traceId: req.id,
        });
    }
    toProblem(exception) {
        if (exception instanceof common_1.HttpException) {
            const status = exception.getStatus();
            const body = exception.getResponse();
            const message = typeof body === 'object' ? body.message : body;
            const explicit = typeof body === 'object' ? body.code : undefined;
            if (Array.isArray(message)) {
                return { status, code: 'VALIDATION_FAILED', errors: message.map(String) };
            }
            return {
                status,
                code: explicit ?? CODE_BY_STATUS[status] ?? (status >= 500 ? 'INTERNAL' : 'BAD_REQUEST'),
                detail: status < 500 && typeof message === 'string' ? message : undefined,
            };
        }
        if (exception instanceof client_1.Prisma.PrismaClientKnownRequestError) {
            if (exception.code === 'P2002') {
                return { status: common_1.HttpStatus.CONFLICT, code: 'CONFLICT', detail: 'Value already in use' };
            }
            if (exception.code === 'P2025') {
                return { status: common_1.HttpStatus.NOT_FOUND, code: 'NOT_FOUND' };
            }
            if (exception.code === 'P2000') {
                this.logger.warn({ column: exception.meta?.column_name }, 'Value too long for column');
                return {
                    status: common_1.HttpStatus.UNPROCESSABLE_ENTITY,
                    code: 'VALIDATION_FAILED',
                    detail: 'Value too long',
                };
            }
            if (exception.code === 'P2003') {
                return {
                    status: common_1.HttpStatus.CONFLICT,
                    code: 'CONFLICT',
                    detail: 'Referenced record does not exist',
                };
            }
        }
        if (isBodyParserError(exception)) {
            if (exception.status === common_1.HttpStatus.PAYLOAD_TOO_LARGE) {
                return { status: common_1.HttpStatus.PAYLOAD_TOO_LARGE, code: 'PAYLOAD_TOO_LARGE' };
            }
            return { status: common_1.HttpStatus.BAD_REQUEST, code: 'BAD_REQUEST', detail: 'Malformed request body' };
        }
        return { status: common_1.HttpStatus.INTERNAL_SERVER_ERROR, code: 'INTERNAL' };
    }
};
exports.ProblemFilter = ProblemFilter;
exports.ProblemFilter = ProblemFilter = ProblemFilter_1 = __decorate([
    (0, common_1.Catch)()
], ProblemFilter);
//# sourceMappingURL=problem.filter.js.map