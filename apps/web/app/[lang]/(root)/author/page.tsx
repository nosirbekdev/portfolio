import { PageTitle } from '@/components/shared/page-title';
import { ProjectCard } from '@/components/shared/project-card';
import type { Locale } from '@/i18n/config';
import { getDictionary } from '@/i18n/dictionaries';
import { getProfile, getProjects } from '@/lib/api';
import { withBuildFallback } from '@/lib/build-fallback';
import { pageMetadata } from '@/lib/seo';
import { Metadata } from 'next';
import { notFound } from 'next/navigation';

interface PageProps {
	params: { lang: Locale };
}

export function generateMetadata({ params }: PageProps): Metadata {
	const t = getDictionary(params.lang);
	return {
		...pageMetadata({
			locale: params.lang,
			path: '/author',
			title: t.meta.author,
			description: t.meta.authorDescription,
			type: 'profile',
		}),
		// Lists the same projects as /projects and nothing links here, so keep it out of
		// search results while still following its links.
		robots: { index: false, follow: true },
	};
}

const AuthorPage = async ({ params }: PageProps) => {
	// undefined: the API was unreachable during the build. Only the API's own 404 (null)
	// makes this a missing page; a 404 prerendered for an outage would be kept.
	const [author, projects] = await Promise.all([
		withBuildFallback(getProfile(params.lang), undefined),
		withBuildFallback(getProjects(params.lang), []),
	]);

	if (author === null) notFound();

	return (
		<div className='container pb-20'>
			<PageTitle
				title={author?.fullName ?? getDictionary(params.lang).meta.siteTitle}
				lead={author?.bio}
				lang={author?.locale}
			/>
			{projects.length === 0 ? (
				<p className='rounded-lg border border-dashed p-10 text-center text-lg text-muted-foreground'>
					{getDictionary(params.lang).projects.empty}
				</p>
			) : (
				<ul className='grid gap-x-10 gap-y-14 md:grid-cols-2'>
					{projects.map((item, index) => (
						<li key={item.slug}>
							<ProjectCard project={item} locale={params.lang} priority={index < 2} />
						</li>
					))}
				</ul>
			)}
		</div>
	);
};

export default AuthorPage;
