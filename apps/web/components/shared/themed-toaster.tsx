'use client';

import { useTheme } from 'next-themes';
import { Toaster } from 'sonner';

/** Sonner's toasts in the site's current light or dark theme. */
export function ThemedToaster() {
	const { resolvedTheme } = useTheme();
	return <Toaster position='top-center' theme={resolvedTheme === 'dark' ? 'dark' : 'light'} />;
}
