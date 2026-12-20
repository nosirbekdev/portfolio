import IkatBand from '@/components/shared/ikat-band';
import { JsonLd } from '@/components/shared/json-ld';
import { Button } from '@/components/ui/button';
import { CAREER_START_YEAR } from '@/constants';
import { localeHref, type Locale } from '@/i18n/config';
import { getDictionary } from '@/i18n/dictionaries';
import { getProfile, getProjects } from '@/lib/api';
import { withBuildFallback } from '@/lib/build-fallback';
import { personJsonLd } from '@/lib/seo';
import { getYearsSince } from '@/lib/utils';
import { Github } from 'lucide-react';
import Link from 'next/link';

const quietLink =
	'rounded-sm text-base font-medium underline decoration-anor decoration-2 underline-offset-[6px] hover:text-anor focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background';

/**
 * Everything here comes from the profile in the admin panel. If the API cannot be
 * reached during the build the page still prerenders, with the built-in name and
 * introduction; at runtime a failed read keeps the last good copy (lib/build-fallback.ts).
 */
export default async function HomePageComponent({ locale }: { locale: Locale }) {
	const t = getDictionary(locale);
	const [profile, projects] = await Promise.all([
		withBuildFallback(getProfile(locale), null),
		withBuildFallback(getProjects(locale), []),
	]);

	// Counted from the start year on every render, so it moves on by itself each January.
	const years = getYearsSince(profile?.careerStartYear ?? CAREER_START_YEAR);
	const name = profile?.fullName ?? t.meta.siteTitle;
	const github = profile?.links.find(link => link.kind === 'GITHUB');

	const facts = [
		{ label: t.resume.experience, value: t.resume.years(years), show: years > 0 },
		{ label: t.resume.projectCount, value: String(projects.length), show: projects.length > 0 },
		{ label: t.resume.status, value: t.resume.openToWork, show: Boolean(profile?.openToWork) },
	].filter(fact => fact.show);

	return (
		// The section spans the page so the band can run edge to edge at its own width
		// (no 100vw, which counts the scrollbar); the text sits in containers.
		<section className='w-full pb-16 pt-24 md:pt-28'>
			{profile && <JsonLd data={personJsonLd(profile, locale)} />}
			<h1
				lang={profile?.locale}
				className='hero-name container font-display text-[clamp(2rem,min(10.5vw,17vh),8.5rem)] font-bold leading-[0.98] tracking-[-0.03em] [overflow-wrap:anywhere]'
			>
				{name.split(' ').map((word, index) => (
					// A name can repeat a word, so the position keeps the keys unique.
					<span key={index} className='block'>
						{word}
					</span>
				))}
			</h1>

			<IkatBand className='hero-band mt-8 w-full md:mt-10' />

			<div className='container mt-8 grid gap-8 md:mt-10 md:grid-cols-[minmax(0,36rem)_auto] md:items-start md:justify-between'>
				<div>
					{profile && (
						<p lang={profile.locale} className='text-xl font-medium text-anor'>
							{profile.headline}
						</p>
					)}
					<p
						lang={profile?.locale}
						className='mt-3 text-lg leading-relaxed text-muted-foreground md:text-xl md:leading-relaxed'
					>
						{profile?.bio ?? t.home.intro(years)}
					</p>

					{facts.length > 0 && (
						<dl className='mt-8 flex flex-wrap gap-x-10 gap-y-4'>
							{facts.map(fact => (
								<div key={fact.label}>
									<dt className='text-sm text-muted-foreground'>{fact.label}</dt>
									<dd className='mt-1 font-display text-xl font-semibold'>{fact.value}</dd>
								</div>
							))}
						</dl>
					)}
				</div>

				<div className='flex flex-col items-start gap-5 md:items-end'>
					<div className='flex flex-wrap items-center gap-x-6 gap-y-3'>
						<Button asChild size='lg' className='text-base'>
							<Link href={localeHref(locale, '/projects')}>{t.home.viewProjects}</Link>
						</Button>
						<Link href={localeHref(locale, '/resume')} className={quietLink}>
							{t.home.resume}
						</Link>
					</div>
					{github && (
						<a
							href={github.url}
							target='_blank'
							rel='noopener noreferrer'
							className='inline-flex min-h-11 items-center gap-2 rounded-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
						>
							<Github aria-hidden='true' className='h-5 w-5' />
							{github.url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}
						</a>
					)}
				</div>
			</div>
		</section>
	);
}
