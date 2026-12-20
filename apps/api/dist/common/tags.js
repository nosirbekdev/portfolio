"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.connectTags = connectTags;
exports.withTagRetry = withTagRetry;
exports.tagIdsOf = tagIdsOf;
exports.deleteUnusedTags = deleteUnusedTags;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const i18n_1 = require("./i18n");
function connectTags(names) {
    const bySlug = new Map();
    for (const name of names) {
        const slug = (0, i18n_1.slugify)(name);
        if (!slug)
            throw new common_1.UnprocessableEntityException(`"${name}" is not a usable tag name`);
        const seen = bySlug.get(slug);
        if (seen === undefined) {
            bySlug.set(slug, name.trim());
        }
        else if (seen.toLowerCase() !== name.trim().toLowerCase()) {
            throw new common_1.UnprocessableEntityException(`Tags "${seen}" and "${name.trim()}" would both be stored as "${slug}"; keep one`);
        }
    }
    return [...bySlug].map(([slug, name]) => ({ where: { slug }, create: { slug, name } }));
}
async function withTagRetry(write) {
    try {
        return await write();
    }
    catch (err) {
        if (err instanceof client_1.Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
            return write();
        }
        throw err;
    }
}
async function tagIdsOf(db, owner) {
    const rows = await db.tag.findMany({
        where: 'projectId' in owner
            ? { projects: { some: { id: owner.projectId } } }
            : { experiences: { some: { id: owner.experienceId } } },
        select: { id: true },
    });
    return rows.map((row) => row.id);
}
async function deleteUnusedTags(db, ids) {
    if (ids.length === 0)
        return 0;
    const { count } = await db.tag.deleteMany({
        where: { id: { in: ids }, projects: { none: {} }, experiences: { none: {} } },
    });
    return count;
}
//# sourceMappingURL=tags.js.map