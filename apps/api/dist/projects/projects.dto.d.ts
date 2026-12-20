import { Locale } from '@prisma/client';
import { LangQuery } from '../common/i18n';
export declare const SLUG_PATTERN: RegExp;
export declare class ListProjectsQuery extends LangQuery {
    category?: string;
    tag?: string;
    cursor?: string;
    limit: number;
}
export declare class ProjectTranslationDto {
    locale: Locale;
    title: string;
    summary: string;
    descriptionMd?: string;
}
export declare class ProjectDto {
    slug: string;
    imageUrl?: string;
    url?: string;
    githubUrl?: string;
    categoryId?: string;
    sortOrder: number;
    tags: string[];
    translations: ProjectTranslationDto[];
}
