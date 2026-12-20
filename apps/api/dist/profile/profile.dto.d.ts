import { LinkKind, Locale } from '@prisma/client';
export declare class ProfileTranslationDto {
    locale: Locale;
    fullName: string;
    headline: string;
    bio: string;
    location: string;
    resumeUrl?: string;
    languages?: string[];
}
export declare class ProfileLinkDto {
    kind: LinkKind;
    url: string;
}
export declare class UpsertProfileDto {
    avatarUrl?: string;
    email?: string;
    phone?: string;
    careerStartYear: number;
    openToWork: boolean;
    skills: string[];
    translations: ProfileTranslationDto[];
    links: ProfileLinkDto[];
}
