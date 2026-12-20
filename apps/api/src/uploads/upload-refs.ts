import { Logger } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';

const logger = new Logger('UploadRefs');

/**
 * Records point at an upload by address: the admin panel saves "/api/media/<id>", and an
 * address of the API itself ends in "/uploads/<id>". Both forms are recognised.
 */
const UPLOAD_ADDRESS = /(?:\/api\/media\/|\/uploads\/)([a-z0-9]{10,40})(?![a-z0-9])/g;

/** Upload ids mentioned in the given values (URLs or Markdown). */
export function uploadIdsIn(values: (string | null | undefined)[]): string[] {
  const ids = new Set<string>();
  for (const value of values) {
    if (!value) continue;
    for (const match of value.matchAll(UPLOAD_ADDRESS)) ids.add(match[1]);
  }
  return [...ids];
}

/**
 * True when some record still mentions the upload. Every text column that can hold an
 * address or Markdown is searched for the bare id, so any form of address counts. A
 * false match only keeps a file; it can never delete a used one.
 */
const IS_REFERENCED = Prisma.sql`(
  EXISTS (SELECT 1 FROM "Profile" r WHERE strpos(coalesce(r."avatarUrl", ''), u."id") > 0)
  OR EXISTS (SELECT 1 FROM "ProfileTranslation" r
    WHERE strpos(coalesce(r."resumeUrl", ''), u."id") > 0 OR strpos(r."bio", u."id") > 0)
  OR EXISTS (SELECT 1 FROM "ProfileLink" r WHERE strpos(r."url", u."id") > 0)
  OR EXISTS (SELECT 1 FROM "Project" r
    WHERE strpos(coalesce(r."imageUrl", '') || ' ' || coalesce(r."url", '') || ' ' || coalesce(r."githubUrl", ''), u."id") > 0)
  OR EXISTS (SELECT 1 FROM "ProjectTranslation" r
    WHERE strpos(coalesce(r."descriptionMd", '') || ' ' || r."summary", u."id") > 0)
  OR EXISTS (SELECT 1 FROM "Experience" r
    WHERE strpos(coalesce(r."imageUrl", '') || ' ' || coalesce(r."certificateUrl", '') || ' ' || coalesce(r."url", ''), u."id") > 0)
  OR EXISTS (SELECT 1 FROM "ExperienceTranslation" r WHERE strpos(r."summary", u."id") > 0)
)`;

type Db = Pick<PrismaClient, '$executeRaw'>;

/**
 * Deletes the given uploads unless a record still mentions them. Called after a record
 * stopped using them (image replaced, record deleted). The check and the delete are one
 * statement, so a file is never removed while a committed record points at it.
 * Best effort: a failure is logged and the file is left for the periodic sweep.
 */
export async function releaseUploads(db: Db, ids: string[]): Promise<number> {
  if (ids.length === 0) return 0;
  try {
    return await db.$executeRaw`
      DELETE FROM "Upload" u WHERE u."id" = ANY(${ids}::text[]) AND NOT ${IS_REFERENCED}`;
  } catch (err) {
    logger.warn({ err, ids }, 'Releasing uploads failed');
    return 0;
  }
}

/**
 * Deletes uploads that nothing mentions and that are older than `olderThan`. The age
 * leaves time for an upload chosen in the admin panel to be saved with its record.
 */
export function sweepUnreferencedUploads(db: Db, olderThan: Date): Promise<number> {
  return db.$executeRaw`
    DELETE FROM "Upload" u WHERE u."createdAt" < ${olderThan} AND NOT ${IS_REFERENCED}`;
}
