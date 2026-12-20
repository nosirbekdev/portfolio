import { UnprocessableEntityException } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import { slugify } from './i18n';

/**
 * Turns tag names from a request ("Next.js", "NestJS") into a Prisma connectOrCreate list.
 * Tags are created on first use. Repeats differing only in case or surrounding spaces are one
 * tag; two different names that would share a slug ("Next.js", "Next JS") are refused, since
 * one of them would silently disappear.
 */
export function connectTags(names: string[]) {
  const bySlug = new Map<string, string>();
  for (const name of names) {
    const slug = slugify(name);
    if (!slug) throw new UnprocessableEntityException(`"${name}" is not a usable tag name`);
    const seen = bySlug.get(slug);
    if (seen === undefined) {
      bySlug.set(slug, name.trim());
    } else if (seen.toLowerCase() !== name.trim().toLowerCase()) {
      throw new UnprocessableEntityException(
        `Tags "${seen}" and "${name.trim()}" would both be stored as "${slug}"; keep one`,
      );
    }
  }
  return [...bySlug].map(([slug, name]) => ({ where: { slug }, create: { slug, name } }));
}

/**
 * Runs a write that uses connectTags. connectOrCreate looks a tag up and then inserts it,
 * so two saves that introduce the same new tag at once can both try the insert; the
 * loser fails with a unique violation. By the second try the tag exists and is connected.
 * The nested write is atomic, so the failed try left nothing behind. A conflict that is
 * not about tags (a taken project slug) simply fails again and is reported as before.
 */
export async function withTagRetry<T>(write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      return write();
    }
    throw err;
  }
}

type TagDb = Pick<PrismaClient, 'tag'>;

/** Ids of the tags a project or an experience uses now; read before it changes or goes. */
export async function tagIdsOf(
  db: TagDb,
  owner: { projectId: string } | { experienceId: string },
): Promise<string[]> {
  const rows = await db.tag.findMany({
    where:
      'projectId' in owner
        ? { projects: { some: { id: owner.projectId } } }
        : { experiences: { some: { id: owner.experienceId } } },
    select: { id: true },
  });
  return rows.map((row) => row.id);
}

/**
 * Deletes the given tags unless a project or an experience still uses them. Called in the
 * transaction that took them off a record (tags replaced, record deleted), so a tag never
 * outlives its last use and the public tag filters list no dead entries. The check and the
 * delete are one statement.
 */
export async function deleteUnusedTags(db: TagDb, ids: string[]): Promise<number> {
  if (ids.length === 0) return 0;
  const { count } = await db.tag.deleteMany({
    where: { id: { in: ids }, projects: { none: {} }, experiences: { none: {} } },
  });
  return count;
}
