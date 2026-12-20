import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import * as bcrypt from 'bcryptjs';
import { randomUUID } from 'crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/bootstrap';
import { PrismaService } from '../src/prisma/prisma.service';

/**
 * Runs against a real Postgres in its own schema (see test/setup-env.ts), so the
 * constraints and queries under test are the real ones and dev data is untouched.
 */
const ADMIN = { email: 'e2e-admin@example.com', password: 'e2e-password-123' };
const API = '/api/v1';

const profileBody = (locales: string[]) => ({
  careerStartYear: 2023,
  openToWork: true,
  skills: ['React', 'NestJS'],
  links: [{ kind: 'GITHUB', url: 'https://github.com/example' }],
  translations: locales.map((locale) => ({
    locale,
    fullName: `name-${locale}`,
    headline: `headline-${locale}`,
    bio: `bio-${locale}`,
    location: `location-${locale}`,
  })),
});

describe('Portfolio API', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let http: ReturnType<typeof request>;
  let token: string;

  // Each login comes from its own address, so these tests never hit the login limit of five
  // attempts per 15 minutes, which is keyed on the client address plus email.
  let loginCount = 0;
  const loginAs = (body: object) =>
    http
      .post(`${API}/auth/login`)
      .set('X-Forwarded-For', `10.0.0.${++loginCount}`)
      .send(body);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    http = request(app.getHttpServer());
    prisma = app.get(PrismaService);

    await prisma.$transaction([
      prisma.contactMessage.deleteMany(),
      prisma.project.deleteMany(),
      prisma.tag.deleteMany(),
      prisma.category.deleteMany(),
      prisma.profile.deleteMany(),
      prisma.user.deleteMany(),
    ]);
    await prisma.user.create({
      data: { email: ADMIN.email, passwordHash: await bcrypt.hash(ADMIN.password, 4) },
    });

    const login = await loginAs(ADMIN).expect(200);
    token = login.body.accessToken;
  });

  afterAll(async () => {
    await app.close();
  });

  const admin = () => ({ Authorization: `Bearer ${token}` });

  describe('auth', () => {
    it('rejects admin routes without a token, with the standard error shape', async () => {
      const res = await http.get(`${API}/admin/profile`).expect(401);
      expect(res.body).toMatchObject({ status: 401, code: 'UNAUTHENTICATED' });
    });

    it('rejects a token signed with another secret', async () => {
      const forged =
        'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ4In0.c2lnbmF0dXJlLXRoYXQtZG9lcy1ub3QtbWF0Y2g';
      await http.get(`${API}/admin/profile`).set('Authorization', `Bearer ${forged}`).expect(401);
    });

    it('answers a wrong password and an unknown email identically', async () => {
      const wrong = await loginAs({ email: ADMIN.email, password: 'wrong-password' }).expect(401);
      const unknown = await loginAs({
        email: 'nobody@example.com',
        password: 'wrong-password',
      }).expect(401);
      expect(wrong.body.detail).toBe(unknown.body.detail);
      await prisma.user.updateMany({ data: { failedLoginCount: 0, lockedUntil: null } });
    });

    it('rotates the refresh token and ends every session when an old one is replayed', async () => {
      const login = await loginAs(ADMIN).expect(200);
      const first = login.headers['set-cookie'][0].split(';')[0];
      expect(login.headers['set-cookie'][0]).toMatch(/HttpOnly/);
      expect(login.headers['set-cookie'][0]).toMatch(/SameSite=Strict/);

      const rotated = await http.post(`${API}/auth/refresh`).set('Cookie', first).expect(200);
      const second = rotated.headers['set-cookie'][0].split(';')[0];
      expect(second).not.toBe(first);

      // Replaying the first token long after its rotation is treated as theft.
      await prisma.refreshSession.updateMany({
        where: { revokedAt: { not: null } },
        data: { revokedAt: new Date(Date.now() - 60_000) },
      });
      const replay = await http.post(`${API}/auth/refresh`).set('Cookie', first).expect(401);
      expect(replay.headers['set-cookie']?.[0]).toMatch(/^refresh_token=;/);
      await http.post(`${API}/auth/refresh`).set('Cookie', second).expect(401);
    });

    it('refuses a token rotated moments ago without ending the other sessions', async () => {
      // Two tabs refresh with the same cookie; the second one loses the race.
      const login = await loginAs(ADMIN).expect(200);
      const first = login.headers['set-cookie'][0].split(';')[0];
      const rotated = await http.post(`${API}/auth/refresh`).set('Cookie', first).expect(200);
      const second = rotated.headers['set-cookie'][0].split(';')[0];

      const loser = await http.post(`${API}/auth/refresh`).set('Cookie', first).expect(401);
      expect(loser.body).toMatchObject({ status: 401, code: 'UNAUTHENTICATED' });
      // The shared cookie already holds the winner's token, so it is not cleared.
      expect(loser.headers['set-cookie']).toBeUndefined();

      // The winning tab carries on.
      await http.post(`${API}/auth/refresh`).set('Cookie', second).expect(200);
    });

    it('stops accepting a refresh token after logout', async () => {
      const login = await loginAs(ADMIN).expect(200);
      const cookie = login.headers['set-cookie'][0].split(';')[0];
      await http.post(`${API}/auth/logout`).set('Cookie', cookie).expect(204);
      await http.post(`${API}/auth/refresh`).set('Cookie', cookie).expect(401);
    });

    it('revokes access as soon as the user is gone, even with an unexpired token', async () => {
      const temp = { email: 'temp@example.com', password: 'temp-password-123' };
      const user = await prisma.user.create({
        data: { email: temp.email, passwordHash: await bcrypt.hash(temp.password, 4) },
      });
      const login = await loginAs(temp).expect(200);
      await prisma.user.delete({ where: { id: user.id } });
      await http
        .get(`${API}/auth/me`)
        .set('Authorization', `Bearer ${login.body.accessToken}`)
        .expect(401);
    });
  });

  describe('profile card', () => {
    it('answers 404 before a profile exists', async () => {
      await http.get(`${API}/profile`).expect(404);
    });

    it('requires the uz translation', async () => {
      const res = await http
        .put(`${API}/admin/profile`)
        .set(admin())
        .send(profileBody(['ru', 'en']))
        .expect(422);
      expect(res.body.code).toBe('VALIDATION_FAILED');
    });

    it('refuses fields that are not part of the profile', async () => {
      await http
        .put(`${API}/admin/profile`)
        .set(admin())
        .send({ ...profileBody(['uz']), role: 'ADMIN' })
        .expect(422);
    });

    it('refuses a javascript: link', async () => {
      const body = profileBody(['uz']);
      body.links = [{ kind: 'WEBSITE', url: 'javascript:alert(1)' }];
      await http.put(`${API}/admin/profile`).set(admin()).send(body).expect(422);
    });

    it('serves each language and falls back to uz for a missing one', async () => {
      await http.put(`${API}/admin/profile`).set(admin()).send(profileBody(['uz', 'ru'])).expect(200);

      const ru = await http.get(`${API}/profile?lang=ru`).expect(200);
      expect(ru.body).toMatchObject({ locale: 'ru', fullName: 'name-ru' });
      expect(ru.headers['cache-control']).toContain('public');

      const en = await http.get(`${API}/profile?lang=en`).expect(200);
      expect(en.body).toMatchObject({
        locale: 'uz',
        fullName: 'name-uz',
        availableLocales: ['uz', 'ru'],
      });

      const byDefault = await http.get(`${API}/profile`).expect(200);
      expect(byDefault.body.locale).toBe('uz');
    });

    it('rejects an unsupported language', async () => {
      await http.get(`${API}/profile?lang=de`).expect(422);
    });

    it('keeps exactly one profile when saved twice', async () => {
      await http.put(`${API}/admin/profile`).set(admin()).send(profileBody(['uz', 'ru', 'en'])).expect(200);
      await http.put(`${API}/admin/profile`).set(admin()).send(profileBody(['uz', 'ru', 'en'])).expect(200);
      expect(await prisma.profile.count()).toBe(1);
      expect(await prisma.profileTranslation.count()).toBe(3);
      expect(await prisma.profileLink.count()).toBe(1);
    });
  });

  describe('projects', () => {
    const project = (slug: string, sortOrder: number) => ({
      slug,
      sortOrder,
      tags: ['NestJS', 'nestjs', 'Next.js'],
      translations: [
        { locale: 'uz', title: `${slug}-uz`, summary: 'qisqa', descriptionMd: '# batafsil' },
        { locale: 'en', title: `${slug}-en`, summary: 'short' },
      ],
    });
    const ids: string[] = [];

    it('hides drafts from the public list and from the slug route', async () => {
      for (const [i, slug] of ['alpha', 'beta', 'gamma'].entries()) {
        const res = await http.post(`${API}/admin/projects`).set(admin()).send(project(slug, i)).expect(201);
        ids.push(res.body.id);
        expect(res.body.tags).toHaveLength(2);
      }
      const list = await http.get(`${API}/projects`).expect(200);
      expect(list.body.items).toEqual([]);
      await http.get(`${API}/projects/alpha`).expect(404);
    });

    it('lists published projects page by page in sort order', async () => {
      for (const id of ids) {
        await http.post(`${API}/admin/projects/${id}/publish`).set(admin()).expect(200);
      }
      const first = await http.get(`${API}/projects?limit=2&lang=en`).expect(200);
      expect(first.body.items.map((p: { title: string }) => p.title)).toEqual(['alpha-en', 'beta-en']);
      expect(first.body.nextCursor).toBeTruthy();

      const second = await http
        .get(`${API}/projects?limit=2&lang=en&cursor=${first.body.nextCursor}`)
        .expect(200);
      expect(second.body.items.map((p: { title: string }) => p.title)).toEqual(['gamma-en']);
      expect(second.body.nextCursor).toBeNull();
    });

    it('filters by tag and returns the description only on the detail route', async () => {
      const byTag = await http.get(`${API}/projects?tag=next-js`).expect(200);
      expect(byTag.body.items).toHaveLength(3);
      expect(byTag.body.items[0].descriptionMd).toBeUndefined();

      const detail = await http.get(`${API}/projects/alpha?lang=ru`).expect(200);
      expect(detail.body).toMatchObject({ locale: 'uz', title: 'alpha-uz', descriptionMd: '# batafsil' });
    });

    it('answers 409 for a slug that is already taken', async () => {
      const res = await http.post(`${API}/admin/projects`).set(admin()).send(project('alpha', 9)).expect(409);
      expect(res.body.code).toBe('CONFLICT');
    });

    it('rejects a page size above the maximum', async () => {
      await http.get(`${API}/projects?limit=500`).expect(422);
    });
  });

  describe('experiences', () => {
    const experience = (overrides: object) => ({
      sortOrder: 0,
      isCompleted: false,
      tags: ['React'],
      translations: [{ locale: 'uz', title: 'Kurs', summary: 'Qisqa' }],
      ...overrides,
    });

    it('accepts an undated entry and a finished one without an end date', async () => {
      await prisma.experience.deleteMany();
      const undated = await http
        .post(`${API}/admin/experiences`)
        .set(admin())
        .send(experience({ sortOrder: 0 }))
        .expect(201);
      const finished = await http
        .post(`${API}/admin/experiences`)
        .set(admin())
        .send(experience({ sortOrder: 1, startedAt: '2023-09-01', isCompleted: true }))
        .expect(201);
      for (const id of [undated.body.id, finished.body.id]) {
        await http.post(`${API}/admin/experiences/${id}/publish`).set(admin()).expect(200);
      }

      const list = await http.get(`${API}/experiences`).expect(200);
      expect(list.body).toMatchObject([
        { startedAt: null, endedAt: null, isCompleted: false },
        { startedAt: '2023-09-01', endedAt: null, isCompleted: true },
      ]);
    });

    it('rejects impossible dates', async () => {
      const send = (overrides: object) =>
        http.post(`${API}/admin/experiences`).set(admin()).send(experience(overrides));
      await send({ startedAt: '2024-02-31' }).expect(422);
      await send({ startedAt: '2024-05-01', endedAt: '2024-01-01', isCompleted: true }).expect(422);
      await send({ endedAt: '2024-01-01', isCompleted: true }).expect(422);
    });
  });

  describe('contact', () => {
    const message = () => ({
      id: randomUUID(),
      name: 'Ali Valiyev',
      email: 'ali@example.com',
      message: 'Salom, loyiha boʻyicha gaplashsak.',
    });

    it('stores a message once even when the same submit is sent twice', async () => {
      const body = message();
      await http.post(`${API}/contact`).send(body).expect(202);
      await http.post(`${API}/contact`).send(body).expect(202);
      expect(await prisma.contactMessage.count({ where: { id: body.id } })).toBe(1);
      // Telegram is not configured in the e2e environment, so it is never going to be sent.
      const stored = await prisma.contactMessage.findUniqueOrThrow({ where: { id: body.id } });
      expect(stored).toMatchObject({ telegramStatus: 'SKIPPED', telegramAttempts: 0 });
    });

    it('accepts but does not store a submission that fills the hidden field', async () => {
      const body = { ...message(), website: 'https://spam.example' };
      await http.post(`${API}/contact`).send(body).expect(202);
      expect(await prisma.contactMessage.count({ where: { id: body.id } })).toBe(0);
    });

    it('rejects an invalid email with field-level errors', async () => {
      const res = await http
        .post(`${API}/contact`)
        .send({ ...message(), email: 'not-an-email' })
        .expect(422);
      expect(res.body.errors.join(' ')).toContain('email');
    });

    it('limits one address to five submissions an hour', async () => {
      // The four requests above already counted against the limit.
      await http.post(`${API}/contact`).send(message()).expect(202);
      const res = await http.post(`${API}/contact`).send(message()).expect(429);
      expect(res.body.code).toBe('RATE_LIMITED');
    });

    it('lets only the admin read messages', async () => {
      await http.get(`${API}/admin/messages`).expect(401);
      const res = await http.get(`${API}/admin/messages`).set(admin()).expect(200);
      expect(res.body.items.length).toBeGreaterThan(0);
      // The delivery status is passed through as stored.
      for (const item of res.body.items) expect(item.telegramStatus).toBe('SKIPPED');
    });

    it('documents every delivery status, SKIPPED included', () => {
      const doc = SwaggerModule.createDocument(app, new DocumentBuilder().build());
      const schemas = doc.components?.schemas as Record<string, { enum?: string[] }>;
      expect(schemas.DeliveryStatus.enum).toEqual(['PENDING', 'SENT', 'FAILED', 'SKIPPED']);
    });

    it('counts unread messages for the admin only, and a read one drops out', async () => {
      await http.get(`${API}/admin/messages/unread-count`).expect(401);
      const before = await http.get(`${API}/admin/messages/unread-count`).set(admin()).expect(200);
      const list = await http.get(`${API}/admin/messages`).set(admin()).expect(200);
      const unread = list.body.items.filter((m: { readAt: string | null }) => !m.readAt);
      expect(before.body.count).toBeGreaterThanOrEqual(unread.length);
      expect(unread.length).toBeGreaterThan(0);

      await http.post(`${API}/admin/messages/${unread[0].id}/read`).set(admin()).expect(200);
      const after = await http.get(`${API}/admin/messages/unread-count`).set(admin()).expect(200);
      expect(after.body.count).toBe(before.body.count - 1);
    });
  });

  describe('health', () => {
    it('reports ready when the database answers', async () => {
      const res = await http.get(`${API}/health/ready`).expect(200);
      expect(res.body).toEqual({ status: 'ok', db: 'up' });
    });
  });
});
