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
Object.defineProperty(exports, "__esModule", { value: true });
exports.ClientThrottlerGuard = exports.invalidCredentials = exports.ThrottleByEmail = exports.loginIpThrottler = exports.LOGIN_IP_THROTTLER = exports.PROXY_SECRET_HEADER = exports.CLIENT_IP_HEADER = void 0;
exports.clearLoginFailures = clearLoginFailures;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const core_1 = require("@nestjs/core");
const throttler_1 = require("@nestjs/throttler");
const crypto_1 = require("crypto");
const net_1 = require("net");
exports.CLIENT_IP_HEADER = 'x-client-ip';
exports.PROXY_SECRET_HEADER = 'x-proxy-secret';
const THROTTLE_BY_EMAIL_KEY = 'throttleByEmail';
exports.LOGIN_IP_THROTTLER = 'loginIp';
exports.loginIpThrottler = {
    name: exports.LOGIN_IP_THROTTLER,
    ttl: 15 * 60_000,
    limit: 30,
    blockDuration: 15 * 60_000,
};
const ThrottleByEmail = () => (0, common_1.SetMetadata)(THROTTLE_BY_EMAIL_KEY, true);
exports.ThrottleByEmail = ThrottleByEmail;
const CLEAR_LOGIN_FAILURES = Symbol('clearLoginFailures');
function clearLoginFailures(req) {
    req[CLEAR_LOGIN_FAILURES]?.();
}
const invalidCredentials = () => new common_1.UnauthorizedException('Invalid email or password');
exports.invalidCredentials = invalidCredentials;
const digest = (value) => (0, crypto_1.createHash)('sha256').update(value).digest();
let ClientThrottlerGuard = class ClientThrottlerGuard extends throttler_1.ThrottlerGuard {
    constructor(options, storageService, reflector, config) {
        super(options, storageService, reflector);
        this.loginRounds = new Map();
        const secret = config.get('PROXY_SECRET');
        this.proxySecret = secret ? digest(secret) : undefined;
    }
    async getTracker(req, context) {
        const ip = this.clientIp(req);
        const email = req.body?.email;
        if (context && this.byEmail(context) && typeof email === 'string') {
            const pair = `${ip}|${email.trim().toLowerCase().slice(0, 254)}`;
            req[CLEAR_LOGIN_FAILURES] = () => {
                this.loginRounds.set(pair, (this.loginRounds.get(pair) ?? 0) + 1);
            };
            const round = this.loginRounds.get(pair);
            return round ? `${pair}|${round}` : pair;
        }
        return ip;
    }
    async handleRequest(props) {
        const isLoginIp = props.throttler.name === exports.LOGIN_IP_THROTTLER;
        if (!this.byEmail(props.context)) {
            return isLoginIp ? true : super.handleRequest(props);
        }
        return super.handleRequest({
            ...props,
            getTracker: isLoginIp ? (req) => Promise.resolve(this.clientIp(req)) : props.getTracker,
            throttler: { ...props.throttler, setHeaders: false },
        });
    }
    async throwThrottlingException(context, detail) {
        if (!this.byEmail(context))
            return super.throwThrottlingException(context, detail);
        const [ip, email] = detail.tracker.split('|');
        this.logger.warn({ ip, retryAfter: detail.timeToBlockExpire }, email === undefined ? 'Login blocked for address' : 'Login blocked for address and email');
        throw (0, exports.invalidCredentials)();
    }
    byEmail(context) {
        return !!this.reflector.getAllAndOverride(THROTTLE_BY_EMAIL_KEY, [
            context.getHandler(),
            context.getClass(),
        ]);
    }
    clientIp(req) {
        const fallback = (0, throttler_1.normalizeIp)(req.ip ?? '', this.ipv6SubnetPrefix);
        if (!this.proxySecret)
            return fallback;
        const presented = req.headers?.[exports.PROXY_SECRET_HEADER];
        if (typeof presented !== 'string' || !(0, crypto_1.timingSafeEqual)(digest(presented), this.proxySecret)) {
            return fallback;
        }
        const claimed = req.headers?.[exports.CLIENT_IP_HEADER];
        if (typeof claimed !== 'string' || (0, net_1.isIP)(claimed.trim()) === 0)
            return fallback;
        return (0, throttler_1.normalizeIp)(claimed.trim(), this.ipv6SubnetPrefix);
    }
};
exports.ClientThrottlerGuard = ClientThrottlerGuard;
exports.ClientThrottlerGuard = ClientThrottlerGuard = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, throttler_1.InjectThrottlerOptions)()),
    __param(1, (0, throttler_1.InjectThrottlerStorage)()),
    __metadata("design:paramtypes", [Object, Object, core_1.Reflector,
        config_1.ConfigService])
], ClientThrottlerGuard);
//# sourceMappingURL=client-throttler.guard.js.map