import { Locale, Prisma, PublishStatus } from '@prisma/client';
import { RevalidateService } from '../common/revalidate.service';
import { PrismaService } from '../prisma/prisma.service';
import { ListProjectsQuery, ProjectDto } from './projects.dto';
export declare class ProjectsService {
    private readonly prisma;
    private readonly revalidate;
    constructor(prisma: PrismaService, revalidate: RevalidateService);
    list(query: ListProjectsQuery): Promise<{
        items: {
            slug: string;
            locale: import(".prisma/client").$Enums.Locale;
            title: string;
            summary: string;
            descriptionMd: string | null | undefined;
            imageUrl: string | null;
            url: string | null;
            githubUrl: string | null;
            category: {
                slug: string;
                label: string;
            } | null;
            tags: {
                slug: string;
                name: string;
            }[];
            publishedAt: Date | null;
        }[];
        nextCursor: string | null;
    }>;
    getBySlug(slug: string, locale: Locale): Promise<{
        slug: string;
        locale: import(".prisma/client").$Enums.Locale;
        title: string;
        summary: string;
        descriptionMd: string | null | undefined;
        imageUrl: string | null;
        url: string | null;
        githubUrl: string | null;
        category: {
            slug: string;
            label: string;
        } | null;
        tags: {
            slug: string;
            name: string;
        }[];
        publishedAt: Date | null;
    }>;
    listForAdmin(): Prisma.PrismaPromise<({
        category: ({
            translations: {
                id: string;
                locale: import(".prisma/client").$Enums.Locale;
                label: string;
                categoryId: string;
            }[];
        } & {
            id: string;
            slug: string;
            sortOrder: number;
        }) | null;
        translations: {
            id: string;
            title: string;
            locale: import(".prisma/client").$Enums.Locale;
            summary: string;
            projectId: string;
            descriptionMd: string | null;
        }[];
        tags: {
            id: string;
            name: string;
            slug: string;
        }[];
    } & {
        id: string;
        createdAt: Date;
        slug: string;
        sortOrder: number;
        categoryId: string | null;
        status: import(".prisma/client").$Enums.PublishStatus;
        imageUrl: string | null;
        url: string | null;
        updatedAt: Date;
        githubUrl: string | null;
        publishedAt: Date | null;
    })[]>;
    create(dto: ProjectDto): Promise<{
        category: ({
            translations: {
                id: string;
                locale: import(".prisma/client").$Enums.Locale;
                label: string;
                categoryId: string;
            }[];
        } & {
            id: string;
            slug: string;
            sortOrder: number;
        }) | null;
        translations: {
            id: string;
            title: string;
            locale: import(".prisma/client").$Enums.Locale;
            summary: string;
            projectId: string;
            descriptionMd: string | null;
        }[];
        tags: {
            id: string;
            name: string;
            slug: string;
        }[];
    } & {
        id: string;
        createdAt: Date;
        slug: string;
        sortOrder: number;
        categoryId: string | null;
        status: import(".prisma/client").$Enums.PublishStatus;
        imageUrl: string | null;
        url: string | null;
        updatedAt: Date;
        githubUrl: string | null;
        publishedAt: Date | null;
    }>;
    replace(id: string, dto: ProjectDto): Promise<{
        category: ({
            translations: {
                id: string;
                locale: import(".prisma/client").$Enums.Locale;
                label: string;
                categoryId: string;
            }[];
        } & {
            id: string;
            slug: string;
            sortOrder: number;
        }) | null;
        translations: {
            id: string;
            title: string;
            locale: import(".prisma/client").$Enums.Locale;
            summary: string;
            projectId: string;
            descriptionMd: string | null;
        }[];
        tags: {
            id: string;
            name: string;
            slug: string;
        }[];
    } & {
        id: string;
        createdAt: Date;
        slug: string;
        sortOrder: number;
        categoryId: string | null;
        status: import(".prisma/client").$Enums.PublishStatus;
        imageUrl: string | null;
        url: string | null;
        updatedAt: Date;
        githubUrl: string | null;
        publishedAt: Date | null;
    }>;
    setStatus(id: string, status: PublishStatus): Promise<{
        category: ({
            translations: {
                id: string;
                locale: import(".prisma/client").$Enums.Locale;
                label: string;
                categoryId: string;
            }[];
        } & {
            id: string;
            slug: string;
            sortOrder: number;
        }) | null;
        translations: {
            id: string;
            title: string;
            locale: import(".prisma/client").$Enums.Locale;
            summary: string;
            projectId: string;
            descriptionMd: string | null;
        }[];
        tags: {
            id: string;
            name: string;
            slug: string;
        }[];
    } & {
        id: string;
        createdAt: Date;
        slug: string;
        sortOrder: number;
        categoryId: string | null;
        status: import(".prisma/client").$Enums.PublishStatus;
        imageUrl: string | null;
        url: string | null;
        updatedAt: Date;
        githubUrl: string | null;
        publishedAt: Date | null;
    }>;
    remove(id: string): Promise<void>;
    private findFiles;
}
