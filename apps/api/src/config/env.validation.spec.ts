import 'reflect-metadata';
import { validateEnv } from './env.validation';

const base = {
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
  CORS_ORIGIN: 'http://localhost:3000',
  JWT_SECRET: 'x'.repeat(48),
};

describe('validateEnv', () => {
  describe('TRUST_PROXY', () => {
    it.each([
      ['false', false],
      ['0', false],
      ['no', false],
      ['true', true],
      ['TRUE', true],
      [' True ', true],
      [undefined, false],
      ['', false],
    ])('reads %p as %p', (raw, expected) => {
      const env = validateEnv({ ...base, TRUST_PROXY: raw });
      expect(env.TRUST_PROXY).toBe(expected);
    });
  });

  describe('NODE_ENV', () => {
    it('defaults to production when unset', () => {
      expect(validateEnv(base).NODE_ENV).toBe('production');
    });

    it('keeps an explicit development or test', () => {
      expect(validateEnv({ ...base, NODE_ENV: 'development' }).NODE_ENV).toBe('development');
      expect(validateEnv({ ...base, NODE_ENV: 'test' }).NODE_ENV).toBe('test');
    });

    it('rejects anything else', () => {
      expect(() => validateEnv({ ...base, NODE_ENV: 'staging' })).toThrow(/NODE_ENV/);
    });
  });

  describe('numbers', () => {
    it('parses numeric strings and rejects garbage', () => {
      expect(validateEnv({ ...base, PORT: '4100' }).PORT).toBe(4100);
      expect(() => validateEnv({ ...base, PORT: 'abc' })).toThrow(/PORT/);
      expect(() => validateEnv({ ...base, ACCESS_TOKEN_TTL_SECONDS: '10' })).toThrow(
        /ACCESS_TOKEN_TTL_SECONDS/,
      );
    });
  });

  describe('secrets', () => {
    it('requires PROXY_SECRET and WEB_REVALIDATE_SECRET to be 32+ characters when set', () => {
      expect(() => validateEnv({ ...base, PROXY_SECRET: 'short' })).toThrow(/PROXY_SECRET/);
      expect(() =>
        validateEnv({
          ...base,
          WEB_REVALIDATE_URL: 'https://example.com/api/revalidate',
          WEB_REVALIDATE_SECRET: 'short',
        }),
      ).toThrow(/WEB_REVALIDATE_SECRET: .*32/);
      expect(validateEnv({ ...base, PROXY_SECRET: 'p'.repeat(32) }).PROXY_SECRET).toHaveLength(32);
    });

    it('never puts a value in the error message', () => {
      expect(() => validateEnv({ ...base, PROXY_SECRET: 'tiny-secret-value' })).toThrow(
        expect.objectContaining({ message: expect.not.stringContaining('tiny-secret-value') }),
      );
    });
  });

  describe('paired settings', () => {
    const SECRET = 's'.repeat(32);

    it.each([
      [{ WEB_REVALIDATE_URL: 'https://example.com/api/revalidate' }, /WEB_REVALIDATE_URL/],
      [{ WEB_REVALIDATE_SECRET: SECRET }, /WEB_REVALIDATE_SECRET/],
      [{ TG_BOT_API: 'https://api.telegram.org/botX' }, /TG_BOT_API \/ TG_CHAT_ID/],
      [{ TG_CHAT_ID: '-100123' }, /TG_BOT_API \/ TG_CHAT_ID/],
    ])('rejects only half of a pair: %p', (half, message) => {
      expect(() => validateEnv({ ...base, ...half })).toThrow(message);
    });

    it('treats an empty half as unset', () => {
      expect(() => validateEnv({ ...base, TG_BOT_API: 'x', TG_CHAT_ID: '' })).toThrow(/TG_CHAT_ID/);
    });

    it('accepts both or neither', () => {
      expect(() => validateEnv(base)).not.toThrow();
      const env = validateEnv({
        ...base,
        WEB_REVALIDATE_URL: 'https://example.com/api/revalidate',
        WEB_REVALIDATE_SECRET: SECRET,
        TG_BOT_API: 'https://api.telegram.org/botX',
        TG_CHAT_ID: '-100123',
      });
      expect(env.TG_CHAT_ID).toBe('-100123');
      expect(env.WEB_REVALIDATE_SECRET).toBe(SECRET);
    });
  });

  describe('admin bootstrap', () => {
    it('leaves both optional', () => {
      expect(validateEnv(base).ADMIN_EMAIL).toBeUndefined();
      expect(validateEnv({ ...base, ADMIN_EMAIL: 'admin@example.com' }).ADMIN_EMAIL).toBe(
        'admin@example.com',
      );
    });

    it('applies the seed password rules without echoing the value', () => {
      for (const weak of ['short-pass', 'change-me-change-me']) {
        const run = () => validateEnv({ ...base, ADMIN_PASSWORD: weak });
        expect(run).toThrow(/ADMIN_PASSWORD: must be at least 12 characters/);
        expect(run).toThrow(
          expect.objectContaining({ message: expect.not.stringContaining(weak) }),
        );
      }
      expect(validateEnv({ ...base, ADMIN_PASSWORD: 'a-long-enough-password' }).ADMIN_PASSWORD).toBe(
        'a-long-enough-password',
      );
    });

    it('rejects an ADMIN_EMAIL that is not an email', () => {
      expect(() => validateEnv({ ...base, ADMIN_EMAIL: 'admin' })).toThrow(/ADMIN_EMAIL/);
    });
  });

  describe('WEB_REVALIDATE_URL', () => {
    const SECRET = { WEB_REVALIDATE_SECRET: 's'.repeat(32) };

    it('allows http outside production', () => {
      const env = validateEnv({
        ...base,
        ...SECRET,
        NODE_ENV: 'development',
        WEB_REVALIDATE_URL: 'http://localhost:3000/api/revalidate',
      });
      expect(env.WEB_REVALIDATE_URL).toBe('http://localhost:3000/api/revalidate');
    });

    it('requires https in production', () => {
      expect(() =>
        validateEnv({ ...base, ...SECRET, WEB_REVALIDATE_URL: 'http://example.com/api/revalidate' }),
      ).toThrow(/WEB_REVALIDATE_URL/);
      expect(
        validateEnv({
          ...base,
          ...SECRET,
          WEB_REVALIDATE_URL: 'https://example.com/api/revalidate',
        }).WEB_REVALIDATE_URL,
      ).toBe('https://example.com/api/revalidate');
    });

    it('rejects a value that is not a URL', () => {
      expect(() =>
        validateEnv({
          ...base,
          ...SECRET,
          NODE_ENV: 'development',
          WEB_REVALIDATE_URL: 'not a url',
        }),
      ).toThrow(/WEB_REVALIDATE_URL/);
    });
  });
});
