import { Fira_Code } from 'next/font/google';

/**
 * Monospace face used only by the admin panel (Tailwind `font-firacode`, which reads
 * `--font-firacode`). Load it in the admin layout by adding `firaCode.variable` to a
 * wrapping element's className, so public pages do not download it.
 */
export const firaCode = Fira_Code({
	weight: ['400', '500'],
	subsets: ['latin'],
	variable: '--font-firacode',
});
