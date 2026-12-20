import { NextResponse, type NextRequest } from 'next/server';
import { DEFAULT_LOCALE, isLocale, localeHref } from './i18n/config';

/**
 * Uzbek pages have no URL prefix, so "/about" is rewritten to the "/uz/about" route and
 * "/uz/about" itself redirects back, leaving one address per page and language.
 */
export function middleware(request: NextRequest) {
	const { pathname, searchParams } = request.nextUrl;
	const first = pathname.split('/')[1];

	if (first === DEFAULT_LOCALE) {
		const url = request.nextUrl.clone();
		url.pathname = pathname.slice(DEFAULT_LOCALE.length + 1) || '/';
		return NextResponse.redirect(url, 308);
	}
	// The résumé used to live at /card, with the language in ?lang=. Old links still work.
	const rest = isLocale(first) ? pathname.slice(first.length + 1) : pathname;
	if (rest === '/card') {
		const legacy = searchParams.get('lang') ?? undefined;
		const locale = isLocale(first) ? first : isLocale(legacy) ? legacy : DEFAULT_LOCALE;
		const url = request.nextUrl.clone();
		url.pathname = localeHref(locale, '/resume');
		url.searchParams.delete('lang');
		return NextResponse.redirect(url, 308);
	}
	if (isLocale(first)) return NextResponse.next();

	const url = request.nextUrl.clone();
	url.pathname = `/${DEFAULT_LOCALE}${pathname}`;
	return NextResponse.rewrite(url);
}

export const config = {
	// Everything except the API routes, Next internals and files (anything with a dot).
	matcher: ['/((?!api|_next|.*\\..*).*)'],
};
