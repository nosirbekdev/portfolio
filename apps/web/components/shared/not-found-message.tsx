'use client';

import { StatusMessage } from '@/components/shared/status-message';
import { Button } from '@/components/ui/button';
import { DEFAULT_LOCALE, isLocale, localeHref } from '@/i18n/config';
import { getDictionary } from '@/i18n/dictionaries';
import Link from 'next/link';
import { useParams } from 'next/navigation';

/** Body of the 404 pages, in the language of the URL. */
export function NotFoundMessage() {
	// not-found.tsx gets no params; the language comes from the URL.
	const params = useParams<{ lang: string }>();
	const locale = isLocale(params?.lang) ? params.lang : DEFAULT_LOCALE;
	const t = getDictionary(locale);

	return (
		<StatusMessage code='404' title={t.status.notFoundTitle} lead={t.status.notFoundLead}>
			<Button asChild size='lg' className='text-base'>
				<Link href={localeHref(locale, '/')}>{t.status.home}</Link>
			</Button>
		</StatusMessage>
	);
}
