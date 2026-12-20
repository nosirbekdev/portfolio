"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.uploadIdsIn = uploadIdsIn;
exports.releaseUploads = releaseUploads;
exports.sweepUnreferencedUploads = sweepUnreferencedUploads;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const logger = new common_1.Logger('UploadRefs');
const UPLOAD_ADDRESS = /(?:\/api\/media\/|\/uploads\/)([a-z0-9]{10,40})(?![a-z0-9])/g;
function uploadIdsIn(values) {
    const ids = new Set();
    for (const value of values) {
        if (!value)
            continue;
        for (const match of value.matchAll(UPLOAD_ADDRESS))
            ids.add(match[1]);
    }
    return [...ids];
}
const IS_REFERENCED = client_1.Prisma.sql `(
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
async function releaseUploads(db, ids) {
    if (ids.length === 0)
        return 0;
    try {
        return await db.$executeRaw `
      DELETE FROM "Upload" u WHERE u."id" = ANY(${ids}::text[]) AND NOT ${IS_REFERENCED}`;
    }
    catch (err) {
        logger.warn({ err, ids }, 'Releasing uploads failed');
        return 0;
    }
}
function sweepUnreferencedUploads(db, olderThan) {
    return db.$executeRaw `
    DELETE FROM "Upload" u WHERE u."createdAt" < ${olderThan} AND NOT ${IS_REFERENCED}`;
}
//# sourceMappingURL=upload-refs.js.map