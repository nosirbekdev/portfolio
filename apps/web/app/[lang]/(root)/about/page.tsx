import type { Locale } from '@/i18n/config';
import { getDictionary } from '@/i18n/dictionaries';
import { getExperiences } from '@/lib/api';
import { withBuildFallback } from '@/lib/build-fallback';
import { pageMetadata } from '@/lib/seo';
import { Metadata } from 'next';
import { AboutPageComponent } from '../_components/about-page';

interface PageProps {
	params: { lang: Locale };
}

export function generateMetadata({ params }: PageProps): Metadata {
	const t = getDictionary(params.lang);
	return pageMetadata({
		locale: params.lang,
		path: '/about',
		title: t.meta.about,
		description: t.meta.aboutDescription,
	});
}

async function AboutPage({ params }: PageProps) {
	const cards = await withBuildFallback(getExperiences(params.lang), []);

	return (
		<>
			<AboutPageComponent cards={cards} locale={params.lang} />
		</>
	);
}

export default AboutPage;
