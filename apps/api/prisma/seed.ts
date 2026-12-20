import { LinkKind, Locale, PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { ADMIN_PASSWORD_HASH_COST, adminPasswordProblem } from '../src/auth/admin-password';

const prisma = new PrismaClient();

/**
 * Safe to run repeatedly: the admin user is upserted by email and content is only
 * created when it is missing, so edits made through the API are never overwritten.
 * Changing an existing admin's password also signs out every session of that user.
 */
async function main() {
  const email = process.env.ADMIN_EMAIL?.toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) throw new Error('ADMIN_EMAIL and ADMIN_PASSWORD must be set');
  const problem = adminPasswordProblem(password);
  if (problem) throw new Error(`ADMIN_PASSWORD ${problem}`);

  const existing = await prisma.user.findUnique({ where: { email } });
  if (!existing) {
    const passwordHash = await bcrypt.hash(password, ADMIN_PASSWORD_HASH_COST);
    await prisma.user.create({ data: { email, passwordHash } });
  } else if (await bcrypt.compare(password, existing.passwordHash)) {
    await prisma.user.update({
      where: { id: existing.id },
      data: { failedLoginCount: 0, lockedUntil: null },
    });
  } else {
    // A new password ends every session signed in with the old one.
    const passwordHash = await bcrypt.hash(password, ADMIN_PASSWORD_HASH_COST);
    await prisma.$transaction([
      prisma.user.update({
        where: { id: existing.id },
        data: { passwordHash, failedLoginCount: 0, lockedUntil: null },
      }),
      prisma.refreshSession.updateMany({
        where: { userId: existing.id, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
    console.log('Admin password changed; all of its sessions were signed out.');
  }

  const profile = await prisma.profile.findUnique({ where: { slug: 'main' } });
  if (!profile) {
    await prisma.profile.create({
      data: {
        slug: 'main',
        email: 'nosirbekdev@gmail.com',
        careerStartYear: 2023,
        openToWork: true,
        skills: ['React', 'Next.js', 'TypeScript', 'NestJS', 'PostgreSQL'],
        translations: {
          create: [
            {
              locale: Locale.uz,
              fullName: 'Nosirbek Ismoilov',
              headline: 'Full-stack dasturchi',
              bio: 'React va Next.js bilan veb ilovalar quraman, server tomonini NestJS va PostgreSQL bilan yozaman.',
              location: 'Oʻzbekiston',
              resumeUrl: '/resume.pdf',
            },
            {
              locale: Locale.ru,
              fullName: 'Носирбек Исмоилов',
              headline: 'Full-stack разработчик',
              bio: 'Делаю веб-приложения на React и Next.js, серверную часть пишу на NestJS и PostgreSQL.',
              location: 'Узбекистан',
              resumeUrl: '/ResumeRus.pdf',
            },
            {
              locale: Locale.en,
              fullName: 'Nosirbek Ismoilov',
              headline: 'Full-stack developer',
              bio: 'I build web apps with React and Next.js, and write the server side with NestJS and PostgreSQL.',
              location: 'Uzbekistan',
              resumeUrl: '/resume.pdf',
            },
          ],
        },
        links: {
          create: [
            { kind: LinkKind.GITHUB, url: 'https://github.com/nosirbekdev', sortOrder: 0 },
            { kind: LinkKind.EMAIL, url: 'mailto:nosirbekdev@gmail.com', sortOrder: 1 },
          ],
        },
      },
    });
  }

  const categories = [
    { slug: 'front-end', uz: 'Front End', ru: 'Фронтенд', en: 'Front End' },
    { slug: 'back-end', uz: 'Back End', ru: 'Бэкенд', en: 'Back End' },
    { slug: 'full-stack', uz: 'Full Stack', ru: 'Фулстек', en: 'Full Stack' },
    {
      slug: 'artificial-intelligence',
      uz: 'Sunʼiy intellekt',
      ru: 'Искусственный интеллект',
      en: 'Artificial Intelligence',
    },
  ];
  for (const [index, c] of categories.entries()) {
    await prisma.category.upsert({
      where: { slug: c.slug },
      update: {},
      create: {
        slug: c.slug,
        sortOrder: index,
        translations: {
          create: [
            { locale: Locale.uz, label: c.uz },
            { locale: Locale.ru, label: c.ru },
            { locale: Locale.en, label: c.en },
          ],
        },
      },
    });
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
