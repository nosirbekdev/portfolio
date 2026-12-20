import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcryptjs';
import request from 'supertest';
import type { PrismaService as PrismaServiceType } from '../src/prisma/prisma.service';

/**
 * Hardening checks: per address + email login blocking, body limits, error caching, lenient
 * query strings, the proxy-supplied client address and request ids. Same e2e database
 * schema as app.e2e-spec.ts (see global-setup.ts); this file only touches its own users.
 */
const API = '/api/v1';
const PROXY_SECRET = 'e2e-proxy-secret-e2e-proxy-secret-e2e-proxy';
const USER = { email: 'e2e-lockout@example.com', password: 'e2e-lockout-password-1' };
const OTHER = { email: 'e2e-lockout-other@example.com', password: 'e2e-lockout-password-2' };

// Must be in place before AppModule is loaded: ConfigModule validates the environment
// when the module is first imported, which is why AppModule is required in beforeAll.
process.env.PROXY_SECRET = PROXY_SECRET;

describe('Security hardening', () => {
  let app: INestApplication;
  let prisma: PrismaServiceType;
  let http: ReturnType<typeof request>;

  // TRUST_PROXY=true in the e2e environment, so X-Forwarded-For sets req.ip. Each login
  // gets its own address unless a test is about sharing one.
  let addressCount = 0;
  const nextAddress = () => `10.77.${Math.floor(++addressCount / 250)}.${(addressCount % 250) + 1}`;
  const login = (body: object, address = nextAddress()) =>
    http.post(`${API}/auth/login`).set('X-Forwarded-For', address).send(body);

  // The error body without the per-request trace id.
  const shape = (body: Record<string, unknown>) => {
    const { traceId: _traceId, ...rest } = body;
    return rest;
  };

  beforeAll(async () => {
    /* eslint-disable @typescript-eslint/no-var-requires */
    const { AppModule } = require('../src/app.module');
    const { configureApp } = require('../src/bootstrap');
    const { PrismaService } = require('../src/prisma/prisma.service');
    /* eslint-enable @typescript-eslint/no-var-requires */

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    http = request(app.getHttpServer());
    prisma = app.get(PrismaService);

    await prisma.user.deleteMany({ where: { email: { in: [USER.email, OTHER.email] } } });
    for (const { email, password } of [USER, OTHER]) {
      await prisma.user.create({ data: { email, passwordHash: await bcrypt.hash(password, 4) } });
    }
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email: { in: [USER.email, OTHER.email] } } });
    await app.close();
  });

  describe('login blocking', () => {
    it('blocks one address + email pair after five attempts, never the account', async () => {
      // Both visitors reach the API through the web proxy, as in production.
      const from = (ip: string, body: object) =>
        http
          .post(`${API}/auth/login`)
          .set('X-Forwarded-For', '10.99.0.1')
          .set({ 'x-client-ip': ip, 'x-proxy-secret': PROXY_SECRET })
          .send(body);

      const failures: { body: Record<string, unknown> }[] = [];
      for (let i = 0; i < 5; i++) {
        failures.push(
          await from('203.0.113.10', { email: USER.email, password: 'wrong-password' }).expect(401),
        );
      }

      // From the guessing address even the right password is refused, exactly like a wrong
      // one: same body, and no rate-limit headers that would give the block away.
      const blocked = await from('203.0.113.10', USER).expect(401);
      expect(shape(blocked.body)).toEqual(shape(failures[0].body));
      expect(blocked.body).toMatchObject({ status: 401, code: 'UNAUTHENTICATED' });
      expect(blocked.headers['retry-after']).toBeUndefined();
      expect(blocked.headers['x-ratelimit-remaining']).toBeUndefined();

      const unknown = await login({ email: 'nobody-lockout@example.com', password: 'x' }).expect(
        401,
      );
      expect(shape(blocked.body)).toEqual(shape(unknown.body));

      // The owner at another address signs in as usual.
      await from('203.0.113.11', USER).expect(200);
      const user = await prisma.user.findUniqueOrThrow({ where: { email: USER.email } });
      expect(user.lockedUntil).toBeNull();
      expect(user.failedLoginCount).toBe(0);
    });
  });

  describe('login blocking after a success', () => {
    const address = '10.55.0.1';
    const wrong = { email: USER.email, password: 'wrong-password' };

    it('never blocks the owner for signing in successfully many times', async () => {
      for (let i = 0; i < 8; i++) await login(USER, address).expect(200);
    });

    it('still blocks after five failures, then even the right password', async () => {
      const from = '10.55.0.2';
      for (let i = 0; i < 5; i++) await login(wrong, from).expect(401);
      await login(USER, from).expect(401);
    });

    it('gives the pair a fresh budget after a success, which failures use up again', async () => {
      const from = '10.55.0.3';
      for (let i = 0; i < 4; i++) await login(wrong, from).expect(401);
      // The fifth attempt is still allowed and clears the four failures.
      await login(USER, from).expect(200);
      // Without that reset this would be the tenth attempt, long past the block.
      for (let i = 0; i < 4; i++) await login(wrong, from).expect(401);
      await login(USER, from).expect(200);
      // Failures after a success still add up to a block.
      for (let i = 0; i < 5; i++) await login(wrong, from).expect(401);
      await login(USER, from).expect(401);
    });
  });

  describe('login blocking per address', () => {
    it('caps one address at 30 attempts in 15 minutes, whatever the emails', async () => {
      const address = '10.66.0.1';
      // Made-up emails each get a fresh per-pair budget, so only the per-address limit stops them.
      for (let i = 0; i < 30; i++) {
        await login({ email: `rotating-${i}@example.com`, password: 'guess' }, address).expect(401);
      }

      // The 31st attempt is refused even with the right password, exactly like a wrong one.
      const blocked = await login(USER, address).expect(401);
      const wrong = await login({ email: USER.email, password: 'wrong-password' }).expect(401);
      expect(shape(blocked.body)).toEqual(shape(wrong.body));
      expect(blocked.headers['retry-after']).toBeUndefined();
      expect(blocked.headers['retry-after-loginip']).toBeUndefined();
      expect(blocked.headers['x-ratelimit-remaining-loginip']).toBeUndefined();

      // Other addresses are unaffected.
      await login(USER, '10.66.0.2').expect(200);
    });

    it('leaves other routes to the global limit alone', async () => {
      const address = '10.66.0.3';
      const statuses: number[] = [];
      for (let i = 0; i < 121; i++) {
        statuses.push((await http.get(`${API}/categories`).set('X-Forwarded-For', address)).status);
      }
      // Far past the 30 login attempts, still allowed: the login throttler does not apply here...
      expect(statuses.slice(0, 120).every((status) => status === 200)).toBe(true);
      // ...while the global 120 per minute still does.
      expect(statuses[120]).toBe(429);
    });
  });

  describe('request bodies', () => {
    it('answers an oversized JSON body with 413 and a code', async () => {
      const res = await login({ email: USER.email, password: 'x'.repeat(1_100_000) }).expect(413);
      expect(res.body).toMatchObject({ status: 413, code: 'PAYLOAD_TOO_LARGE' });
      expect(res.headers['cache-control']).toBe('no-store');
    });

    it('parses bodies above the old 100kb default', async () => {
      // Parsed, then refused by validation (password is at most 200 characters), not a 500.
      const res = await login({ email: USER.email, password: 'x'.repeat(200_000) }).expect(422);
      expect(res.body.code).toBe('VALIDATION_FAILED');
    });

    it('answers malformed JSON with 400', async () => {
      const res = await http
        .post(`${API}/auth/login`)
        .set('X-Forwarded-For', nextAddress())
        .set('Content-Type', 'application/json')
        .send('{"email":')
        .expect(400);
      expect(res.body).toMatchObject({ status: 400, code: 'BAD_REQUEST' });
    });
  });

  describe('caching', () => {
    it('marks error responses no-store, even on routes with a public cache', async () => {
      const missing = await http.get(`${API}/projects/no-such-project-xyz`).expect(404);
      expect(missing.headers['cache-control']).toBe('no-store');

      // Stored uploads are cached for a year; a missing one must not be.
      const upload = await http.get(`${API}/uploads/clnosuchupload000000000000`);
      expect(upload.status).toBeGreaterThanOrEqual(400);
      expect(upload.headers['cache-control']).toBe('no-store');

      const unauthenticated = await http.get(`${API}/admin/profile`).expect(401);
      expect(unauthenticated.headers['cache-control']).toBe('no-store');
    });

    it('keeps the public cache header on success', async () => {
      const res = await http.get(`${API}/projects`).expect(200);
      expect(res.headers['cache-control']).toContain('public');
    });
  });

  describe('query strings', () => {
    it('ignores unknown query parameters on public reads', async () => {
      await http.get(`${API}/projects?lang=uz&utm_source=x&fbclid=abc`).expect(200);
      await http.get(`${API}/categories?lang=ru&utm_campaign=y`).expect(200);
      const profile = await http.get(`${API}/profile?lang=en&utm_source=x`);
      expect([200, 404]).toContain(profile.status);
    });

    it('still validates the known ones', async () => {
      await http.get(`${API}/projects?lang=xx&utm_source=x`).expect(422);
    });
  });

  describe('client address from the web proxy', () => {
    // A blocked login answers like a wrong password, so each test probes with the right
    // password: 401 means blocked, 200 means not.
    const fiveFailures = async (email: string, headers: () => Record<string, string>) => {
      for (let i = 0; i < 5; i++) {
        await http
          .post(`${API}/auth/login`)
          .set('X-Forwarded-For', '10.88.0.1')
          .set(headers())
          .send({ email, password: 'wrong-password' })
          .expect(401);
      }
    };

    it('ignores x-client-ip without the proxy secret', async () => {
      let n = 0;
      await fiveFailures(OTHER.email, () => ({
        'x-client-ip': `203.0.113.${++n}`,
        ...(n % 2 ? { 'x-proxy-secret': 'not-the-secret-not-the-secret-not-the' } : {}),
      }));
      // All five were counted against 10.88.0.1, whatever x-client-ip claimed.
      await http
        .post(`${API}/auth/login`)
        .set('X-Forwarded-For', '10.88.0.1')
        .set('x-client-ip', '198.51.100.99')
        .set('x-proxy-secret', 'not-the-secret-not-the-secret-not-the')
        .send(OTHER)
        .expect(401);
    });

    it('uses x-client-ip when the proxy secret matches', async () => {
      const via = (ip: string) => ({ 'x-client-ip': ip, 'x-proxy-secret': PROXY_SECRET });
      await fiveFailures(USER.email, () => via('203.0.113.50'));

      const send = (ip: string) =>
        http.post(`${API}/auth/login`).set('X-Forwarded-For', '10.88.0.1').set(via(ip)).send(USER);
      // Another visitor behind the same proxy has a bucket of their own...
      await send('203.0.113.51').expect(200);
      // ...while the first one is blocked.
      await send('203.0.113.50').expect(401);
    });

    it('keys the login limit on address plus lowercased email', async () => {
      const address = '10.88.0.2';
      for (let i = 0; i < 5; i++) {
        await login({ email: USER.email.toUpperCase(), password: 'wrong' }, address).expect(401);
      }
      await login(USER, address).expect(401);
      // Someone else signing in from the same network is not affected.
      await login(OTHER, address).expect(200);
    });
  });

  describe('request ids', () => {
    const traceOf = async (id: string) =>
      (await http.get(`${API}/projects/no-such-project-xyz`).set('x-request-id', id).expect(404))
        .body.traceId as string;

    it('keeps a well-formed x-request-id', async () => {
      expect(await traceOf('req-12345678')).toBe('req-12345678');
      expect(await traceOf('A'.repeat(64))).toBe('A'.repeat(64));
    });

    it.each(['short', 'A'.repeat(65), 'has space 123', 'under_score_1', '<script>alert(1)'])(
      'replaces %p with a generated id',
      async (id) => {
        const trace = await traceOf(id);
        expect(trace).not.toBe(id);
        expect(trace).toMatch(/^[0-9a-f-]{36}$/);
      },
    );
  });
});
