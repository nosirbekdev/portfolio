import type { ReactNode } from 'react';

/**
 * Body of the error and not-found pages: what happened, what to do, and the actions.
 * Padded to clear the fixed navbar like every other page.
 */
export function StatusMessage({
	code,
	title,
	lead,
	children,
	role,
}: {
	/** Small label above the heading, e.g. "404". */
	code?: string;
	title: string;
	lead: string;
	children?: ReactNode;
	role?: 'alert';
}) {
	return (
		<div role={role} className='container pb-20 pt-28 md:pt-36'>
			{code && <p className='font-display text-lg font-semibold text-anor'>{code}</p>}
			<h1 className='mt-2 font-display text-[clamp(1.875rem,7vw,4.5rem)] font-bold leading-[1.02] tracking-[-0.03em] [overflow-wrap:anywhere] [text-wrap:balance]'>
				{title}
			</h1>
			<p className='mt-5 max-w-2xl text-lg leading-relaxed text-muted-foreground md:text-xl md:leading-relaxed'>
				{lead}
			</p>
			{children && <div className='mt-8 flex flex-wrap items-center gap-x-6 gap-y-3'>{children}</div>}
		</div>
	);
}
