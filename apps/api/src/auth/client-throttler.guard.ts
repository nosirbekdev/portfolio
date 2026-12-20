import { ExecutionContext, Injectable, SetMetadata, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import {
  InjectThrottlerOptions,
  InjectThrottlerStorage,
  normalizeIp,
  ThrottlerGuard,
  type ThrottlerLimitDetail,
  type ThrottlerModuleOptions,
  type ThrottlerRequest,
  type ThrottlerStorage,
} from '@nestjs/throttler';
import { createHash, timingSafeEqual } from 'crypto';
import { isIP } from 'net';

export const CLIENT_IP_HEADER = 'x-client-ip';
export const PROXY_SECRET_HEADER = 'x-proxy-secret';

const THROTTLE_BY_EMAIL_KEY = 'throttleByEmail';

/**
 * Second throttler, keyed on client address alone. Without it a guesser could rotate made-up
 * emails and get a fresh per-pair budget (and a bcrypt round) every time. Registered in
 * ThrottlerModule.forRoot, which applies a named throttler to every route; the guard skips it
 * everywhere except on routes marked {@link ThrottleByEmail}.
 */
export const LOGIN_IP_THROTTLER = 'loginIp';
export const loginIpThrottler = {
  name: LOGIN_IP_THROTTLER,
  ttl: 15 * 60_000,
  limit: 30,
  blockDuration: 15 * 60_000,
};

/**
 * Keys the route's rate limit on client address plus the lowercased `email` of the body, adds
 * the per-address {@link loginIpThrottler} on top, and makes a blocked request
 * indistinguishable from a wrong password: the same 401 as {@link invalidCredentials} and no
 * rate-limit headers. Used by login, where this per-pair block replaces an account-wide lock
 * that anyone knowing the email could keep in place.
 */
export const ThrottleByEmail = () => SetMetadata(THROTTLE_BY_EMAIL_KEY, true);

/** Where the guard leaves, on a login request, the way to clear that pair's failures. */
const CLEAR_LOGIN_FAILURES = Symbol('clearLoginFailures');
type LoginRequest = { [CLEAR_LOGIN_FAILURES]?: () => void };

/**
 * Called by login once the password was right: the address + email pair starts over with a
 * fresh budget, so only failed attempts add up to a block. The per-address limit is left as
 * it is. Does nothing on a request the guard did not key on an email.
 */
export function clearLoginFailures(req: object): void {
  (req as LoginRequest)[CLEAR_LOGIN_FAILURES]?.();
}

/** The one answer login gives for a wrong password, an unknown email or a blocked pair. */
export const invalidCredentials = () => new UnauthorizedException('Invalid email or password');

// Fixed-length digests, so timingSafeEqual never sees inputs of different lengths.
const digest = (value: string) => createHash('sha256').update(value).digest();

/**
 * The admin pages reach the API through the web app's server, so without help every
 * visitor would share that server's address and one bucket: anyone could 429 the owner.
 * The web proxy therefore sends the visitor's address in x-client-ip along with a shared
 * secret. The header is believed only when the secret matches; otherwise req.ip is used.
 */
@Injectable()
export class ClientThrottlerGuard extends ThrottlerGuard {
  private readonly proxySecret?: Buffer;
  /**
   * Successful sign-ins per address + email pair. The count is part of the pair's tracker, so
   * a success moves the pair to a new, empty bucket; the old one simply expires. The storage
   * has no way to reset a key, hence the new key. Only a right password adds an entry, so
   * this stays as small as the owner's own sign-ins.
   */
  private readonly loginRounds = new Map<string, number>();

  constructor(
    @InjectThrottlerOptions() options: ThrottlerModuleOptions,
    @InjectThrottlerStorage() storageService: ThrottlerStorage,
    reflector: Reflector,
    config: ConfigService,
  ) {
    super(options, storageService, reflector);
    const secret = config.get<string>('PROXY_SECRET');
    this.proxySecret = secret ? digest(secret) : undefined;
  }

  protected override async getTracker(
    req: Record<string, any>,
    context?: ExecutionContext,
  ): Promise<string> {
    const ip = this.clientIp(req);
    const email = req.body?.email;
    if (context && this.byEmail(context) && typeof email === 'string') {
      const pair = `${ip}|${email.trim().toLowerCase().slice(0, 254)}`;
      (req as LoginRequest)[CLEAR_LOGIN_FAILURES] = () => {
        this.loginRounds.set(pair, (this.loginRounds.get(pair) ?? 0) + 1);
      };
      const round = this.loginRounds.get(pair);
      return round ? `${pair}|${round}` : pair;
    }
    return ip;
  }

  protected override async handleRequest(props: ThrottlerRequest): Promise<boolean> {
    const isLoginIp = props.throttler.name === LOGIN_IP_THROTTLER;
    if (!this.byEmail(props.context)) {
      return isLoginIp ? true : super.handleRequest(props);
    }
    return super.handleRequest({
      ...props,
      // The per-address limit ignores the email, whatever the route's tracker does.
      getTracker: isLoginIp ? (req) => Promise.resolve(this.clientIp(req)) : props.getTracker,
      // Remaining-count and Retry-After headers would tell a guesser when the block starts.
      throttler: { ...props.throttler, setHeaders: false },
    });
  }

  protected override async throwThrottlingException(
    context: ExecutionContext,
    detail: ThrottlerLimitDetail,
  ): Promise<void> {
    if (!this.byEmail(context)) return super.throwThrottlingException(context, detail);
    const [ip, email] = detail.tracker.split('|');
    this.logger.warn(
      { ip, retryAfter: detail.timeToBlockExpire },
      email === undefined ? 'Login blocked for address' : 'Login blocked for address and email',
    );
    throw invalidCredentials();
  }

  private byEmail(context: ExecutionContext): boolean {
    return !!this.reflector.getAllAndOverride<boolean>(THROTTLE_BY_EMAIL_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
  }

  private clientIp(req: Record<string, any>): string {
    const fallback = normalizeIp(req.ip ?? '', this.ipv6SubnetPrefix);
    if (!this.proxySecret) return fallback;

    const presented = req.headers?.[PROXY_SECRET_HEADER];
    if (typeof presented !== 'string' || !timingSafeEqual(digest(presented), this.proxySecret)) {
      return fallback;
    }
    const claimed = req.headers?.[CLIENT_IP_HEADER];
    if (typeof claimed !== 'string' || isIP(claimed.trim()) === 0) return fallback;
    return normalizeIp(claimed.trim(), this.ipv6SubnetPrefix);
  }
}
