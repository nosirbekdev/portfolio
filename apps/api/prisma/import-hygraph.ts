import { Locale, PrismaClient, PublishStatus } from '@prisma/client';
import { slugify } from '../src/common/i18n';
import { htmlToMarkdown, paragraphTexts } from '../src/common/html-to-markdown';
import { connectTags } from '../src/common/tags';
import { isLinkTarget } from '../src/common/validators';
import { SLUG_PATTERN } from '../src/projects/projects.dto';

/**
 * One-off import of the old Hygraph content.
 *
 *   yarn workspace api import:hygraph --dry-run   show what would be created
 *   yarn workspace api import:hygraph             create it
 *
 * Only creates what is missing (projects by slug, experiences by their Hygraph id,
 * categories by slug), so it can be re-run and never overwrites edits made since.
 * The old content has one language; it is imported as the uz translation.
 *
 * RE-RUNNING AFTER DELETES: nothing records that an item was imported and later deleted
 * in the admin panel, so a re-run creates every deleted item again (published). Run it
 * once; after that, re-run only with --dry-run to compare, or delete the unwanted items
 * again afterwards. The same holds for a project whose slug was changed in the admin panel.
 *
 * Values are checked against the same limits as the admin API: items that cannot be
 * stored as they are (bad slug, empty title or summary) are skipped with a warning,
 * over-long texts are shortened with a warning, and links IsLinkTarget would refuse are
 * left out with a warning. Hygraph category labels of the seeded categories ("FrontEnd")
 * are mapped onto the seeded slugs ("front-end") instead of creating look-alikes.
 */
const PAGE_SIZE = 100;
// Limits of the admin DTOs (projects.dto.ts, experiences.module.ts, categories.module.ts).
const LIMITS = { slug: 120, title: 160, summary: 1000, description: 20_000, label: 80, tag: 60 };

const BLOGS = `query ($first: Int!, $skip: Int!) {
  items: blogs(first: $first, skip: $skip, orderBy: createdAt_ASC) {
    slug title expect url githubUrl createdAt
    category { label }
    badge { html } tags { html } description { html }
    image { url }
  }
}`;
const ABOUTS = `query ($first: Int!, $skip: Int!) {
  items: abouts(first: $first, skip: $skip, orderBy: createdAt_ASC) {
    id title expect start stoped url
    badge { html } image { url } certificate { url }
  }
}`;
const AUTHOR = `query { items: authors(first: 1) { avatar { url } } }`;

// Hygraph labels for the categories prisma/seed.ts creates, keyed by the label lowercased
// with everything but letters and digits removed ("FrontEnd", "Front-end" -> "frontend").
// Without this, "FrontEnd" became a second, untranslated "frontend" next to "front-end".
const SEEDED_CATEGORY_SLUGS: Record<string, string> = {
  frontend: 'front-end',
  backend: 'back-end',
  fullstack: 'full-stack',
  ai: 'artificial-intelligence',
  artificialintelligence: 'artificial-intelligence',
};

function categorySlugFor(label: string): string {
  const key = label.toLowerCase().replace(/[^a-z0-9]/g, '');
  return SEEDED_CATEGORY_SLUGS[key] ?? slugify(label).slice(0, LIMITS.label).replace(/-+$/, '');
}

interface Blog {
  slug: string;
  title: string;
  expect: string | null;
  url: string | null;
  githubUrl: string | null;
  createdAt: string;
  category: { label: string } | null;
  badge: { html: string } | null;
  tags: { html: string } | null;
  description: { html: string } | null;
  image: { url: string } | null;
}

interface About {
  id: string;
  title: string;
  expect: string | null;
  start: string | null;
  stoped: string | null;
  url: string | null;
  badge: { html: string } | null;
  image: { url: string } | null;
  certificate: { url: string } | null;
}

interface Author {
  avatar: { url: string } | null;
}

const prisma = new PrismaClient();
const dryRun = process.argv.includes('--dry-run');

async function query<T>(text: string, variables: Record<string, number> = {}): Promise<T[]> {
  const endpoint = process.env.HYGRAPH_ENDPOINT;
  if (!endpoint) throw new Error('HYGRAPH_ENDPOINT is not set');

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ query: text, variables }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Hygraph answered ${res.status}`);
  const body = (await res.json()) as { data?: { items: T[] }; errors?: { message: string }[] };
  if (body.errors?.length || !body.data) {
    throw new Error(`Hygraph query failed: ${body.errors?.map((e) => e.message).join('; ')}`);
  }
  return body.data.items;
}

/** Every item of a collection, page by page, so more than one page is never cut off. */
async function queryAll<T>(text: string): Promise<T[]> {
  const all: T[] = [];
  for (let skip = 0; ; skip += PAGE_SIZE) {
    const page = await query<T>(text, { first: PAGE_SIZE, skip });
    all.push(...page);
    if (page.length < PAGE_SIZE) return all;
  }
}

/** The old CMS stored dates as free text; only a real YYYY-MM-DD becomes a date. */
function toDate(value: string | null): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function warn(message: string): void {
  console.warn(`warning: ${message}`);
}

/** Trimmed text within `max` characters; a longer one is cut with an ellipsis and a warning. */
function clamp(value: string | null | undefined, max: number, what: string): string {
  const text = (value ?? '').trim();
  if (text.length <= max) return text;
  warn(`${what} is ${text.length} characters, shortened to ${max}`);
  return `${text.slice(0, max - 1).trimEnd()}…`;
}

/**
 * A URL the admin API would accept (same rule as IsLinkTarget), or null with a warning, so
 * an imported item never carries a link that an edit in the admin panel would then refuse.
 */
function link(value: string | null | undefined, what: string): string | null {
  const url = value?.trim();
  if (!url) return null;
  if (isLinkTarget(url)) return url;
  warn(`${what} "${url.slice(0, 60)}" is not an http(s) URL or a "/" path, skipped`);
  return null;
}

function tagNames(owner: string, ...fields: ({ html: string } | null)[]): string[] {
  return fields
    .flatMap((field) => paragraphTexts(field?.html ?? ''))
    .filter((name) => {
      if (!slugify(name)) return false;
      if (name.length > LIMITS.tag) {
        warn(`${owner}: tag "${name.slice(0, 30)}…" is longer than ${LIMITS.tag}, skipped`);
        return false;
      }
      return true;
    });
}

async function main() {
  // Everything is read before anything is written: a failed fetch changes nothing.
  const blogs = await queryAll<Blog>(BLOGS);
  const abouts = await queryAll<About>(ABOUTS);
  const authors = await query<Author>(AUTHOR);
  const counts = { categories: 0, projects: 0, experiences: 0, skipped: 0, invalid: 0, avatar: 0 };

  // Category slug by label; a label with no usable slug leaves its projects uncategorised.
  const categorySlugs = new Map<string, string>();
  const labels = [...new Set(blogs.map((b) => b.category?.label?.trim()).filter(Boolean))] as string[];
  for (const label of labels) {
    const slug = categorySlugFor(label);
    if (!slug) {
      warn(`category "${label}" has no usable slug, its projects get no category`);
      continue;
    }
    categorySlugs.set(label, slug);
    if (await prisma.category.findUnique({ where: { slug } })) continue;
    counts.categories += 1;
    if (dryRun) continue;
    await prisma.category.create({
      data: {
        slug,
        sortOrder: 100,
        translations: {
          create: [{ locale: Locale.uz, label: clamp(label, LIMITS.label, `category "${slug}"`) }],
        },
      },
    });
  }

  for (const [index, blog] of blogs.entries()) {
    const slug = (blog.slug ?? '').trim();
    if (!SLUG_PATTERN.test(slug) || slug.length > LIMITS.slug) {
      warn(`project "${slug}": not a valid slug (lowercase letters, digits, dashes), skipped`);
      counts.invalid += 1;
      continue;
    }
    const title = clamp(blog.title, LIMITS.title, `project "${slug}" title`);
    const summary = clamp(blog.expect, LIMITS.summary, `project "${slug}" summary`);
    if (!title || !summary) {
      warn(`project "${slug}": empty ${title ? 'summary' : 'title'}, skipped`);
      counts.invalid += 1;
      continue;
    }
    if (await prisma.project.findUnique({ where: { slug } })) {
      counts.skipped += 1;
      continue;
    }
    counts.projects += 1;
    if (dryRun) continue;

    const categorySlug = blog.category ? categorySlugs.get(blog.category.label.trim()) : undefined;
    await prisma.project.create({
      data: {
        slug,
        imageUrl: link(blog.image?.url, `project "${slug}" image`),
        url: link(blog.url, `project "${slug}" url`),
        githubUrl: link(blog.githubUrl, `project "${slug}" githubUrl`),
        status: PublishStatus.PUBLISHED,
        publishedAt: new Date(blog.createdAt),
        // Newest first.
        sortOrder: blogs.length - index,
        category: categorySlug ? { connect: { slug: categorySlug } } : undefined,
        tags: { connectOrCreate: connectTags(tagNames(`project "${slug}"`, blog.badge, blog.tags)) },
        translations: {
          create: [
            {
              locale: Locale.uz,
              title,
              summary,
              descriptionMd: clamp(
                htmlToMarkdown(blog.description?.html ?? ''),
                LIMITS.description,
                `project "${slug}" description`,
              ),
            },
          ],
        },
      },
    });
  }

  for (const [index, about] of abouts.entries()) {
    const title = clamp(about.title, LIMITS.title, `experience ${about.id} title`);
    const summary = clamp(about.expect, LIMITS.summary, `experience ${about.id} summary`);
    if (!title || !summary) {
      warn(`experience ${about.id} ("${title}"): empty ${title ? 'summary' : 'title'}, skipped`);
      counts.invalid += 1;
      continue;
    }
    if (await prisma.experience.findUnique({ where: { id: about.id } })) {
      counts.skipped += 1;
      continue;
    }
    counts.experiences += 1;
    if (dryRun) continue;
    const startedAt = toDate(about.start);
    const endedAt = toDate(about.stoped);
    await prisma.experience.create({
      data: {
        id: about.id,
        imageUrl: link(about.image?.url, `experience ${about.id} image`),
        certificateUrl: link(about.certificate?.url, `experience ${about.id} certificate`),
        url: link(about.url, `experience ${about.id} url`),
        startedAt,
        // The admin API refuses an end without a start or before it; such an end is dropped.
        endedAt: endedAt && startedAt && endedAt >= startedAt ? endedAt : null,
        // The old "stoped" field held text such as "Yakunlangan..." rather than a date.
        isCompleted: Boolean(about.stoped),
        status: PublishStatus.PUBLISHED,
        sortOrder: index,
        tags: { connectOrCreate: connectTags(tagNames(`experience ${about.id}`, about.badge)) },
        translations: { create: [{ locale: Locale.uz, title, summary }] },
      },
    });
  }

  const avatarUrl = link(authors[0]?.avatar?.url, 'author avatar');
  if (avatarUrl) {
    const profile = await prisma.profile.findUnique({ where: { slug: 'main' } });
    if (profile && !profile.avatarUrl) {
      counts.avatar = 1;
      if (!dryRun) await prisma.profile.update({ where: { id: profile.id }, data: { avatarUrl } });
    }
  }

  console.log(dryRun ? 'Dry run, nothing written. Would create:' : 'Created:', counts);
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
