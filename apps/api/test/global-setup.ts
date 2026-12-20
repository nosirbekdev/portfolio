import { execSync } from 'child_process';
import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * Points the e2e run at an "e2e" schema of the local database and migrates it,
 * so tests use real Postgres without touching development data.
 */
export default function globalSetup(): void {
  const root = join(__dirname, '..');
  const base =
    process.env.DATABASE_URL ??
    readFileSync(join(root, '.env'), 'utf8').match(/^DATABASE_URL="?([^"\r\n]+)"?/m)?.[1];
  if (!base) throw new Error('DATABASE_URL is not set and apps/api/.env has none');

  const url = new URL(base);
  url.searchParams.set('schema', 'e2e');

  process.env.DATABASE_URL = url.toString();
  process.env.NODE_ENV = 'test';
  process.env.CORS_ORIGIN = 'http://localhost:3000';
  process.env.JWT_SECRET = 'e2e-only-secret-e2e-only-secret-e2e-only';
  // Lets a test pick its client address, which is what rate limits are keyed on.
  process.env.TRUST_PROXY = 'true';
  process.env.TG_BOT_API = '';
  process.env.TG_CHAT_ID = '';
  process.env.WEB_REVALIDATE_URL = '';
  process.env.WEB_REVALIDATE_SECRET = '';
  // The tests create their own users; no admin is bootstrapped from the developer's .env.
  process.env.ADMIN_EMAIL = '';
  process.env.ADMIN_PASSWORD = '';

  execSync('npx prisma migrate deploy', { cwd: root, env: process.env, stdio: 'pipe' });
}
