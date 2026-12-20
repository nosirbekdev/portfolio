'use client';

import { cn } from '@/lib/utils';
import { useEffect, useId, useRef, useState } from 'react';

interface ClampTextProps {
	children: React.ReactNode;
	/** The text's own language, which may differ from the page's. */
	lang?: string;
	more: string;
	less: string;
	className?: string;
}

/**
 * A long description cut to four lines on screen, with a toggle that shows only when the
 * text is actually cut. Print always gets the whole text, and so do screen readers: the
 * clamp only hides overflow, the text stays in the page.
 */
export function ClampText({ children, lang, more, less, className }: ClampTextProps) {
	const ref = useRef<HTMLParagraphElement>(null);
	const id = useId();
	const [open, setOpen] = useState(false);
	const [cut, setCut] = useState(false);

	useEffect(() => {
		const element = ref.current;
		if (!element || open) return;
		const measure = () => setCut(element.scrollHeight > element.clientHeight + 1);
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(element);
		return () => observer.disconnect();
	}, [open]);

	return (
		<>
			<p
				id={id}
				ref={ref}
				lang={lang}
				className={cn(className, !open && 'line-clamp-4 print:line-clamp-none')}
			>
				{children}
			</p>
			{(cut || open) && (
				<button
					type='button'
					aria-expanded={open}
					aria-controls={id}
					onClick={() => setOpen(value => !value)}
					className='mt-1.5 inline-flex min-h-8 items-center rounded-sm text-sm font-medium text-foreground underline decoration-border decoration-2 underline-offset-4 hover:decoration-anor focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring print:hidden'
				>
					{open ? less : more}
				</button>
			)}
		</>
	);
}
