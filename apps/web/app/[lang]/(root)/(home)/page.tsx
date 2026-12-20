import { isLocale, type Locale } from '@/i18n/config';
import { getDictionary } from '@/i18n/dictionaries';
import { pageMetadata } from '@/lib/seo';
import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import HomePageComponent from '../_components/home-page';

// API content is refetched every five minutes (lib/api.ts), and the years of experience
// are counted on each render, so the page needs no revalidate of its own.

interface PageProps {
	params: { lang: Locale };
}

// A single dotted segment (/wp-login.php, /.env) reaches this page as [lang]. The
// layouts 404 on it too, but they render alongside the page, so it must not read the
// dictionary or the API with that value first.

export function generateMetadata({ params }: PageProps): Metadata {
	if (!isLocale(params.lang)) notFound();
	return pageMetadata({
		locale: params.lang,
		path: '/',
		description: getDictionary(params.lang).meta.siteDescription,
	});
}

const HomePage = ({ params }: PageProps) => {
	if (!isLocale(params.lang)) notFound();
	return <HomePageComponent locale={params.lang} />;
};

export default HomePage;
