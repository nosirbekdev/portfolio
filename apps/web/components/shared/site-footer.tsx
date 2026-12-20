import IkatBand from '@/components/shared/ikat-band';
import { linkIcons } from '@/components/shared/link-icons';
import { Button } from '@/components/ui/button';
import { navLinks } from '@/constants';
import { localeHref, type Locale } from '@/i18n/config';
import { getDictionary } from '@/i18n/dictionaries';
import { getProfile } from '@/lib/api';
import { withBuildFallback } from '@/lib/build-fallback';
import Link from 'next/link';

const focusRing =
	'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background';

/**
 * Font size at which the name spans the page's content width on one line. CSS cannot fit
 * text to a width, so it is worked out from the name's length; the display face averages
 * about 0.63em a letter in Latin and 0.84em in Cyrillic.
 */
function signatureSize(name: string): string {
	const perLetter = /[Ѐ-ӿ]/.test(name) ? 0.84 : 0.63;
	return `calc((min(100vw, 1400px) - 4rem) / ${(name.length * perLetter).toFixed(2)})`;
}

/**
 * Closes every public page: an invitation to write, the ways to reach the owner, the
 * pages, and last the name set large with the cloth band woven across its feet.
 */
export async function SiteFooter({ locale }: { locale: Locale }) {
	const t = getDictionary(locale);
	const profile = await withBuildFallback(getProfile(locale), null);
	const name = profile?.fullName ?? t.meta.siteTitle;
	const links = profile?.links ?? [];

	return (
		<footer className='mt-24 overflow-hidden border-t print:hidden'>
			<div className='container'>
				<div className='grid grid-cols-[minmax(0,1fr)] items-end gap-x-16 gap-y-10 py-14 md:py-20 lg:grid-cols-[minmax(0,1fr)_auto]'>
					<div>
						<h2 className='font-display text-[clamp(2rem,5.5vw,3.75rem)] font-bold leading-[1.02] tracking-[-0.03em] [text-wrap:balance]'>
							{t.footer.heading}
						</h2>
						<p className='mt-5 max-w-xl text-lg leading-relaxed text-muted-foreground md:text-xl md:leading-relaxed'>
							{t.footer.lead}
						</p>
						<div className='mt-8 flex flex-wrap items-center gap-x-6 gap-y-3'>
							<Button asChild size='lg' className='text-base'>
								<Link href={localeHref(locale, '/contact')}>{t.resume.contact}</Link>
							</Button>
							{profile?.email && (
								<a
									href={`mailto:${profile.email}`}
									className={`rounded-sm text-base font-medium underline decoration-anor decoration-2 underline-offset-[6px] hover:text-anor ${focusRing}`}
								>
									{profile.email}
								</a>
							)}
						</div>
					</div>

					{links.length > 0 && (
						<ul
							aria-label={t.resume.links}
							className='flex flex-wrap gap-2 lg:justify-end'
						>
							{links.map(link => {
								const Icon = linkIcons[link.kind];
								return (
									<li key={`${link.kind}-${link.url}`}>
										<a
											href={link.url}
											target='_blank'
											rel='noopener noreferrer'
											aria-label={t.linkLabels[link.kind]}
											title={t.linkLabels[link.kind]}
											className={`grid h-12 w-12 place-items-center rounded-md border transition-colors hover:border-primary hover:bg-primary hover:text-primary-foreground ${focusRing}`}
										>
											<Icon aria-hidden='true' className='h-5 w-5' />
										</a>
									</li>
								);
							})}
						</ul>
					)}
				</div>

				<div className='flex flex-wrap items-center justify-between gap-x-10 gap-y-3 border-t py-5'>
					<nav aria-label={t.footer.pages}>
						<ul className='flex flex-wrap gap-x-7'>
							{navLinks.map(nav => (
								<li key={nav.route}>
									<Link
										href={localeHref(locale, nav.route)}
										className={`inline-flex min-h-11 items-center rounded-sm text-muted-foreground transition-colors hover:text-foreground ${focusRing}`}
									>
										{t.nav[nav.key]}
									</Link>
								</li>
							))}
						</ul>
					</nav>
					<p className='text-sm text-muted-foreground'>
						© {new Date().getFullYear()}
						{profile?.location && <span lang={profile.locale}>, {profile.location}</span>}
					</p>
				</div>
			</div>

			{/* The name as a signature. It is decoration here: the same words are the page's
			    heading or the line above, so screen readers skip this copy. */}
			<div aria-hidden='true' className='select-none' style={{ fontSize: signatureSize(name) }}>
				<p
					lang={profile?.locale}
					className='container whitespace-nowrap pt-6 font-display font-bold leading-none tracking-[-0.04em]'
				>
					{name}
				</p>
				<IkatBand className='relative -mt-[0.08em] !h-[0.5em] min-h-9' />
			</div>
		</footer>
	);
}
