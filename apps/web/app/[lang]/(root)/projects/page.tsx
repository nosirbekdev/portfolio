import type { Locale } from '@/i18n/config';
import { getDictionary } from '@/i18n/dictionaries';
import { getProjects } from '@/lib/api';
import { withBuildFallback } from '@/lib/build-fallback';
import { pageMetadata } from '@/lib/seo';
import { Metadata } from 'next';
import { CardProject } from '../_components/card';

interface PageProps {
	params: { lang: Locale };
}

export function generateMetadata({ params }: PageProps): Metadata {
	const t = getDictionary(params.lang);
	return pageMetadata({
		locale: params.lang,
		path: '/projects',
		title: t.meta.projects,
		description: t.meta.projectsDescription,
	});
}

const ProjectPage = async ({ params }: PageProps) => {
	const projects = await withBuildFallback(getProjects(params.lang), []);
	return (
		<div>
			<CardProject projects={projects} locale={params.lang} />
		</div>
	);
};

export default ProjectPage;
