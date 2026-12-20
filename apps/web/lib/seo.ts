import { getDictionary } from '@/i18n/dictionaries';
import { alternatesFor, DEFAULT_LOCALE, isLocale, localeHref, SITE_URL, type Locale } from '@/i18n/config';
import type { Metadata } from 'next';

const OG_LOCALE: Record<Locale, string> = { uz: 'uz_UZ', ru: 'ru_RU', en: 'en_US' };

/** public/image.png, the share picture used when a page has none of its own. */
export const DEFAULT_OG_IMAGE = { url: '/image.png', width: 900, height: 800 };

interface PageMetadataOptions {
	locale: Locale;
	/** Site path without the language prefix, e.g. "/about". */
	path: string;
	/** Page title; the layout's template appends the site name. Omit for the home page. */
	title?: string;
	description: string;
	/** Absolute URL or a path on this site; falls back to the default share picture. */
	image?: string | null;
	type?: 'website' | 'article' | 'profile';
}

/** Absolute URL of a site path in the given language. */
export function absoluteUrl(locale: Locale, path: string): string {
	return `${SITE_URL}${localeHref(locale, path)}`.replace(/(.)\/$/, '$1');
}

/**
 * Title, description, canonical + hreflang, Open Graph and Twitter card for one page,
 * so a shared link shows that page rather than the home page.
 */
export function pageMetadata({
	locale,
	path,
	title,
	description,
	image,
	type = 'website',
}: PageMetadataOptions): Metadata {
	const siteName = getDictionary(locale).meta.siteTitle;
	const shareTitle = title ? `${title} | ${siteName}` : siteName;
	const images = image ? [{ url: image, alt: shareTitle }] : [{ ...DEFAULT_OG_IMAGE, alt: shareTitle }];

	return {
		...(title ? { title } : {}),
		description,
		alternates: alternatesFor(locale, path),
		openGraph: {
			title: shareTitle,
			description,
			url: absoluteUrl(locale, path),
			siteName,
			locale: OG_LOCALE[locale],
			type,
			images,
		},
		twitter: {
			card: 'summary_large_image',
			title: shareTitle,
			description,
			images: images.map(img => img.url),
		},
	};
}

/**
 * Metadata of the 404 pages: a localized title, kept out of the index, and none of the
 * layout's canonical, hreflang or share URL, which point at the home page.
 */
export function notFoundMetadata(lang: string): Metadata {
	const locale = isLocale(lang) ? lang : DEFAULT_LOCALE;
	return {
		title: getDictionary(locale).status.notFoundTitle,
		robots: { index: false, follow: true },
		alternates: null,
		openGraph: null,
		twitter: null,
	};
}

/** An API image URL made absolute (uploads are served from this site as "/api/media/…"). */
export function absoluteAsset(src: string): string {
	return src.startsWith('/') && !src.startsWith('//') ? `${SITE_URL}${src}` : src;
}

interface PersonProfile {
	fullName: string;
	headline: string;
	bio: string;
	avatarUrl: string | null;
	links: { kind: string; url: string }[];
}

/** schema.org Person for the site owner. */
export function personJsonLd(profile: PersonProfile, locale: Locale) {
	const sameAs = profile.links
		.filter(link => link.kind !== 'EMAIL' && /^https?:\/\//.test(link.url))
		.map(link => link.url);

	return {
		'@context': 'https://schema.org',
		'@type': 'Person',
		name: profile.fullName,
		jobTitle: profile.headline || undefined,
		description: profile.bio || undefined,
		url: absoluteUrl(locale, '/'),
		image: profile.avatarUrl ? absoluteAsset(profile.avatarUrl) : undefined,
		sameAs: sameAs.length > 0 ? sameAs : undefined,
	};
}
