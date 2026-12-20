import { LOCALES, type Locale } from '@/interfaces/profile';

export { LOCALES, type Locale };

/** Served without a URL prefix: /about is Uzbek, /ru/about and /en/about are the others. */
export const DEFAULT_LOCALE: Locale = 'uz';

export const SITE_URL = 'https://nosirbek-portfolio.vercel.app';

export function isLocale(value: string | undefined): value is Locale {
	return LOCALES.includes(value as Locale);
}

/** Site path ("/about") as a link in the given language. */
export function localeHref(locale: Locale, path: string): string {
	if (locale === DEFAULT_LOCALE) return path;
	return path === '/' ? `/${locale}` : `/${locale}${path}`;
}

/** The reverse of localeHref: "/ru/about" gives "/about". */
export function stripLocale(pathname: string): string {
	const [, first, ...rest] = pathname.split('/');
	if (!isLocale(first)) return pathname || '/';
	return `/${rest.join('/')}`;
}

/** Canonical URL and the hreflang set for one page, for generateMetadata. */
export function alternatesFor(locale: Locale, path: string) {
	const languages: Record<string, string> = { 'x-default': localeHref(DEFAULT_LOCALE, path) };
	for (const l of LOCALES) languages[l] = localeHref(l, path);
	return { canonical: localeHref(locale, path), languages };
}
