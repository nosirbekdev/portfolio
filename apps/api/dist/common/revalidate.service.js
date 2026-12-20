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
var RevalidateService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.RevalidateService = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
let RevalidateService = RevalidateService_1 = class RevalidateService {
    constructor(config) {
        this.config = config;
        this.logger = new common_1.Logger(RevalidateService_1.name);
    }
    async notify(...tags) {
        const url = this.config.get('WEB_REVALIDATE_URL');
        const secret = this.config.get('WEB_REVALIDATE_SECRET');
        if (!url || !secret)
            return;
        try {
            const res = await fetch(url, {
                method: 'POST',
                headers: { 'content-type': 'application/json', 'x-revalidate-secret': secret },
                body: JSON.stringify({ tags }),
                signal: AbortSignal.timeout(3000),
            });
            if (!res.ok)
                this.logger.warn({ status: res.status, tags }, 'Web revalidation rejected');
        }
        catch (err) {
            this.logger.warn({ err, tags }, 'Web revalidation failed');
        }
    }
};
exports.RevalidateService = RevalidateService;
exports.RevalidateService = RevalidateService = RevalidateService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [config_1.ConfigService])
], RevalidateService);
//# sourceMappingURL=revalidate.service.js.map