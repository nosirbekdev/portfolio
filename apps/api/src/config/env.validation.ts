import { plainToInstance, Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  Min,
  MaxLength,
  MinLength,
  NotContains,
  validateSync,
} from 'class-validator';
import { adminPasswordProblem } from '../auth/admin-password';

/**
 * Reads a boolean flag from the raw value. Implicit conversion has already turned any
 * non-empty string (including "false" and "0") into `true` by the time `value` arrives,
 * so the original string is taken from `obj`. Only "true" (any case) enables the flag.
 */
const BooleanFlag = () =>
  Transform(({ obj, key }) => {
    const raw: unknown = obj[key];
    if (typeof raw === 'boolean') return raw;
    return typeof raw === 'string' && raw.trim().toLowerCase() === 'true';
  });

export class Env {
  // Unset means production: Swagger off, Secure cookies, plain JSON logs. Local .env sets development.
  @IsIn(['development', 'test', 'production'])
  NODE_ENV: 'development' | 'test' | 'production' = 'production';

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(65535)
  PORT: number = 4000;

  @IsString()
  @IsNotEmpty()
  DATABASE_URL!: string;

  // Comma-separated allowlist. Required: there is no "allow everything" fallback.
  @IsString()
  @IsNotEmpty()
  @NotContains('*')
  CORS_ORIGIN!: string;

  @IsString()
  @MinLength(32)
  @NotContains('change-me')
  JWT_SECRET!: string;

  @Type(() => Number)
  @IsInt()
  @Min(60)
  @Max(3600)
  ACCESS_TOKEN_TTL_SECONDS: number = 900;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(90)
  REFRESH_TOKEN_TTL_DAYS: number = 30;

  // Set to true only when the API runs behind a reverse proxy that sets X-Forwarded-For.
  @BooleanFlag()
  @IsBoolean()
  TRUST_PROXY: boolean = false;

  // Shared with the web app's server. When a request carries it, the API trusts the
  // x-client-ip header the web proxy adds, so rate limits apply per visitor, not per proxy.
  @IsOptional()
  @IsString()
  @MinLength(32)
  PROXY_SECRET?: string;

  // First admin, created at startup when no user has this email (see AdminBootstrapService).
  // Never used to change an existing password, so ADMIN_PASSWORD can be removed afterwards.
  @IsOptional()
  @IsEmail()
  @MaxLength(254)
  ADMIN_EMAIL?: string;

  @IsOptional()
  @IsString()
  ADMIN_PASSWORD?: string;

  @IsOptional()
  @IsString()
  TG_BOT_API?: string;

  @IsOptional()
  @IsString()
  TG_CHAT_ID?: string;

  @IsOptional()
  @IsString()
  @IsUrl({ require_tld: false, require_protocol: true, protocols: ['http', 'https'] })
  WEB_REVALIDATE_URL?: string;

  @IsOptional()
  @IsString()
  @MinLength(32)
  WEB_REVALIDATE_SECRET?: string;
}

export function validateEnv(raw: Record<string, unknown>): Env {
  // Empty strings in .env mean "not set".
  const cleaned = Object.fromEntries(Object.entries(raw).filter(([, v]) => v !== ''));
  const env = plainToInstance(Env, cleaned, { enableImplicitConversion: true });
  const errors = validateSync(env, { skipMissingProperties: false });
  // Names and rules only, never values.
  const lines = errors.map(
    (e) => `  ${e.property}: ${Object.values(e.constraints ?? {}).join(', ')}`,
  );
  // The revalidation call carries a secret, so in production it must not travel in clear text.
  if (
    env.NODE_ENV === 'production' &&
    typeof env.WEB_REVALIDATE_URL === 'string' &&
    !env.WEB_REVALIDATE_URL.startsWith('https://')
  ) {
    lines.push('  WEB_REVALIDATE_URL: must be an https URL in production');
  }
  if (typeof env.ADMIN_PASSWORD === 'string') {
    const problem = adminPasswordProblem(env.ADMIN_PASSWORD);
    if (problem) lines.push(`  ADMIN_PASSWORD: ${problem}`);
  }
  // Half a pair is a typo or a forgotten variable; silently disabling the feature hides it.
  const pairs: [keyof Env, keyof Env][] = [
    ['WEB_REVALIDATE_URL', 'WEB_REVALIDATE_SECRET'],
    ['TG_BOT_API', 'TG_CHAT_ID'],
  ];
  for (const [a, b] of pairs) {
    if ((env[a] === undefined) !== (env[b] === undefined)) {
      lines.push(`  ${a} / ${b}: set both or neither`);
    }
  }
  if (lines.length > 0) {
    throw new Error(`Invalid environment:\n${lines.join('\n')}`);
  }
  return env;
}
