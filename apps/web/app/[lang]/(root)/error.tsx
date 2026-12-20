'use client';

import { StatusMessage } from '@/components/shared/status-message';
import { Button } from '@/components/ui/button';
import { isLocale, localeHref, DEFAULT_LOCALE } from '@/i18n/config';
import { getDictionary } from '@/i18n/dictionaries';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect } from 'react';

const quietLink =
	'rounded-sm text-base font-medium underline decoration-anor decoration-2 underline-offset-[6px] hover:text-anor focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background';

/** Shown in place of a page that failed to render, inside the site's navbar and footer. */
export default function RootError({
	error,
	reset,
}: {
	error: Error & { digest?: string };
	reset: () => void;
}) {
	// An error boundary gets no params; the language comes from the URL.
	const params = useParams<{ lang: string }>();
	const locale = isLocale(params?.lang) ? params.lang : DEFAULT_LOCALE;
	const t = getDictionary(locale);

	useEffect(() => {
		console.error(error);
	}, [error]);

	return (
		<StatusMessage title={t.status.errorTitle} lead={t.status.errorLead} role='alert'>
			<Button size='lg' className='text-base' onClick={reset}>
				{t.status.retry}
			</Button>
			<Link href={localeHref(locale, '/')} className={quietLink}>
				{t.status.home}
			</Link>
		</StatusMessage>
	);
}
