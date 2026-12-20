import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import { AuthUser } from './auth.decorators';
import { AuthService } from './auth.service';
declare class LoginDto {
    email: string;
    password: string;
}
export declare class AuthController {
    private readonly auth;
    private readonly config;
    constructor(auth: AuthService, config: ConfigService);
    login(dto: LoginDto, req: Request, res: Response): Promise<{
        accessToken: string;
        expiresIn: number;
    }>;
    refresh(req: Request, res: Response): Promise<{
        accessToken: string;
        expiresIn: number;
    }>;
    logout(req: Request, res: Response): Promise<void>;
    me(user: AuthUser): AuthUser;
    private respond;
    private clearCookie;
    private cookieOptions;
}
export {};
