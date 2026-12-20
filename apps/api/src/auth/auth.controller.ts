import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiProperty, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';
import type { Request, Response } from 'express';
import { AuthUser, CurrentUser, Public } from './auth.decorators';
import { AuthService, IssuedTokens, SupersededRefreshToken } from './auth.service';
import { clearLoginFailures, ThrottleByEmail } from './client-throttler.guard';

const REFRESH_COOKIE = 'refresh_token';
// The cookie is only ever sent to the auth routes.
const REFRESH_COOKIE_PATH = '/api/v1/auth';
const LOGIN_WINDOW_MS = 15 * 60_000;

class LoginDto {
  @ApiProperty()
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  password!: string;
}

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly config: ConfigService,
  ) {}

  @Public()
  // Five attempts per 15 minutes for one address + email pair, then that pair alone is blocked
  // for 15 minutes with the same 401 as a wrong password. Nothing is locked account-wide, so
  // guessing from one address never locks the owner out at another. A successful sign-in
  // clears the pair's count (clearLoginFailures), so only failures add up; a blocked pair
  // stays blocked even for the right password. On top of that, one address gets 30 attempts
  // per 15 minutes whatever the emails (loginIpThrottler), successful ones included, so
  // rotating made-up emails buys no extra guesses.
  @Throttle({ default: { ttl: LOGIN_WINDOW_MS, limit: 5, blockDuration: LOGIN_WINDOW_MS } })
  @ThrottleByEmail()
  @Post('login')
  @HttpCode(200)
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const tokens = await this.auth.login(dto.email, dto.password, req.headers['user-agent']);
    clearLoginFailures(req);
    return this.respond(res, tokens);
  }

  @Public()
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @Post('refresh')
  @HttpCode(200)
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const token: string | undefined = req.cookies?.[REFRESH_COOKIE];
    if (!token) throw new UnauthorizedException();
    try {
      const tokens = await this.auth.refresh(token, req.headers['user-agent']);
      return this.respond(res, tokens);
    } catch (err) {
      // Only a refused token is dropped; on a database hiccup the cookie may still be good,
      // and after a lost race between tabs it already holds the winner's new token.
      if (err instanceof UnauthorizedException && !(err instanceof SupersededRefreshToken)) {
        this.clearCookie(res);
      }
      throw err;
    }
  }

  @Public()
  @Post('logout')
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    await this.auth.logout(req.cookies?.[REFRESH_COOKIE]);
    this.clearCookie(res);
  }

  @ApiBearerAuth()
  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return user;
  }

  private respond(res: Response, tokens: IssuedTokens) {
    res.cookie(REFRESH_COOKIE, tokens.refreshToken, {
      ...this.cookieOptions(),
      expires: tokens.refreshExpiresAt,
    });
    return { accessToken: tokens.accessToken, expiresIn: tokens.expiresIn };
  }

  private clearCookie(res: Response): void {
    res.clearCookie(REFRESH_COOKIE, this.cookieOptions());
  }

  private cookieOptions() {
    return {
      httpOnly: true,
      secure: this.config.get('NODE_ENV') === 'production',
      sameSite: 'strict' as const,
      path: REFRESH_COOKIE_PATH,
    };
  }
}
