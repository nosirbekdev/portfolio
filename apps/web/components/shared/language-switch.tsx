'use client';

import { LOCALES, localeHref, stripLocale, type Locale } from '@/i18n/config';
import { getDictionary } from '@/i18n/dictionaries';
import { useI18n } from '@/i18n/locale-provider';
import { cn } from '@/lib/utils';
import { Check, ChevronDown, Globe } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState } from 'react';

interface OptionsProps {
	locale: Locale;
	/** Current path without the language prefix. */
	path: string;
	/** Query string to keep, "?…" or empty. */
	query?: string;
}

function LanguageOptions({ locale, path, query = '' }: OptionsProps) {
	return (
		<>
			{LOCALES.map(l => (
				<li key={l}>
					<Link
						href={`${localeHref(l, path)}${query}`}
						hrefLang={l}
						lang={l}
						aria-current={l === locale ? 'true' : undefined}
						className={cn(
							'flex items-center justify-between gap-4 rounded-sm px-3 py-2.5 text-sm transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:outline-none',
							l === locale && 'font-semibold'
						)}
					>
						{getDictionary(l).language.name}
						{l === locale && <Check aria-hidden='true' className='h-4 w-4 text-anor' />}
					</Link>
				</li>
			))}
		</>
	);
}

/** The options with the page's query string kept, e.g. a filter or a ?next= target. */
function LanguageOptionsWithQuery(props: Omit<OptionsProps, 'query'>) {
	const query = useSearchParams().toString();
	return <LanguageOptions {...props} query={query ? `?${query}` : ''} />;
}

/** Dropdown with the page you are on in each language. */
function LanguageSwitch({ className }: { className?: string }) {
	const { locale, t } = useI18n();
	const pathname = usePathname();
	const path = stripLocale(pathname);
	const [open, setOpen] = useState(false);
	const root = useRef<HTMLDivElement>(null);

	useEffect(() => {
		setOpen(false);
	}, [pathname]);

	useEffect(() => {
		if (!open) return;
		const onPointerDown = (event: PointerEvent) => {
			if (!root.current?.contains(event.target as Node)) setOpen(false);
		};
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key !== 'Escape') return;
			setOpen(false);
			root.current?.querySelector('button')?.focus();
		};
		document.addEventListener('pointerdown', onPointerDown);
		document.addEventListener('keydown', onKeyDown);
		return () => {
			document.removeEventListener('pointerdown', onPointerDown);
			document.removeEventListener('keydown', onKeyDown);
		};
	}, [open]);

	return (
		<div ref={root} className={cn('relative', className)}>
			<button
				type='button'
				aria-expanded={open}
				aria-controls='language-list'
				aria-label={`${t.language.switchLabel}: ${t.language.name}`}
				onClick={() => setOpen(value => !value)}
				className='inline-flex h-10 items-center gap-1.5 rounded-md px-2.5 text-sm font-medium transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
			>
				<Globe aria-hidden='true' className='h-4 w-4' />
				{t.language.short}
				<ChevronDown
					aria-hidden='true'
					className={cn('h-4 w-4 transition-transform', open && 'rotate-180')}
				/>
			</button>

			<ul
				id='language-list'
				hidden={!open}
				className='absolute right-0 top-full z-50 mt-2 min-w-44 rounded-md border bg-popover p-1 text-popover-foreground shadow-[0_8px_24px_-12px_hsl(var(--foreground)/0.35)]'
			>
				{/* useSearchParams has no value while a static page is prerendered; without this
				    boundary the whole page would bail out to client rendering. The prerendered
				    HTML carries the links without the query, which the browser then adds. */}
				<Suspense fallback={<LanguageOptions locale={locale} path={path} />}>
					<LanguageOptionsWithQuery locale={locale} path={path} />
				</Suspense>
			</ul>
		</div>
	);
}

export default LanguageSwitch;
