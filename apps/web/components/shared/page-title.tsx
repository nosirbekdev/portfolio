import type { ReactNode } from 'react';

/** The heading every inner page opens with, clear of the fixed navbar. */
export function PageTitle({
	title,
	lead,
	lang,
	children,
}: {
	title: string;
	lead?: string;
	/** Set when the text may be in another language than the page. */
	lang?: string;
	children?: ReactNode;
}) {
	return (
		<header className='pb-10 pt-28 md:pb-14 md:pt-36'>
			<h1
				lang={lang}
				className='font-display text-[clamp(1.875rem,7vw,4.5rem)] font-bold leading-[1.02] tracking-[-0.03em] [overflow-wrap:anywhere] [text-wrap:balance]'
			>
				{title}
			</h1>
			{lead && (
				<p lang={lang} className='mt-5 max-w-2xl text-lg leading-relaxed text-muted-foreground md:text-xl md:leading-relaxed'>
					{lead}
				</p>
			)}
			{children}
		</header>
	);
}
