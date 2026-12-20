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
var ContactService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.ContactService = exports.MAX_ATTEMPTS = void 0;
exports.formatForTelegram = formatForTelegram;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const cursor_1 = require("../common/cursor");
const prisma_service_1 = require("../prisma/prisma.service");
const telegram_service_1 = require("./telegram.service");
exports.MAX_ATTEMPTS = 5;
const RETRY_EVERY_MS = 60 * 1000;
const FRESH_MS = 60 * 1000;
const BACKOFF_BASE_MS = 2 * 60 * 1000;
const TRUNCATED_NOTE = '\n\n… (xabar qisqartirildi, toʻliq matn admin panelda)';
let ContactService = ContactService_1 = class ContactService {
    constructor(prisma, telegram) {
        this.prisma = prisma;
        this.telegram = telegram;
        this.logger = new common_1.Logger(ContactService_1.name);
        this.pausedUntil = 0;
        this.sentUnsaved = new Set();
    }
    onModuleInit() {
        if (!this.telegram.isConfigured)
            return;
        this.timer = setInterval(() => void this.retryUndelivered(), RETRY_EVERY_MS);
        this.timer.unref();
    }
    onModuleDestroy() {
        clearInterval(this.timer);
    }
    async submit(dto) {
        if (dto.website) {
            this.logger.log('Contact submission dropped by honeypot');
            return { id: dto.id };
        }
        try {
            await this.prisma.contactMessage.create({
                data: {
                    id: dto.id,
                    name: dto.name,
                    email: dto.email,
                    message: dto.message,
                    phone: dto.phone,
                    telegramUser: dto.telegramUser,
                    telegramStatus: this.telegram.isConfigured
                        ? client_1.DeliveryStatus.PENDING
                        : client_1.DeliveryStatus.SKIPPED,
                },
            });
        }
        catch (err) {
            if (err instanceof client_1.Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
                return { id: dto.id };
            }
            throw err;
        }
        if (this.telegram.isConfigured)
            void this.deliver(dto.id);
        return { id: dto.id };
    }
    async list(query) {
        const after = query.cursor && (0, cursor_1.decodeCursor)(query.cursor, { c: 'date', i: 'uuid' });
        const rows = await this.prisma.contactMessage.findMany({
            where: after
                ? { OR: [{ createdAt: { lt: after.c } }, { createdAt: after.c, id: { gt: after.i } }] }
                : undefined,
            orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
            take: query.limit + 1,
        });
        const page = rows.slice(0, query.limit);
        const last = page[page.length - 1];
        return {
            items: page,
            nextCursor: rows.length > query.limit
                ? (0, cursor_1.encodeCursor)({ c: last.createdAt.toISOString(), i: last.id })
                : null,
        };
    }
    async unreadCount() {
        return { count: await this.prisma.contactMessage.count({ where: { readAt: null } }) };
    }
    async markRead(id) {
        return this.prisma.contactMessage.update({ where: { id }, data: { readAt: new Date() } });
    }
    async remove(id) {
        await this.prisma.contactMessage.delete({ where: { id } });
    }
    async retryUndelivered() {
        try {
            for (const id of [...this.sentUnsaved])
                await this.saveSent(id);
            if (Date.now() < this.pausedUntil)
                return;
            const now = Date.now();
            const pending = await this.prisma.contactMessage.findMany({
                where: {
                    telegramStatus: { in: [client_1.DeliveryStatus.PENDING, client_1.DeliveryStatus.FAILED] },
                    OR: Array.from({ length: exports.MAX_ATTEMPTS }, (_, attempts) => ({
                        telegramAttempts: attempts,
                        createdAt: { lt: new Date(now - backoffMs(attempts)) },
                    })),
                },
                orderBy: { createdAt: 'asc' },
                take: 20,
                select: { id: true },
            });
            for (const { id } of pending)
                await this.deliver(id);
        }
        catch (err) {
            this.logger.error({ err }, 'Retry of undelivered contact messages failed');
        }
    }
    async deliver(id) {
        try {
            if (this.sentUnsaved.has(id) || Date.now() < this.pausedUntil)
                return;
            const message = await this.prisma.contactMessage.findUnique({ where: { id } });
            if (!message || message.telegramStatus === client_1.DeliveryStatus.SENT)
                return;
            if (message.telegramStatus === client_1.DeliveryStatus.SKIPPED)
                return;
            if (!this.telegram.isConfigured)
                return;
            const claimed = await this.prisma.contactMessage.updateMany({
                where: { id, telegramAttempts: message.telegramAttempts, telegramStatus: message.telegramStatus },
                data: { telegramAttempts: { increment: 1 } },
            });
            if (claimed.count !== 1)
                return;
            const result = await this.telegram.send(formatForTelegram(message));
            if (result.ok) {
                await this.saveSent(id);
                return;
            }
            if (result.retryAfterMs)
                this.pausedUntil = Date.now() + result.retryAfterMs;
            await this.prisma.contactMessage.update({
                where: { id },
                data: {
                    telegramStatus: client_1.DeliveryStatus.FAILED,
                    telegramAttempts: result.permanent ? exports.MAX_ATTEMPTS : undefined,
                },
            });
            this.logger.warn({ messageId: id, permanent: result.permanent }, 'Contact message not delivered to Telegram');
        }
        catch (err) {
            this.logger.error({ err, messageId: id }, 'Contact delivery crashed');
        }
    }
    async saveSent(id) {
        try {
            await this.prisma.contactMessage.updateMany({
                where: { id },
                data: { telegramStatus: client_1.DeliveryStatus.SENT },
            });
            this.sentUnsaved.delete(id);
        }
        catch (err) {
            this.sentUnsaved.add(id);
            this.logger.error({ err, messageId: id }, 'Delivered contact message could not be marked sent');
        }
    }
};
exports.ContactService = ContactService;
exports.ContactService = ContactService = ContactService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        telegram_service_1.TelegramService])
], ContactService);
function backoffMs(attempts) {
    return attempts === 0 ? FRESH_MS : BACKOFF_BASE_MS * (2 ** attempts - 1);
}
function formatForTelegram(m) {
    const head = [
        'Portfolio: yangi xabar',
        `Ism: ${oneLine(m.name)}`,
        `Email: ${oneLine(m.email)}`,
        m.phone ? `Telefon: ${oneLine(m.phone)}` : null,
        m.telegramUser ? `Telegram: ${oneLine(m.telegramUser)}` : null,
    ]
        .filter((line) => line !== null)
        .join('\n');
    return `${head}\n\n${fit(m.message, telegram_service_1.TELEGRAM_TEXT_LIMIT - head.length - 2)}`;
}
function oneLine(value) {
    return value.replace(/[\p{Cc}\u2028\u2029]+/gu, ' ');
}
function fit(text, room) {
    if (text.length <= room)
        return text;
    let cut = Math.max(room - TRUNCATED_NOTE.length, 0);
    const last = text.charCodeAt(cut - 1);
    if (last >= 0xd800 && last <= 0xdbff)
        cut -= 1;
    return `${text.slice(0, cut).trimEnd()}${TRUNCATED_NOTE}`;
}
//# sourceMappingURL=contact.service.js.map