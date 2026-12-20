import { notFoundMetadata } from '@/lib/seo';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

// The 404's own title. Next 14 renders the head of a page that calls notFound() from the
// page's metadata, not always from not-found.tsx (a production build left the bare site
// name), so the catch-all states it itself.
export function generateMetadata({ params }: { params: { lang: string } }): Metadata {
	return notFoundMetadata(params.lang);
}

/**
 * Any address under a language that no other route matches. Calling notFound() here shows
 * the 404 page inside the site layout, rather than Next's bare default.
 */
export default function CatchAll() {
	notFound();
}
