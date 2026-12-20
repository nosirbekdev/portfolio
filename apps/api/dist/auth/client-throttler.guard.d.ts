import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { ThrottlerGuard, type ThrottlerLimitDetail, type ThrottlerModuleOptions, type ThrottlerRequest, type ThrottlerStorage } from '@nestjs/throttler';
export declare const CLIENT_IP_HEADER = "x-client-ip";
export declare const PROXY_SECRET_HEADER = "x-proxy-secret";
export declare const LOGIN_IP_THROTTLER = "loginIp";
export declare const loginIpThrottler: {
    name: string;
    ttl: number;
    limit: number;
    blockDuration: number;
};
export declare const ThrottleByEmail: () => import("@nestjs/common").CustomDecorator<string>;
export declare function clearLoginFailures(req: object): void;
export declare const invalidCredentials: () => UnauthorizedException;
export declare class ClientThrottlerGuard extends ThrottlerGuard {
    private readonly proxySecret?;
    private readonly loginRounds;
    constructor(options: ThrottlerModuleOptions, storageService: ThrottlerStorage, reflector: Reflector, config: ConfigService);
    protected getTracker(req: Record<string, any>, context?: ExecutionContext): Promise<string>;
    protected handleRequest(props: ThrottlerRequest): Promise<boolean>;
    protected throwThrottlingException(context: ExecutionContext, detail: ThrottlerLimitDetail): Promise<void>;
    private byEmail;
    private clientIp;
}
