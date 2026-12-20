"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ProfileService = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const i18n_1 = require("../common/i18n");
const revalidate_service_1 = require("../common/revalidate.service");
const validators_1 = require("../common/validators");
const prisma_service_1 = require("../prisma/prisma.service");
const upload_refs_1 = require("../uploads/upload-refs");
const PROFILE_SLUG = 'main';
const INCLUDE = {
    translations: true,
    links: { orderBy: { sortOrder: 'asc' } },
};
let ProfileService = class ProfileService {
    constructor(prisma, revalidate) {
        this.prisma = prisma;
        this.revalidate = revalidate;
    }
    async getCard(locale) {
        const profile = await this.prisma.profile.findUnique({
            where: { slug: PROFILE_SLUG },
            include: INCLUDE,
        });
        const t = profile && (0, i18n_1.pickTranslation)(profile.translations, locale);
        if (!profile || !t)
            throw new common_1.NotFoundException();
        return {
            locale: t.locale,
            availableLocales: i18n_1.LOCALES.filter((l) => profile.translations.some((x) => x.locale === l)),
            fullName: t.fullName,
            headline: t.headline,
            bio: t.bio,
            location: t.location,
            resumeUrl: t.resumeUrl,
            languages: t.languages,
            avatarUrl: profile.avatarUrl,
            email: profile.email,
            phone: profile.phone,
            careerStartYear: profile.careerStartYear,
            openToWork: profile.openToWork,
            skills: profile.skills,
            links: profile.links.map((l) => ({ kind: l.kind, url: l.url })),
            updatedAt: profile.updatedAt,
        };
    }
    async getForAdmin() {
        const profile = await this.prisma.profile.findUnique({
            where: { slug: PROFILE_SLUG },
            include: INCLUDE,
        });
        if (!profile)
            throw new common_1.NotFoundException();
        return profile;
    }
    async upsert(dto) {
        dto.links.forEach(assertLinkUrl);
        const scalars = {
            avatarUrl: dto.avatarUrl ?? null,
            email: dto.email ?? null,
            phone: dto.phone ?? null,
            careerStartYear: dto.careerStartYear,
            openToWork: dto.openToWork,
            skills: dto.skills,
        };
        const children = {
            translations: { create: dto.translations },
            links: { create: dto.links.map((l, i) => ({ kind: l.kind, url: l.url, sortOrder: i })) },
        };
        const before = await this.prisma.profile.findUnique({
            where: { slug: PROFILE_SLUG },
            select: { avatarUrl: true, translations: { select: { resumeUrl: true } } },
        });
        const profile = await this.prisma.profile.upsert({
            where: { slug: PROFILE_SLUG },
            create: { slug: PROFILE_SLUG, ...scalars, ...children },
            update: {
                ...scalars,
                translations: { deleteMany: {}, ...children.translations },
                links: { deleteMany: {}, ...children.links },
            },
            include: INCLUDE,
        });
        await this.revalidate.notify('profile');
        if (before) {
            await (0, upload_refs_1.releaseUploads)(this.prisma, (0, upload_refs_1.uploadIdsIn)([before.avatarUrl, ...before.translations.map((t) => t.resumeUrl)]));
        }
        return profile;
    }
};
exports.ProfileService = ProfileService;
exports.ProfileService = ProfileService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        revalidate_service_1.RevalidateService])
], ProfileService);
function assertLinkUrl(link) {
    let ok;
    if (link.kind === client_1.LinkKind.EMAIL) {
        ok = (0, validators_1.isMailto)(link.url);
    }
    else {
        try {
            ok = new URL(link.url).protocol === 'https:';
        }
        catch {
            ok = false;
        }
    }
    if (!ok) {
        throw new common_1.UnprocessableEntityException(link.kind === client_1.LinkKind.EMAIL
            ? 'EMAIL links must be a mailto: address'
            : `${link.kind} links must be an https URL`);
    }
}
//# sourceMappingURL=profile.service.js.map