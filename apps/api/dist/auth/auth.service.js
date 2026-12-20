"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var AuthService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuthService = exports.hashToken = exports.SupersededRefreshToken = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const jwt_1 = require("@nestjs/jwt");
const client_1 = require("@prisma/client");
const bcrypt = __importStar(require("bcryptjs"));
const crypto_1 = require("crypto");
const prisma_service_1 = require("../prisma/prisma.service");
const client_throttler_guard_1 = require("./client-throttler.guard");
const FAILED_LOGIN_WARN_EVERY = 5;
const REVOKED_RETENTION_DAYS = 7;
const PRUNE_BATCH = 500;
const REFRESH_PRUNE_INTERVAL_MS = 10 * 60_000;
const REPLAY_GRACE_MS = 20_000;
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 12);
class SupersededRefreshToken extends common_1.UnauthorizedException {
}
exports.SupersededRefreshToken = SupersededRefreshToken;
const hashToken = (token) => (0, crypto_1.createHash)('sha256').update(token).digest('hex');
exports.hashToken = hashToken;
let AuthService = AuthService_1 = class AuthService {
    constructor(prisma, jwt, config) {
        this.prisma = prisma;
        this.jwt = jwt;
        this.config = config;
        this.logger = new common_1.Logger(AuthService_1.name);
        this.lastRefreshPruneAt = 0;
    }
    async login(email, password, userAgent) {
        const user = await this.prisma.user.findUnique({ where: { email: email.toLowerCase() } });
        const ok = await bcrypt.compare(password, user ? user.passwordHash : DUMMY_HASH);
        if (!user || !ok) {
            if (user)
                await this.recordFailure(user.id);
            throw (0, client_throttler_guard_1.invalidCredentials)();
        }
        if (user.failedLoginCount > 0) {
            await this.prisma.user.updateMany({
                where: { id: user.id },
                data: { failedLoginCount: 0 },
            });
        }
        this.logger.log({ userId: user.id }, 'Login succeeded');
        await this.pruneSessions();
        return this.issue(user.id, userAgent);
    }
    async refresh(refreshToken, userAgent) {
        const session = await this.prisma.refreshSession.findUnique({
            where: { tokenHash: (0, exports.hashToken)(refreshToken) },
        });
        if (!session)
            throw new common_1.UnauthorizedException();
        if (session.revokedAt) {
            if (Date.now() - session.revokedAt.getTime() < REPLAY_GRACE_MS) {
                throw new SupersededRefreshToken();
            }
            await this.prisma.refreshSession.updateMany({
                where: { userId: session.userId, revokedAt: null },
                data: { revokedAt: new Date() },
            });
            this.logger.warn({ userId: session.userId }, 'Refresh token replay, all sessions revoked');
            throw new common_1.UnauthorizedException();
        }
        if (session.expiresAt <= new Date())
            throw new common_1.UnauthorizedException();
        const claimed = await this.prisma.refreshSession.updateMany({
            where: { id: session.id, revokedAt: null },
            data: { revokedAt: new Date() },
        });
        if (claimed.count !== 1)
            throw new common_1.UnauthorizedException();
        if (Date.now() - this.lastRefreshPruneAt >= REFRESH_PRUNE_INTERVAL_MS) {
            this.lastRefreshPruneAt = Date.now();
            await this.pruneSessions();
        }
        return this.issue(session.userId, userAgent);
    }
    async logout(refreshToken) {
        if (!refreshToken)
            return;
        await this.prisma.refreshSession.updateMany({
            where: { tokenHash: (0, exports.hashToken)(refreshToken), revokedAt: null },
            data: { revokedAt: new Date() },
        });
    }
    async issue(userId, userAgent) {
        const expiresIn = this.config.getOrThrow('ACCESS_TOKEN_TTL_SECONDS');
        const refreshDays = this.config.getOrThrow('REFRESH_TOKEN_TTL_DAYS');
        const refreshToken = (0, crypto_1.randomBytes)(32).toString('base64url');
        const refreshExpiresAt = new Date(Date.now() + refreshDays * 24 * 60 * 60 * 1000);
        await this.prisma.refreshSession.create({
            data: {
                userId,
                tokenHash: (0, exports.hashToken)(refreshToken),
                expiresAt: refreshExpiresAt,
                userAgent: userAgent?.slice(0, 255),
            },
        });
        const accessToken = await this.jwt.signAsync({ sub: userId }, { expiresIn });
        return { accessToken, expiresIn, refreshToken, refreshExpiresAt };
    }
    async recordFailure(userId) {
        let failedLoginCount;
        try {
            ({ failedLoginCount } = await this.prisma.user.update({
                where: { id: userId },
                data: { failedLoginCount: { increment: 1 } },
                select: { failedLoginCount: true },
            }));
        }
        catch (err) {
            if (err instanceof client_1.Prisma.PrismaClientKnownRequestError && err.code === 'P2025')
                return;
            throw err;
        }
        if (failedLoginCount % FAILED_LOGIN_WARN_EVERY === 0) {
            this.logger.warn({ userId, failedLoginCount }, 'Repeated failed logins');
        }
    }
    async pruneSessions() {
        const now = new Date();
        const revokedBefore = new Date(now.getTime() - REVOKED_RETENTION_DAYS * 24 * 60 * 60 * 1000);
        try {
            const stale = await this.prisma.refreshSession.findMany({
                where: { OR: [{ expiresAt: { lt: now } }, { revokedAt: { lt: revokedBefore } }] },
                select: { id: true },
                take: PRUNE_BATCH,
            });
            if (stale.length === 0)
                return;
            await this.prisma.refreshSession.deleteMany({
                where: { id: { in: stale.map((s) => s.id) } },
            });
        }
        catch (err) {
            this.logger.warn({ err }, 'Pruning refresh sessions failed');
        }
    }
};
exports.AuthService = AuthService;
exports.AuthService = AuthService = AuthService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        jwt_1.JwtService,
        config_1.ConfigService])
], AuthService);
//# sourceMappingURL=auth.service.js.map