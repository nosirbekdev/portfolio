import { ThemeProvider } from '@/components/providers/theme-provider';
import { ThemedToaster } from '@/components/shared/themed-toaster';
import { isLocale, LOCALES, SITE_URL } from '@/i18n/config';
import { getDictionary } from '@/i18n/dictionaries';
import { LocaleProvider } from '@/i18n/locale-provider';
import { Analytics } from '@vercel/analytics/next';
import { SpeedInsights } from '@vercel/speed-insights/next';
import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/seo';
import { Golos_Text, Unbounded } from 'next/font/google';
import { notFound } from 'next/navigation';
import '../globals.css';
import Providers from '../progress';

// Both cover Latin and Cyrillic, so Uzbek, Russian and English set in one family.
const unbounded = Unbounded({
	subsets: ['latin', 'latin-ext', 'cyrillic'],
	variable: '--font-display',
});
const golosText = Golos_Text({
	subsets: ['latin', 'latin-ext', 'cyrillic'],
	variable: '--font-body',
	// This Next version has no fallback metrics for Golos Text.
	adjustFontFallback: false,
});

interface LayoutProps {
	children: React.ReactNode;
	params: { lang: string };
}

export function generateStaticParams() {
	return LOCALES.map(lang => ({ lang }));
}

export function generateMetadata({ params }: Pick<LayoutProps, 'params'>): Metadata {
	// Dotted paths skip the middleware (/wp-login.php, /.env) and land here as [lang].
	// Metadata resolves before the page renders, so this 404s ahead of page code that
	// would otherwise crash on an unknown language.
	if (!isLocale(params.lang)) notFound();
	const t = getDictionary(params.lang);

	// Defaults for the home page; every other page sets its own through pageMetadata.
	const page = pageMetadata({ locale: params.lang, path: '/', description: t.meta.siteDescription });

	return {
		...page,
		metadataBase: new URL(SITE_URL),
		title: {
			template: `%s | ${t.meta.siteTitle}`,
			default: t.meta.siteTitle,
		},
		authors: [{ name: 'Nosirbek Ismoilov', url: SITE_URL }],
		icons: { icon: '/logo.svg' },
		keywords: [
			'Nosirbek Ismoilov',
			'React.js developer',
			'Next.js developer',
			'Software Engineer',
			'Frontend Developer',
			'FullStack developer',
			"o'zbek dasturchi",
			'portfolio',
		],
	};
}

function RootLayout({ children, params }: LayoutProps) {
	if (!isLocale(params.lang)) notFound();

	return (
		<html lang={params.lang} suppressHydrationWarning>
			<body
				className={`${unbounded.variable} ${golosText.variable} overflow-x-hidden`}
			>
				<ThemeProvider
					attribute='class'
					defaultTheme='system'
					enableSystem
					disableTransitionOnChange
				>
					<LocaleProvider locale={params.lang}>
						<Providers>{children}</Providers>
					</LocaleProvider>
					{/* Their scripts are served by Vercel only; elsewhere /_vercel/* would 404. */}
					{process.env.VERCEL === '1' && (
						<>
							<Analytics />
							<SpeedInsights />
						</>
					)}
					<ThemedToaster />
				</ThemeProvider>
			</body>
		</html>
	);
}

export default RootLayout;
