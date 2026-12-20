import type { Experience, Project } from '@/interfaces/content';
import { DEFAULT_LOCALE, isLocale } from '@/i18n/config';
import type { Locale, ProfileCardData } from '@/interfaces/profile';
import { notFound } from 'next/navigation';
import { cache } from 'react';

type ContentTag = 'profile' | 'projects' | 'categories' | 'experiences';

/** The API could not be reached at all (network error), as opposed to answering. */
export class ApiUnreachableError extends Error {
	constructor(path: string, options: { cause: unknown }) {
		super(`API request ${path} failed: the API is unreachable`, options);
		this.name = 'ApiUnreachableError';
	}
}

/**
 * GET from the portfolio API. Responses are cached until the API reports a change
 * (see app/api/revalidate) or five minutes pass; `fresh` skips the fetch cache.
 *
 * Resolves null only for a real 404. Anything else that is not an answer throws, an
 * unreachable API as ApiUnreachableError, both at runtime and during `next build`, so a
 * failed read can never pass for a missing page. Pages that should still prerender
 * without the API wrap their reads in withBuildFallback (lib/build-fallback.ts).
 */
async function apiGet<T>(
	path: string,
	tag: ContentTag,
	{ fresh = false }: { fresh?: boolean } = {}
): Promise<T | null> {
	const baseUrl = process.env.API_URL;
	if (!baseUrl) {
		throw new Error('API_URL is not defined');
	}

	let res: Response;
	try {
		res = await fetch(
			`${baseUrl}${path}`,
			fresh ? { cache: 'no-store' } : { next: { revalidate: 300, tags: [tag] } }
		);
	} catch (error) {
		throw new ApiUnreachableError(path, { cause: error });
	}
	if (res.status === 404) return null;
	if (!res.ok) {
		throw new Error(`API request ${path} failed with status ${res.status}`);
	}
	return (await res.json()) as T;
}

// Every reader takes the page's language. Where a translation is missing the API answers
// in Uzbek and says so in the item's `locale`.

/**
 * The language for a query. A dotted path such as /a.b/about reaches pages with [lang]
 * set to "a.b"; the layouts 404 on it, but pages render alongside them and would ask the
 * API in that language and fail with a 500 first.
 */
function lang(locale: Locale): Locale {
	if (!isLocale(locale)) notFound();
	return locale;
}

export const getProfile = cache((locale: Locale) =>
	apiGet<ProfileCardData>(`/profile?lang=${lang(locale)}`, 'profile')
);

/** Every page of the project list; `fresh` reads past the fetch cache. */
async function readProjects(locale: Locale, fresh: boolean): Promise<Project[]> {
	const projects: Project[] = [];
	let cursor: string | null = null;

	// The API pages its list; the site shows every project, so read to the end.
	do {
		const query: string = cursor ? `&cursor=${encodeURIComponent(cursor)}` : '';
		const page: { items: Project[]; nextCursor: string | null } | null = await apiGet(
			`/projects?lang=${lang(locale)}&limit=50${query}`,
			'projects',
			{ fresh }
		);
		projects.push(...(page?.items ?? []));
		cursor = page?.nextCursor ?? null;
	} while (cursor);

	return projects;
}

export const getProjects = cache((locale: Locale) => readProjects(locale, false));

/**
 * Slugs of every published project, read live (slugs are the same in every language).
 * For generateStaticParams: a slug list kept in a persisted fetch cache could name pages
 * the API cannot serve while it is down, and those would be prerendered as errors.
 */
export async function getProjectSlugs(): Promise<string[]> {
	const projects = await readProjects(DEFAULT_LOCALE, true);
	return projects.map(project => project.slug);
}

export const getProject = cache((slug: string, locale: Locale) =>
	apiGet<Project>(`/projects/${encodeURIComponent(slug)}?lang=${lang(locale)}`, 'projects')
);

export async function getExperiences(locale: Locale): Promise<Experience[]> {
	return (await apiGet<Experience[]>(`/experiences?lang=${lang(locale)}`, 'experiences')) ?? [];
}
