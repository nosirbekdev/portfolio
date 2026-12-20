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
var TelegramService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.TelegramService = exports.TELEGRAM_TEXT_LIMIT = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
exports.TELEGRAM_TEXT_LIMIT = 4096;
let TelegramService = TelegramService_1 = class TelegramService {
    constructor(config) {
        this.logger = new common_1.Logger(TelegramService_1.name);
        this.token = config.get('TG_BOT_API');
        this.chatId = config.get('TG_CHAT_ID');
        if (!this.isConfigured) {
            this.logger.warn('Telegram is not configured, contact messages are stored only');
        }
    }
    get isConfigured() {
        return Boolean(this.token && this.chatId);
    }
    async send(text) {
        if (!this.isConfigured)
            return { ok: false, permanent: false };
        try {
            const res = await fetch(`https://api.telegram.org/bot${this.token}/sendMessage`, {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ chat_id: this.chatId, text, disable_web_page_preview: true }),
                signal: AbortSignal.timeout(5000),
            });
            if (res.ok)
                return { ok: true };
            this.logger.warn({ status: res.status }, 'Telegram rejected the message');
            if (res.status === 400)
                return { ok: false, permanent: true };
            if (res.status === 429) {
                return { ok: false, permanent: false, retryAfterMs: await retryAfterMs(res) };
            }
            return { ok: false, permanent: false };
        }
        catch (err) {
            this.logger.warn({ reason: err.name }, 'Telegram request failed');
            return { ok: false, permanent: false };
        }
    }
};
exports.TelegramService = TelegramService;
exports.TelegramService = TelegramService = TelegramService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [config_1.ConfigService])
], TelegramService);
async function retryAfterMs(res) {
    let seconds = Number(res.headers.get('retry-after'));
    try {
        const body = (await res.json());
        const fromBody = Number(body?.parameters?.retry_after);
        if (Number.isFinite(fromBody) && fromBody > 0)
            seconds = fromBody;
    }
    catch {
    }
    if (!Number.isFinite(seconds) || seconds <= 0)
        seconds = 30;
    return Math.min(seconds, 60 * 60) * 1000;
}
//# sourceMappingURL=telegram.service.js.map