import { NotFoundMessage } from '@/components/shared/not-found-message';
import { notFoundMetadata } from '@/lib/seo';
import type { Metadata } from 'next';

// Next reads a not-found file's metadata with the route's params, even though the
// component itself gets none.
export function generateMetadata({ params }: { params: { lang: string } }): Metadata {
	return notFoundMetadata(params.lang);
}

/**
 * 404 inside the site's navbar and footer: for a page that called notFound() and, through
 * the catch-all route beside it, for any address no page matches.
 */
export default function NotFound() {
	return <NotFoundMessage />;
}
