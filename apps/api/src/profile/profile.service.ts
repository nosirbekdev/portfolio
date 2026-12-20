import { Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { LinkKind, Locale } from '@prisma/client';
import { LOCALES, pickTranslation } from '../common/i18n';
import { RevalidateService } from '../common/revalidate.service';
import { isMailto } from '../common/validators';
import { PrismaService } from '../prisma/prisma.service';
import { releaseUploads, uploadIdsIn } from '../uploads/upload-refs';
import { ProfileLinkDto, UpsertProfileDto } from './profile.dto';

const PROFILE_SLUG = 'main';
const INCLUDE = {
  translations: true,
  links: { orderBy: { sortOrder: 'asc' as const } },
};

@Injectable()
export class ProfileService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly revalidate: RevalidateService,
  ) {}

  /** Everything the profile card shows, in one language. */
  async getCard(locale: Locale) {
    const profile = await this.prisma.profile.findUnique({
      where: { slug: PROFILE_SLUG },
      include: INCLUDE,
    });
    const t = profile && pickTranslation(profile.translations, locale);
    if (!profile || !t) throw new NotFoundException();

    return {
      // The language actually served; differs from the request when a translation is missing.
      locale: t.locale,
      availableLocales: LOCALES.filter((l) => profile.translations.some((x) => x.locale === l)),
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
    if (!profile) throw new NotFoundException();
    return profile;
  }

  /** Full replace: sending the same body twice leaves the same profile. */
  async upsert(dto: UpsertProfileDto) {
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
    // A replaced avatar or résumé goes, unless another record shares the file.
    if (before) {
      await releaseUploads(
        this.prisma,
        uploadIdsIn([before.avatarUrl, ...before.translations.map((t) => t.resumeUrl)]),
      );
    }
    return profile;
  }
}

function assertLinkUrl(link: ProfileLinkDto): void {
  let ok: boolean;
  if (link.kind === LinkKind.EMAIL) {
    ok = isMailto(link.url);
  } else {
    try {
      ok = new URL(link.url).protocol === 'https:';
    } catch {
      ok = false;
    }
  }
  if (!ok) {
    throw new UnprocessableEntityException(
      link.kind === LinkKind.EMAIL
        ? 'EMAIL links must be a mailto: address'
        : `${link.kind} links must be an https URL`,
    );
  }
}
