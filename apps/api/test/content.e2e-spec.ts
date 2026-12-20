import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcryptjs';
import { randomUUID } from 'crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/bootstrap';
import { PrismaService } from '../src/prisma/prisma.service';
import { UploadsService } from '../src/uploads/uploads.module';

/**
 * Content reliability: image reads, upload clean-up, keyset pages and tag creation races.
 * Uses the same "e2e" schema as app.e2e-spec.ts and resets the tables it touches.
 */
const ADMIN = { email: 'e2e-content@example.com', password: 'e2e-password-123' };
const API = '/api/v1';
// A valid 1x1 PNG; the upload endpoint checks the file's first bytes.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

describe('Content API', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let http: ReturnType<typeof request>;
  let token: string;

  // Every group of requests comes from its own address, so the 120-per-minute global
  // limit (keyed on the client address) is only reached where a test means to reach it.
  let addressCount = 0;
  const newAddress = () => `10.1.0.${++addressCount}`;
  let adminAddress = newAddress();
  const admin = () => ({ Authorization: `Bearer ${token}`, 'X-Forwarded-For': adminAddress });

  const upload = async (): Promise<string> => {
    const res = await http
      .post(`${API}/admin/uploads`)
      .set(admin())
      .attach('file', PNG, { filename: 'pixel.png', contentType: 'image/png' })
      .expect(201);
    return res.body.id;
  };
  const uploadExists = async (id: string) => (await prisma.upload.count({ where: { id } })) === 1;

  const project = (slug: string, overrides: object = {}) => ({
    slug,
    sortOrder: 0,
    tags: [],
    translations: [{ locale: 'uz', title: slug, summary: 'qisqa' }],
    ...overrides,
  });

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
      prisma.experience.deleteMany(),
      prisma.tag.deleteMany(),
      prisma.category.deleteMany(),
      prisma.profile.deleteMany(),
      prisma.upload.deleteMany(),
      prisma.user.deleteMany({ where: { email: ADMIN.email } }),
    ]);
    await prisma.user.create({
      data: { email: ADMIN.email, passwordHash: await bcrypt.hash(ADMIN.password, 4) },
    });

    const login = await http
      .post(`${API}/auth/login`)
      .set('X-Forwarded-For', newAddress())
      .send(ADMIN)
      .expect(200);
    token = login.body.accessToken;
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    adminAddress = newAddress();
  });

  describe('image reads', () => {
    it('serves an upload many times from one address without a rate limit', async () => {
      const id = await upload();
      const address = newAddress();
      const statuses: number[] = [];
      // Above the global 120 per minute, in parallel batches like a page full of images.
      for (let batch = 0; batch < 13; batch += 1) {
        const responses = await Promise.all(
          Array.from({ length: 10 }, () =>
            http.get(`${API}/uploads/${id}`).set('X-Forwarded-For', address),
          ),
        );
        statuses.push(...responses.map((r) => r.status));
      }
      expect(statuses).toHaveLength(130);
      expect(statuses.every((status) => status === 200)).toBe(true);

      const one = await http.get(`${API}/uploads/${id}`).set('X-Forwarded-For', address).expect(200);
      expect(one.headers['content-type']).toBe('image/png');
      expect(Buffer.compare(one.body as Buffer, PNG)).toBe(0);
    });

    it('sandboxes every file and caches images for good, PDFs for an hour', async () => {
      const image = await http.get(`${API}/uploads/${await upload()}`).expect(200);
      expect(image.headers['content-security-policy']).toBe('sandbox');
      expect(image.headers['cache-control']).toBe('public, max-age=31536000, immutable');

      const stored = await http
        .post(`${API}/admin/uploads`)
        .set(admin())
        .attach('file', Buffer.from('%PDF-1.4\n%%EOF\n'), {
          filename: 'resume.pdf',
          contentType: 'application/pdf',
        })
        .expect(201);
      const pdf = await http.get(`${API}/uploads/${stored.body.id}`).expect(200);
      expect(pdf.headers['content-type']).toBe('application/pdf');
      expect(pdf.headers['content-security-policy']).toBe('sandbox');
      expect(pdf.headers['cache-control']).toBe('public, max-age=3600');
    });
  });

  describe('orphaned uploads', () => {
    it('deletes the old image when a project image is replaced, and the last one with the project', async () => {
      const first = await upload();
      const created = await http
        .post(`${API}/admin/projects`)
        .set(admin())
        .send(project('orphan-a', { imageUrl: `/api/media/${first}` }))
        .expect(201);

      const second = await upload();
      await http
        .put(`${API}/admin/projects/${created.body.id}`)
        .set(admin())
        .send(project('orphan-a', { imageUrl: `/api/media/${second}` }))
        .expect(200);
      expect(await uploadExists(first)).toBe(false);
      expect(await uploadExists(second)).toBe(true);

      // Saving again with the same image keeps it.
      await http
        .put(`${API}/admin/projects/${created.body.id}`)
        .set(admin())
        .send(project('orphan-a', { imageUrl: `/api/media/${second}` }))
        .expect(200);
      expect(await uploadExists(second)).toBe(true);

      await http.delete(`${API}/admin/projects/${created.body.id}`).set(admin()).expect(204);
      expect(await uploadExists(second)).toBe(false);
    });

    it('keeps a file that another record still uses', async () => {
      const shared = await upload();
      const a = await http
        .post(`${API}/admin/projects`)
        .set(admin())
        .send(project('shared-a', { imageUrl: `/api/media/${shared}` }))
        .expect(201);
      await http
        .post(`${API}/admin/projects`)
        .set(admin())
        .send(
          project('shared-b', {
            translations: [
              { locale: 'uz', title: 'b', summary: 'b', descriptionMd: `![x](/api/media/${shared})` },
            ],
          }),
        )
        .expect(201);

      await http.delete(`${API}/admin/projects/${a.body.id}`).set(admin()).expect(204);
      expect(await uploadExists(shared)).toBe(true);
    });

    it('sweeps old uploads that nothing uses and leaves used and recent ones', async () => {
      const used = await upload();
      const unused = await upload();
      const recent = await upload();
      await http
        .post(`${API}/admin/projects`)
        .set(admin())
        .send(project('sweep-used', { imageUrl: `/api/media/${used}` }))
        .expect(201);
      const dayAgo = new Date(Date.now() - 25 * 60 * 60 * 1000);
      await prisma.upload.updateMany({ where: { id: { in: [used, unused] } }, data: { createdAt: dayAgo } });

      await app.get(UploadsService).sweep();
      expect(await uploadExists(used)).toBe(true);
      expect(await uploadExists(unused)).toBe(false);
      expect(await uploadExists(recent)).toBe(true);
    });
  });

  describe('keyset pagination', () => {
    it('continues the message list after the cursor row was deleted', async () => {
      await prisma.contactMessage.deleteMany();
      const base = Date.now();
      const ids = Array.from({ length: 6 }, () => randomUUID()).sort();
      // Two messages share a timestamp, so the id tie-break is exercised too.
      const times = [0, 1, 2, 2, 3, 4].map((minutes) => new Date(base - minutes * 60_000));
      await prisma.contactMessage.createMany({
        data: ids.map((id, i) => ({
          id,
          name: `n${i}`,
          email: 'a@example.com',
          message: `message ${i}`,
          createdAt: times[i],
        })),
      });

      const first = await http.get(`${API}/admin/messages?limit=3`).set(admin()).expect(200);
      expect(first.body.items.map((m: { id: string }) => m.id)).toEqual(ids.slice(0, 3));

      // The cursor row goes before the next page is asked for.
      await http.delete(`${API}/admin/messages/${ids[2]}`).set(admin()).expect(204);

      const second = await http
        .get(`${API}/admin/messages?limit=3&cursor=${encodeURIComponent(first.body.nextCursor)}`)
        .set(admin())
        .expect(200);
      expect(second.body.items.map((m: { id: string }) => m.id)).toEqual(ids.slice(3, 6));
      expect(second.body.nextCursor).toBeNull();
    });

    it('continues the public project list after the cursor project was unpublished', async () => {
      await prisma.project.deleteMany();
      const ids: string[] = [];
      for (const [i, slug] of ['page-a', 'page-b', 'page-c', 'page-d', 'page-e'].entries()) {
        const res = await http
          .post(`${API}/admin/projects`)
          .set(admin())
          .send(project(slug, { sortOrder: i }))
          .expect(201);
        await http.post(`${API}/admin/projects/${res.body.id}/publish`).set(admin()).expect(200);
        ids.push(res.body.id);
      }

      const first = await http.get(`${API}/projects?limit=2`).expect(200);
      expect(first.body.items.map((p: { slug: string }) => p.slug)).toEqual(['page-a', 'page-b']);

      await http.post(`${API}/admin/projects/${ids[1]}/unpublish`).set(admin()).expect(200);

      const second = await http
        .get(`${API}/projects?limit=2&cursor=${encodeURIComponent(first.body.nextCursor)}`)
        .expect(200);
      expect(second.body.items.map((p: { slug: string }) => p.slug)).toEqual(['page-c', 'page-d']);

      const third = await http
        .get(`${API}/projects?limit=2&cursor=${encodeURIComponent(second.body.nextCursor)}`)
        .expect(200);
      expect(third.body.items.map((p: { slug: string }) => p.slug)).toEqual(['page-e']);
      expect(third.body.nextCursor).toBeNull();
    });

    it('answers 400 for a cursor it did not make', async () => {
      const wrongShape = Buffer.from(JSON.stringify({ s: 'x', i: 1 })).toString('base64url');
      for (const cursor of ['not-a-cursor', wrongShape, randomUUID()]) {
        const projects = await http.get(`${API}/projects?cursor=${cursor}`).expect(400);
        expect(projects.body.code).toBe('BAD_REQUEST');
        await http.get(`${API}/admin/messages?cursor=${cursor}`).set(admin()).expect(400);
      }
    });

    // Well-formed JSON whose values the database would refuse: these must not become 500s.
    const encode = (keys: object) => Buffer.from(JSON.stringify(keys)).toString('base64url');
    const cuid = `c${'a'.repeat(24)}`;

    it.each([
      ['a sort order beyond INT4', { s: 9_999_999_999, i: cuid }],
      ['a sort order below INT4', { s: -(2 ** 31) - 1, i: cuid }],
      ['a fractional sort order', { s: 1.5, i: cuid }],
      ['an id that is not a cuid', { s: 0, i: 'not-a-project-id' }],
    ])('answers 400 for a project cursor with %s', async (_name, keys) => {
      const res = await http.get(`${API}/projects?cursor=${encode(keys)}`).expect(400);
      expect(res.body.code).toBe('BAD_REQUEST');
    });

    it.each([
      ['an id that is not a UUID', { c: new Date().toISOString(), i: 'not-a-uuid' }],
      ['a date that does not exist', { c: '2024-02-30T00:00:00.000Z', i: randomUUID() }],
      ['a date that is not ISO', { c: 'May 1, 2024', i: randomUUID() }],
    ])('answers 400 for a message cursor with %s', async (_name, keys) => {
      const res = await http
        .get(`${API}/admin/messages?cursor=${encode(keys)}`)
        .set(admin())
        .expect(400);
      expect(res.body.code).toBe('BAD_REQUEST');
    });
  });

  describe('value lengths', () => {
    const message = (phone: string) => ({
      id: randomUUID(),
      name: 'Ali Valiyev',
      email: 'ali@example.com',
      message: 'Salom, loyiha haqida gaplashsak.',
      phone,
    });

    it('refuses a phone longer than its 32-character column with 422, not 500', async () => {
      const res = await http
        .post(`${API}/contact`)
        .set('X-Forwarded-For', newAddress())
        .send(message(`+${'1'.repeat(32)}`))
        .expect(422);
      expect(res.body.code).toBe('VALIDATION_FAILED');
    });

    it('accepts a phone of exactly 32 characters', async () => {
      await http
        .post(`${API}/contact`)
        .set('X-Forwarded-For', newAddress())
        .send(message(`+${'1'.repeat(31)}`))
        .expect(202);
    });
  });

  describe('tags', () => {
    it('lets parallel saves introduce the same new tag', async () => {
      for (let round = 0; round < 3; round += 1) {
        const tag = `Race Tag ${round} ${randomUUID().slice(0, 8)}`;
        const responses = await Promise.all(
          [0, 1, 2].map((i) =>
            http
              .post(`${API}/admin/projects`)
              .set(admin())
              .send(project(`race-${round}-${i}`, { tags: [tag, 'Shared'] })),
          ),
        );
        expect(responses.map((r) => r.status)).toEqual([201, 201, 201]);
        for (const res of responses) {
          expect(res.body.tags.map((t: { name: string }) => t.name).sort()).toEqual(
            [tag, 'Shared'].sort(),
          );
        }
      }
    });

    const experience = (tags: string[]) => ({
      sortOrder: 0,
      isCompleted: false,
      tags,
      translations: [{ locale: 'uz', title: 'Kurs', summary: 'Qisqa' }],
    });
    // Fresh names per test, so the rows other tests create cannot keep a tag alive.
    const names = (...labels: string[]) => {
      const run = randomUUID().slice(0, 8);
      return labels.map((label) => `${label} ${run}`);
    };
    const tagsNamed = async (tagNames: string[]) =>
      (await prisma.tag.findMany({ where: { name: { in: tagNames } }, select: { name: true } }))
        .map((t) => t.name)
        .sort();

    it('deletes the tags only a deleted project used and keeps shared ones', async () => {
      const [own, withProject, withExperience] = names('Own', 'Shared project', 'Shared entry');
      const doomed = await http
        .post(`${API}/admin/projects`)
        .set(admin())
        .send(project(`tags-doomed-${own.slice(-8)}`, { tags: [own, withProject, withExperience] }))
        .expect(201);
      await http
        .post(`${API}/admin/projects`)
        .set(admin())
        .send(project(`tags-kept-${own.slice(-8)}`, { tags: [withProject] }))
        .expect(201);
      await http
        .post(`${API}/admin/experiences`)
        .set(admin())
        .send(experience([withExperience]))
        .expect(201);

      await http.delete(`${API}/admin/projects/${doomed.body.id}`).set(admin()).expect(204);
      expect(await tagsNamed([own, withProject, withExperience])).toEqual(
        [withProject, withExperience].sort(),
      );
    });

    it('deletes a tag a project save dropped once nothing else uses it', async () => {
      const [dropped, droppedShared, kept] = names('Dropped', 'Dropped shared', 'Kept');
      const slug = `tags-edit-${dropped.slice(-8)}`;
      const created = await http
        .post(`${API}/admin/projects`)
        .set(admin())
        .send(project(slug, { tags: [dropped, droppedShared, kept] }))
        .expect(201);
      await http
        .post(`${API}/admin/experiences`)
        .set(admin())
        .send(experience([droppedShared]))
        .expect(201);

      const saved = await http
        .put(`${API}/admin/projects/${created.body.id}`)
        .set(admin())
        .send(project(slug, { tags: [kept] }))
        .expect(200);
      expect(saved.body.tags.map((t: { name: string }) => t.name)).toEqual([kept]);
      expect(await tagsNamed([dropped, droppedShared, kept])).toEqual(
        [droppedShared, kept].sort(),
      );
    });

    it('does the same for experiences', async () => {
      const [dropped, own, shared] = names('Entry dropped', 'Entry own', 'Entry shared');
      const entry = await http
        .post(`${API}/admin/experiences`)
        .set(admin())
        .send(experience([dropped, own, shared]))
        .expect(201);
      await http
        .post(`${API}/admin/projects`)
        .set(admin())
        .send(project(`tags-entry-${own.slice(-8)}`, { tags: [shared] }))
        .expect(201);

      await http
        .put(`${API}/admin/experiences/${entry.body.id}`)
        .set(admin())
        .send(experience([own, shared]))
        .expect(200);
      expect(await tagsNamed([dropped, own, shared])).toEqual([own, shared].sort());

      await http.delete(`${API}/admin/experiences/${entry.body.id}`).set(admin()).expect(204);
      expect(await tagsNamed([dropped, own, shared])).toEqual([shared]);
    });
  });
});
