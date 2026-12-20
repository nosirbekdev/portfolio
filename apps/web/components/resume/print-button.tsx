'use client';

import { Printer } from 'lucide-react';

/** Opens the browser's print dialog; the page has a print layout of its own. */
export function PrintButton({ label, className }: { label: string; className?: string }) {
	return (
		<button type='button' onClick={() => window.print()} className={className}>
			<Printer aria-hidden='true' size={16} />
			{label}
		</button>
	);
}
