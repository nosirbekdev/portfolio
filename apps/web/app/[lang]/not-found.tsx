import { NotFoundMessage } from '@/components/shared/not-found-message';
import { notFoundMetadata } from '@/lib/seo';
import type { Metadata } from 'next';

export function generateMetadata({ params }: { params: { lang: string } }): Metadata {
	return notFoundMetadata(params.lang);
}

/**
 * Fallback 404 for a notFound() called outside the public site's layout, such as an
 * unknown language. Unmatched addresses, admin ones included, reach the catch-all in
 * app/[lang]/(root) and get its 404 with the navbar and footer.
 */
export default function LangNotFound() {
	return (
		<main id='main' className='min-h-screen'>
			<NotFoundMessage />
		</main>
	);
}
