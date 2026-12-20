import { DEFAULT_LOCALE, LOCALES, type Locale } from '@/i18n/config';
import type { Project } from '@/interfaces/content';
import { getProfile, getProjects } from '@/lib/api';
import { absoluteUrl } from '@/lib/seo';
import { MetadataRoute } from 'next';

/**
 * One entry per language the page exists in, each listing its translations and an
 * x-default (Uzbek, the unprefixed site, when it is one of them).
 */
function entries(path: string, locales: readonly Locale[], lastModified?: string | null): MetadataRoute.Sitemap {
	if (locales.length === 0) return [];
	const fallback = locales.includes(DEFAULT_LOCALE) ? DEFAULT_LOCALE : locales[0];
	const languages: Record<string, string> = { 'x-default': absoluteUrl(fallback, path) };
	for (const l of locales) languages[l] = absoluteUrl(l, path);

	return locales.map(locale => ({
		url: absoluteUrl(locale, path),
		...(lastModified ? { lastModified: new Date(lastModified) } : {}),
		alternates: { languages },
	}));
}

// Rendered per request: a prerendered sitemap kept the build-time copy (no projects when
// the API was unreachable during the build) and ignored revalidateTag. The API reads
// below still go through the five-minute fetch cache, so this costs little.
export const dynamic = 'force-dynamic';

const latest = (dates: (string | null | undefined)[]) =>
	dates.filter((d): d is string => Boolean(d)).sort().pop() ?? null;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
	// If the API is unreachable, still list the pages, just without dates or projects.
	const [profile, ...lists] = await Promise.all([
		getProfile(DEFAULT_LOCALE).catch(() => null),
		...LOCALES.map(l => getProjects(l).catch((): Project[] => [])),
	]);
	const byLocale = new Map(LOCALES.map((l, i) => [l, lists[i]]));
	const profileDate = profile?.updatedAt ?? null;
	const projectsDate = latest(lists.flat().map(p => p.publishedAt));

	// /author is left out: it repeats /projects and is marked noindex.
	const staticRoutes = [
		...entries('/', LOCALES, latest([profileDate, projectsDate])),
		...entries('/about', LOCALES, profileDate),
		...entries('/projects', LOCALES, projectsDate),
		...entries('/contact', LOCALES, profileDate),
		...entries('/resume', LOCALES, latest([profileDate, projectsDate])),
	];

	// A project's ru/en page is listed only when that translation exists: the API answers
	// in Uzbek where it does not and reports that in `locale`.
	const projectRoutes = (byLocale.get(DEFAULT_LOCALE) ?? []).flatMap(project => {
		const translated = LOCALES.filter(l =>
			(byLocale.get(l) ?? []).some(p => p.slug === project.slug && p.locale === l)
		);
		return entries(`/projects/${project.slug}`, translated, project.publishedAt);
	});

	return [...staticRoutes, ...projectRoutes];
}
