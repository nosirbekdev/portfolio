import { Resume } from '@/components/resume/resume';
import type { Locale } from '@/i18n/config';
import { getDictionary } from '@/i18n/dictionaries';
import { getExperiences, getProfile, getProjects } from '@/lib/api';
import { withBuildFallback } from '@/lib/build-fallback';
import { pageMetadata } from '@/lib/seo';
import { Metadata } from 'next';

interface PageProps {
	params: { lang: Locale };
}

export function generateMetadata({ params }: PageProps): Metadata {
	const t = getDictionary(params.lang);
	return pageMetadata({
		locale: params.lang,
		path: '/resume',
		title: t.meta.resume,
		description: t.meta.resumeDescription,
		type: 'profile',
	});
}

const ResumePage = async ({ params }: PageProps) => {
	// Errors are swallowed only while `next build` prerenders; at runtime they propagate,
	// so ISR keeps the last good page instead of caching a broken one.
	const [profile, projects, experiences] = await Promise.all([
		withBuildFallback(getProfile(params.lang), null),
		withBuildFallback(getProjects(params.lang), []),
		withBuildFallback(getExperiences(params.lang), []),
	]);

	// Narrower gutter on phones: the sheet has padding of its own.
	return (
		<section className='container pb-16 pt-28 max-sm:px-4 md:pt-36 print:p-0'>
			{profile ? (
				<Resume
					profile={profile}
					locale={params.lang}
					projects={projects}
					experiences={experiences}
				/>
			) : (
				<p role='alert' className='mx-auto max-w-xl text-center text-lg text-muted-foreground'>
					{getDictionary(params.lang).resume.loadFailed}
				</p>
			)}
		</section>
	);
};

export default ResumePage;
