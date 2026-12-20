import { cn } from '@/lib/utils';
import type { SVGProps } from 'react';

/** The site mark. Decorative: wherever it is a link, the link carries the name. */
const Logo = ({ className, ...props }: SVGProps<SVGSVGElement>) => (
	<svg
		xmlns='http://www.w3.org/2000/svg'
		width='40'
		height='40'
		viewBox='0 0 24 24'
		fill='none'
		stroke='currentColor'
		strokeWidth='2'
		strokeLinecap='round'
		strokeLinejoin='round'
		aria-hidden='true'
		focusable='false'
		{...props}
		className={cn('lucide lucide-code2', className)}
	>
		<path d='m18 16 4-4-4-4'></path>
		<path d='m6 8-4 4 4 4'></path>
		<path d='m14.5 4-5 16'></path>
	</svg>
);

export default Logo;
