import { AdminShell } from '@/components/admin/shell';
import { getAdminDictionary } from '@/i18n/admin';
import type { Locale } from '@/i18n/config';
import { firaCode } from '@/lib/fonts';
import type { Metadata } from 'next';

export function generateMetadata({ params }: { params: { lang: Locale } }): Metadata {
	return {
		title: getAdminDictionary(params.lang).title,
		// The panel is for the owner only; search engines should not list it.
		robots: { index: false, follow: false },
		// The site layout points canonical, hreflang and share cards at the home page; none
		// of that describes the panel, so it is cleared here.
		alternates: { canonical: null, languages: {} },
		openGraph: null,
		twitter: null,
	};
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
	// Only the panel uses the monospace face (Markdown fields), so only it loads it.
	return (
		<div className={firaCode.variable}>
			<AdminShell>{children}</AdminShell>
		</div>
	);
}
