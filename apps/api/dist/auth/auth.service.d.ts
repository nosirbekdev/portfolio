import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';
export interface IssuedTokens {
    accessToken: string;
    expiresIn: number;
    refreshToken: string;
    refreshExpiresAt: Date;
}
export declare class SupersededRefreshToken extends UnauthorizedException {
}
export declare const hashToken: (token: string) => string;
export declare class AuthService {
    private readonly prisma;
    private readonly jwt;
    private readonly config;
    private readonly logger;
    private lastRefreshPruneAt;
    constructor(prisma: PrismaService, jwt: JwtService, config: ConfigService);
    login(email: string, password: string, userAgent?: string): Promise<IssuedTokens>;
    refresh(refreshToken: string, userAgent?: string): Promise<IssuedTokens>;
    logout(refreshToken: string | undefined): Promise<void>;
    private issue;
    private recordFailure;
    private pruneSessions;
}
