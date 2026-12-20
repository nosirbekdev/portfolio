import { Locale } from '@prisma/client';
import { RevalidateService } from '../common/revalidate.service';
import { PrismaService } from '../prisma/prisma.service';
import { UpsertProfileDto } from './profile.dto';
export declare class ProfileService {
    private readonly prisma;
    private readonly revalidate;
    constructor(prisma: PrismaService, revalidate: RevalidateService);
    getCard(locale: Locale): Promise<{
        locale: import(".prisma/client").$Enums.Locale;
        availableLocales: import(".prisma/client").$Enums.Locale[];
        fullName: string;
        headline: string;
        bio: string;
        location: string;
        resumeUrl: string | null;
        languages: string[];
        avatarUrl: string | null;
        email: string | null;
        phone: string | null;
        careerStartYear: number;
        openToWork: boolean;
        skills: string[];
        links: {
            kind: import(".prisma/client").$Enums.LinkKind;
            url: string;
        }[];
        updatedAt: Date;
    }>;
    getForAdmin(): Promise<{
        translations: {
            id: string;
            locale: import(".prisma/client").$Enums.Locale;
            fullName: string;
            headline: string;
            bio: string;
            location: string;
            resumeUrl: string | null;
            languages: string[];
            profileId: string;
        }[];
        links: {
            id: string;
            sortOrder: number;
            url: string;
            kind: import(".prisma/client").$Enums.LinkKind;
            profileId: string;
        }[];
    } & {
        id: string;
        email: string | null;
        createdAt: Date;
        slug: string;
        phone: string | null;
        updatedAt: Date;
        avatarUrl: string | null;
        careerStartYear: number;
        openToWork: boolean;
        skills: string[];
    }>;
    upsert(dto: UpsertProfileDto): Promise<{
        translations: {
            id: string;
            locale: import(".prisma/client").$Enums.Locale;
            fullName: string;
            headline: string;
            bio: string;
            location: string;
            resumeUrl: string | null;
            languages: string[];
            profileId: string;
        }[];
        links: {
            id: string;
            sortOrder: number;
            url: string;
            kind: import(".prisma/client").$Enums.LinkKind;
            profileId: string;
        }[];
    } & {
        id: string;
        email: string | null;
        createdAt: Date;
        slug: string;
        phone: string | null;
        updatedAt: Date;
        avatarUrl: string | null;
        careerStartYear: number;
        openToWork: boolean;
        skills: string[];
    }>;
}
