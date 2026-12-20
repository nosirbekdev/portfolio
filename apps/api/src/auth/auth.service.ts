import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { invalidCredentials } from './client-throttler.guard';

// A warning is logged each time this many failures pile up between successful logins.
const FAILED_LOGIN_WARN_EVERY = 5;
// Rotated-away sessions are kept this long so a replayed token is still recognised as theft.
const REVOKED_RETENTION_DAYS = 7;
// Pruning runs on each successful login; the batch cap keeps that login fast.
const PRUNE_BATCH = 500;
// Refreshes are far more frequent than logins, so they prune at most this often per process.
const REFRESH_PRUNE_INTERVAL_MS = 10 * 60_000;
// Two tabs refreshing at once both send the same token and one loses the race. A token
// rotated away this recently is refused quietly instead of being treated as theft.
const REPLAY_GRACE_MS = 20_000;
// Compared against when the email is unknown, so both paths cost one bcrypt round.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 12);

export interface IssuedTokens {
  accessToken: string;
  expiresIn: number;
  refreshToken: string;
  refreshExpiresAt: Date;
}

/**
 * A refresh token rotated away moments ago, most likely by another tab. The answer is a plain
 * 401, but the cookie is left alone: the browser shares it between tabs and by now it holds
 * the winning tab's new token.
 */
export class SupersededRefreshToken extends UnauthorizedException {}

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private lastRefreshPruneAt = 0;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  /**
   * Guessing is limited per client address + email by the login route's throttle (see
   * ThrottleByEmail), not by an account-wide lock: such a lock would let anyone who knows
   * the email keep the owner out. lockedUntil is therefore neither set nor read.
   */
  async login(email: string, password: string, userAgent?: string): Promise<IssuedTokens> {
    const user = await this.prisma.user.findUnique({ where: { email: email.toLowerCase() } });

    // An unknown email still costs one bcrypt round, so timing does not reveal it.
    const ok = await bcrypt.compare(password, user ? user.passwordHash : DUMMY_HASH);
    if (!user || !ok) {
      if (user) await this.recordFailure(user.id);
      // Same response whether the email exists or not.
      throw invalidCredentials();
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

  /**
   * Rotates the refresh token. A token that was already rotated away is a replay: either the
   * owner or a thief is holding a stale copy, so every session of that user is ended. Within
   * REPLAY_GRACE_MS of the rotation it is more likely a second tab that lost the race, so that
   * request alone is refused.
   */
  async refresh(refreshToken: string, userAgent?: string): Promise<IssuedTokens> {
    const session = await this.prisma.refreshSession.findUnique({
      where: { tokenHash: hashToken(refreshToken) },
    });
    if (!session) throw new UnauthorizedException();

    if (session.revokedAt) {
      if (Date.now() - session.revokedAt.getTime() < REPLAY_GRACE_MS) {
        throw new SupersededRefreshToken();
      }
      await this.prisma.refreshSession.updateMany({
        where: { userId: session.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      this.logger.warn({ userId: session.userId }, 'Refresh token replay, all sessions revoked');
      throw new UnauthorizedException();
    }
    if (session.expiresAt <= new Date()) throw new UnauthorizedException();

    // Conditional update: of two concurrent refreshes with the same token only one wins.
    const claimed = await this.prisma.refreshSession.updateMany({
      where: { id: session.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (claimed.count !== 1) throw new UnauthorizedException();

    if (Date.now() - this.lastRefreshPruneAt >= REFRESH_PRUNE_INTERVAL_MS) {
      this.lastRefreshPruneAt = Date.now();
      await this.pruneSessions();
    }
    return this.issue(session.userId, userAgent);
  }

  async logout(refreshToken: string | undefined): Promise<void> {
    if (!refreshToken) return;
    await this.prisma.refreshSession.updateMany({
      where: { tokenHash: hashToken(refreshToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  private async issue(userId: string, userAgent?: string): Promise<IssuedTokens> {
    const expiresIn = this.config.getOrThrow<number>('ACCESS_TOKEN_TTL_SECONDS');
    const refreshDays = this.config.getOrThrow<number>('REFRESH_TOKEN_TTL_DAYS');

    const refreshToken = randomBytes(32).toString('base64url');
    const refreshExpiresAt = new Date(Date.now() + refreshDays * 24 * 60 * 60 * 1000);
    await this.prisma.refreshSession.create({
      data: {
        userId,
        tokenHash: hashToken(refreshToken),
        expiresAt: refreshExpiresAt,
        userAgent: userAgent?.slice(0, 255),
      },
    });

    const accessToken = await this.jwt.signAsync({ sub: userId }, { expiresIn });
    return { accessToken, expiresIn, refreshToken, refreshExpiresAt };
  }

  /**
   * Counts failures since the last successful login, across all addresses, for logging only:
   * a growing count means someone is guessing, possibly from many addresses. It never blocks.
   * Atomic: the increment happens in the database, so parallel failures cannot overwrite
   * each other's count.
   */
  private async recordFailure(userId: string): Promise<void> {
    let failedLoginCount: number;
    try {
      ({ failedLoginCount } = await this.prisma.user.update({
        where: { id: userId },
        data: { failedLoginCount: { increment: 1 } },
        select: { failedLoginCount: true },
      }));
    } catch (err) {
      // Deleted since it was read: nothing left to count.
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') return;
      throw err;
    }
    if (failedLoginCount % FAILED_LOGIN_WARN_EVERY === 0) {
      this.logger.warn({ userId, failedLoginCount }, 'Repeated failed logins');
    }
  }

  /**
   * Deletes expired sessions and long-revoked ones, a bounded batch at a time. Runs on every
   * login and, at most every REFRESH_PRUNE_INTERVAL_MS, on refresh, so a session kept alive by
   * refreshes alone still gets the table cleaned.
   */
  private async pruneSessions(): Promise<void> {
    const now = new Date();
    const revokedBefore = new Date(now.getTime() - REVOKED_RETENTION_DAYS * 24 * 60 * 60 * 1000);
    try {
      const stale = await this.prisma.refreshSession.findMany({
        where: { OR: [{ expiresAt: { lt: now } }, { revokedAt: { lt: revokedBefore } }] },
        select: { id: true },
        take: PRUNE_BATCH,
      });
      if (stale.length === 0) return;
      await this.prisma.refreshSession.deleteMany({
        where: { id: { in: stale.map((s) => s.id) } },
      });
    } catch (err) {
      // Housekeeping only; a failure here must not fail the login.
      this.logger.warn({ err }, 'Pruning refresh sessions failed');
    }
  }
}
