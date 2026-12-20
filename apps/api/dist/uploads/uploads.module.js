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
var UploadsService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.UploadsModule = exports.UploadsService = exports.MAX_UPLOAD_BYTES = void 0;
const common_1 = require("@nestjs/common");
const platform_express_1 = require("@nestjs/platform-express");
const swagger_1 = require("@nestjs/swagger");
const throttler_1 = require("@nestjs/throttler");
const auth_decorators_1 = require("../auth/auth.decorators");
const prisma_service_1 = require("../prisma/prisma.service");
const upload_refs_1 = require("./upload-refs");
exports.MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
const SWEEP_EVERY_MS = 6 * 60 * 60 * 1000;
const ORPHAN_AFTER_MS = 24 * 60 * 60 * 1000;
function sniffFile(bytes) {
    if (bytes.length < 12)
        return null;
    if (bytes.subarray(0, 5).toString('latin1') === '%PDF-')
        return 'application/pdf';
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)
        return 'image/jpeg';
    if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
        return 'image/png';
    }
    if (bytes.subarray(0, 4).toString('latin1') === 'GIF8')
        return 'image/gif';
    if (bytes.subarray(0, 4).toString('latin1') === 'RIFF' &&
        bytes.subarray(8, 12).toString('latin1') === 'WEBP') {
        return 'image/webp';
    }
    return null;
}
let UploadsService = UploadsService_1 = class UploadsService {
    constructor(prisma) {
        this.prisma = prisma;
        this.logger = new common_1.Logger(UploadsService_1.name);
    }
    onModuleInit() {
        this.timer = setInterval(() => void this.sweep(), SWEEP_EVERY_MS);
        this.timer.unref();
    }
    onModuleDestroy() {
        clearInterval(this.timer);
    }
    async sweep() {
        try {
            const removed = await (0, upload_refs_1.sweepUnreferencedUploads)(this.prisma, new Date(Date.now() - ORPHAN_AFTER_MS));
            if (removed > 0)
                this.logger.log({ removed }, 'Unreferenced uploads removed');
            return removed;
        }
        catch (err) {
            this.logger.error({ err }, 'Upload sweep failed');
            return 0;
        }
    }
    async store(file) {
        if (!file)
            throw new common_1.UnprocessableEntityException('file is required');
        if (file.size > exports.MAX_UPLOAD_BYTES)
            throw new common_1.PayloadTooLargeException();
        const mime = sniffFile(file.buffer);
        if (!mime) {
            throw new common_1.UnprocessableEntityException('file must be a JPEG, PNG, WebP or GIF image, or a PDF');
        }
        const saved = await this.prisma.upload.create({
            data: { mime, size: file.size, data: file.buffer },
            select: { id: true, mime: true, size: true },
        });
        return saved;
    }
    async read(id) {
        const upload = await this.prisma.upload.findUnique({ where: { id } });
        if (!upload)
            throw new common_1.NotFoundException();
        return upload;
    }
};
exports.UploadsService = UploadsService;
exports.UploadsService = UploadsService = UploadsService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], UploadsService);
let UploadsController = class UploadsController {
    constructor(uploads) {
        this.uploads = uploads;
    }
    upload(file) {
        return this.uploads.store(file);
    }
    async read(id, res) {
        const upload = await this.uploads.read(id);
        res
            .status(200)
            .set({
            'Content-Type': upload.mime,
            'Content-Length': String(upload.size),
            'Cache-Control': upload.mime === 'application/pdf'
                ? 'public, max-age=3600'
                : 'public, max-age=31536000, immutable',
            'Content-Disposition': 'inline',
            'Content-Security-Policy': 'sandbox',
            'Cross-Origin-Resource-Policy': 'cross-origin',
        })
            .end(upload.data);
    }
};
__decorate([
    (0, swagger_1.ApiBearerAuth)(),
    (0, throttler_1.Throttle)({ default: { ttl: 60_000, limit: 20 } }),
    (0, common_1.Post)('admin/uploads'),
    (0, swagger_1.ApiConsumes)('multipart/form-data'),
    (0, swagger_1.ApiBody)({ schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' } } } }),
    (0, common_1.UseInterceptors)((0, platform_express_1.FileInterceptor)('file', { limits: { fileSize: exports.MAX_UPLOAD_BYTES, files: 1 } })),
    __param(0, (0, common_1.UploadedFile)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], UploadsController.prototype, "upload", null);
__decorate([
    (0, auth_decorators_1.Public)(),
    (0, throttler_1.SkipThrottle)(),
    (0, common_1.Get)('uploads/:id'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], UploadsController.prototype, "read", null);
UploadsController = __decorate([
    (0, swagger_1.ApiTags)('uploads'),
    (0, common_1.Controller)(),
    __metadata("design:paramtypes", [UploadsService])
], UploadsController);
let UploadsModule = class UploadsModule {
};
exports.UploadsModule = UploadsModule;
exports.UploadsModule = UploadsModule = __decorate([
    (0, common_1.Module)({
        controllers: [UploadsController],
        providers: [UploadsService],
        exports: [UploadsService],
    })
], UploadsModule);
//# sourceMappingURL=uploads.module.js.map