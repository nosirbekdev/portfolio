import LoomLoader from '@/components/shared/loom-loader';
import { SiteFooter } from '@/components/shared/site-footer';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/dictionaries';
import { notFound } from 'next/navigation';
import Navbar from './_components/navbar';

interface LayoutProps {
	children: React.ReactNode;
	params: { lang: string };
}

function Layout({ children, params }: LayoutProps) {
	// Any dotted path (/favicon.ico, /wp-login.php) lands here as [lang]; it is not a page.
	if (!isLocale(params.lang)) notFound();
	const t = getDictionary(params.lang);

	return (
		<div className='flex min-h-screen flex-col'>
			{/* Plays on a full page load only: this layout persists across client navigation. */}
			<LoomLoader name='Nosirbek Ismoilov' />
			{/* First stop for keyboard users: jumps past the navbar to the page itself. */}
			<a
				href='#main'
				className='sr-only rounded-md bg-primary px-4 py-3 font-medium text-primary-foreground focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:ring-offset-background'
			>
				{t.nav.skipToContent}
			</a>
			<Navbar />
			{/* Pages set their own container, so a section can run the full width. */}
			<main id='main' tabIndex={-1} className='flex-1 focus:outline-none'>
				{children}
			</main>
			<SiteFooter locale={params.lang} />
		</div>
	);
}

export default Layout;
