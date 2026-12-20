import { Avatar } from '@/components/shared/avatar';
import IkatBand from '@/components/shared/ikat-band';
import { linkIcons } from '@/components/shared/link-icons';
import { Button } from '@/components/ui/button';
import { localeHref, type Locale } from '@/i18n/config';
import { getDictionary } from '@/i18n/dictionaries';
import type { Experience, Project } from '@/interfaces/content';
import type { ProfileCardData } from '@/interfaces/profile';
import { formatDate, getYearsSince } from '@/lib/utils';
import { ArrowUpRight, Download, Mail, MapPin, Phone, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { Fragment } from 'react';
import { ClampText } from './clamp-text';
import { CopyLink } from './copy-link';
import { PrintButton } from './print-button';
import { SaveContact } from './save-contact';

const quietAction =
	'inline-flex min-h-11 items-center gap-2 rounded-sm text-[0.9375rem] text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';
const textLink =
	'rounded-sm underline decoration-anor decoration-2 underline-offset-4 hover:text-anor focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';
// Headings stay on the page with the entry that follows them when printed.
const sectionHeading =
	'font-display text-xl font-semibold tracking-[-0.02em] print:break-after-avoid print:text-lg';
const sideHeading = 'font-display text-base font-semibold print:break-after-avoid';

/** Labels for the project description toggle; the dictionaries belong to the whole site. */
const clampLabels: Record<Locale, { more: string; less: string }> = {
	uz: { more: 'Batafsil', less: 'Yigʻish' },
	ru: { more: 'Подробнее', less: 'Свернуть' },
	en: { more: 'Show more', less: 'Show less' },
};

/**
 * Lets an address wrap only after "/", "@" or ".", so "linkedin.com/in/" + "nosirbekdev"
 * breaks between its parts instead of in the middle of the name.
 */
function breakable(text: string): React.ReactNode {
	return text.split(/(?<=[/@.])/).map((part, index, parts) => {
		// Never strand a bare ending on its own line ("gmail." / "com").
		const strands = /^[a-z]{2,4}$/i.test(part) && parts[index - 1]?.endsWith('.');
		return (
			<Fragment key={index}>
				{index > 0 && !strands && <wbr />}
				{part}
			</Fragment>
		);
	});
}

/** "https://github.com/name/" reads as "github.com/name"; a mailto: link as its address. */
function readable(url: string): string {
	return url.replace(/^mailto:/, '').replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
}

interface ResumeProps {
	profile: ProfileCardData;
	/** The page's language; the profile's own texts may have fallen back to Uzbek. */
	locale: Locale;
	projects: Project[];
	experiences: Experience[];
}

/**
 * The whole résumé on one sheet: who, how to reach them, what they know, where they
 * worked and studied, and what they built. Laid out to print cleanly on paper.
 */
export function Resume({ profile, locale, projects, experiences }: ResumeProps) {
	const t = getDictionary(locale);
	const years = getYearsSince(profile.careerStartYear);
	const monthYear = (value: string) => formatDate(value, locale, { year: 'numeric', month: 'long' });
	// A response cached before this field existed has none.
	const languages = profile.languages ?? [];
	// Undated entries are free-form introductions; the summary above already covers that.
	const history = experiences.filter(item => item.startedAt);

	const contact: { key: string; icon: LucideIcon; label: string; text: string; href?: string }[] = [
		...(profile.phone
			? [
					{
						key: 'phone',
						icon: Phone,
						label: t.resume.phone,
						text: profile.phone,
						href: `tel:${profile.phone.replace(/[^+0-9]/g, '')}`,
					},
				]
			: []),
		...(profile.email
			? [{ key: 'email', icon: Mail, label: t.contact.email, text: profile.email, href: `mailto:${profile.email}` }]
			: []),
		{ key: 'location', icon: MapPin, label: t.resume.location, text: profile.location },
		...profile.links
			.filter(link => link.kind !== 'EMAIL')
			.map(link => ({
				key: `${link.kind}-${link.url}`,
				icon: linkIcons[link.kind],
				label: t.linkLabels[link.kind],
				text: readable(link.url),
				href: link.url,
			})),
	];

	return (
		<article className='mx-auto w-full max-w-5xl overflow-hidden rounded-xl border bg-white shadow-[0_24px_48px_-32px_hsl(var(--foreground)/0.45)] dark:bg-secondary print:max-w-none print:rounded-none print:border-0 print:shadow-none'>
			<IkatBand className='!h-16 sm:!h-20 print:!h-9' />

			<header className='px-5 pb-8 sm:px-8 md:px-12 md:pb-10 print:px-0 print:pb-5'>
				<Avatar
					name={profile.fullName}
					src={profile.avatarUrl}
					size={128}
					className='-mt-10 h-28 w-28 rounded-xl border-4 border-white dark:border-secondary sm:-mt-12 sm:h-32 sm:w-32 print:-mt-8 print:h-24 print:w-24 print:border-white'
					monogramClassName='text-3xl sm:text-4xl'
				/>

				<div className='mt-6 flex flex-wrap items-end justify-between gap-x-10 gap-y-6 print:mt-4'>
					<div lang={profile.locale} className='min-w-0'>
						<h1 className='font-display text-[clamp(2rem,6.5vw,3.75rem)] font-bold print:text-[2.75rem] leading-[1.02] tracking-[-0.03em] [overflow-wrap:anywhere] [text-wrap:balance]'>
							{profile.fullName}
						</h1>
						<p className='mt-3 text-xl font-medium text-anor'>{profile.headline}</p>
					</div>

					<dl className='flex flex-wrap gap-x-10 gap-y-3'>
						{years > 0 && (
							<div>
								<dt className='text-sm text-muted-foreground'>{t.resume.experience}</dt>
								<dd className='mt-0.5 font-display text-lg font-semibold'>{t.resume.years(years)}</dd>
							</div>
						)}
						{projects.length > 0 && (
							<div>
								<dt className='text-sm text-muted-foreground'>{t.resume.projectCount}</dt>
								<dd className='mt-0.5 font-display text-lg font-semibold'>{projects.length}</dd>
							</div>
						)}
						{profile.openToWork && (
							<div>
								<dt className='text-sm text-muted-foreground'>{t.resume.status}</dt>
								<dd className='mt-0.5 flex items-center gap-2 font-display text-lg font-semibold'>
									<span
										aria-hidden='true'
										className='h-2 w-2 flex-none rounded-full bg-[var(--thread-emerald)]'
									/>
									{t.resume.openToWork}
								</dd>
							</div>
						)}
					</dl>
				</div>

				{/* Things to do with the résumé; none of them belong on the printed sheet. */}
				<div className='mt-8 flex flex-wrap items-center gap-x-6 gap-y-3 print:hidden'>
					<div className='flex flex-wrap gap-3'>
						{profile.resumeUrl && (
							<Button asChild size='lg' className='text-base max-sm:w-full'>
								<a href={profile.resumeUrl} target='_blank' rel='noopener noreferrer'>
									<Download aria-hidden='true' className='mr-2 h-4 w-4' />
									{t.resume.downloadPdf}
								</a>
							</Button>
						)}
						<Button asChild size='lg' variant='outline' className='text-base max-sm:w-full'>
							<Link href={localeHref(locale, '/contact')}>{t.resume.contact}</Link>
						</Button>
					</div>
					<PrintButton label={t.resume.print} className={quietAction} />
					<SaveContact card={profile} label={t.resume.saveContact} className={quietAction} />
					<CopyLink
						label={t.projects.copyLink}
						copied={t.projects.linkCopied}
						className={quietAction}
					/>
				</div>
			</header>

			<div className='grid grid-cols-[minmax(0,1fr)] border-t lg:grid-cols-[19rem_minmax(0,1fr)] print:grid-cols-[13.5rem_minmax(0,1fr)]'>
				<aside className='space-y-9 px-5 py-8 sm:px-8 lg:border-r lg:py-10 lg:pl-12 lg:pr-7 print:space-y-6 print:border-r print:py-5 print:pl-0 print:pr-5'>
					<section aria-labelledby='resume-contact'>
						<h2 id='resume-contact' className={sideHeading}>
							{t.resume.links}
						</h2>
						<ul className='mt-3 space-y-3 print:space-y-2'>
							{contact.map(item => (
								<li key={item.key} className='flex gap-3'>
									<item.icon aria-hidden='true' className='mt-0.5 h-[1.125rem] w-[1.125rem] flex-none text-anor' />
									<span className='min-w-0'>
										<span className='block text-sm text-muted-foreground'>{item.label}</span>
										{item.href ? (
											<a
												href={item.href}
												target={item.href.startsWith('http') ? '_blank' : undefined}
												rel='noopener noreferrer'
												className='block rounded-sm font-medium [overflow-wrap:break-word] hover:text-anor focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
											>
												{breakable(item.text)}
											</a>
										) : (
											<span lang={profile.locale} className='block font-medium'>
												{item.text}
											</span>
										)}
									</span>
								</li>
							))}
						</ul>
					</section>

					{profile.skills.length > 0 && (
						<section aria-labelledby='resume-skills'>
							<h2 id='resume-skills' className={sideHeading}>
								{t.about.skills}
							</h2>
							<ul className='mt-3 flex flex-wrap gap-2'>
								{profile.skills.map(skill => (
									<li key={skill} className='rounded-sm border px-2.5 py-1 text-sm font-medium'>
										{skill}
									</li>
								))}
							</ul>
						</section>
					)}

					{languages.length > 0 && (
						<section aria-labelledby='resume-languages'>
							<h2 id='resume-languages' className={sideHeading}>
								{t.resume.languages}
							</h2>
							<ul lang={profile.locale} className='mt-3 space-y-1.5 font-medium'>
								{languages.map(language => (
									<li key={language}>{language}</li>
								))}
							</ul>
						</section>
					)}
				</aside>

				<div className='space-y-12 px-5 py-8 sm:px-8 md:px-12 lg:py-10 print:space-y-6 print:py-5 print:pl-6 print:pr-0'>
					<section aria-labelledby='resume-summary'>
						<h2 id='resume-summary' className={sectionHeading}>
							{t.resume.summary}
						</h2>
						<p lang={profile.locale} className='mt-4 max-w-[62ch] text-lg leading-relaxed print:mt-2 print:max-w-none print:text-base'>
							{profile.bio}
						</p>
					</section>

					{history.length > 0 && (
						<section aria-labelledby='resume-history'>
							<h2 id='resume-history' className={sectionHeading}>
								{t.resume.journey}
							</h2>
							<ol className='mt-2 print:mt-0'>
								{history.map(item => (
									<li key={item.id} className='border-b py-6 last:border-b-0 print:break-inside-avoid print:py-3'>
										<p className='text-sm font-medium text-anor'>
											{monthYear(item.startedAt!)}
											{' – '}
											{item.endedAt
												? monthYear(item.endedAt)
												: item.isCompleted
													? t.about.completed
													: t.about.present}
										</p>
										{/* The API answers in Uzbek where a translation is missing. */}
										<div lang={item.locale}>
											<h3 className='mt-1 font-display text-lg font-semibold'>{item.title}</h3>
											<p className='mt-2 max-w-[62ch] leading-relaxed text-muted-foreground print:max-w-none print:leading-normal'>
												{item.summary}
											</p>
										</div>
										{item.tags.length > 0 && (
											<p className='mt-3 text-sm font-medium print:mt-1.5'>
												{item.tags.map(tag => tag.name).join(', ')}
											</p>
										)}
										{(item.certificateUrl || item.url) && (
											<p className='mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm print:hidden'>
												{item.certificateUrl && (
													<a
														href={item.certificateUrl}
														target='_blank'
														rel='noopener noreferrer'
														className={textLink}
													>
														{t.about.certificate}
													</a>
												)}
												{item.url && (
													<a href={item.url} target='_blank' rel='noopener noreferrer' className={textLink}>
														{t.about.viewCourse}
													</a>
												)}
											</p>
										)}
									</li>
								))}
							</ol>
						</section>
					)}

					{projects.length > 0 && (
						<section aria-labelledby='resume-projects'>
							<h2 id='resume-projects' className={sectionHeading}>
								{t.meta.projects}
							</h2>
							<ul className='mt-2 print:mt-0'>
								{projects.map(project => (
									<li key={project.slug} className='border-b py-6 last:border-b-0 print:break-inside-avoid print:py-3'>
										<h3 lang={project.locale} className='font-display text-lg font-semibold'>
											<Link
												href={localeHref(locale, `/projects/${project.slug}`)}
												className='group inline-flex items-center gap-1.5 rounded-sm hover:text-anor focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
											>
												{project.title}
												<ArrowUpRight
													aria-hidden='true'
													className='h-4 w-4 text-muted-foreground group-hover:text-anor print:hidden'
												/>
											</Link>
										</h3>
										<ClampText
											lang={project.locale}
											more={clampLabels[locale].more}
											less={clampLabels[locale].less}
											className='mt-2 max-w-[62ch] leading-relaxed text-muted-foreground print:max-w-none print:leading-normal'
										>
											{project.summary}
										</ClampText>
										{project.tags.length > 0 && (
											<p className='mt-3 text-sm font-medium print:mt-1.5'>
												{project.tags.map(tag => tag.name).join(', ')}
											</p>
										)}
										{(project.url || project.githubUrl) && (
											<p className='mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm print:mt-1.5'>
												{project.url && (
													<a
														href={project.url}
														target='_blank'
														rel='noopener noreferrer'
														className={`${textLink} [overflow-wrap:break-word]`}
													>
														{breakable(readable(project.url))}
													</a>
												)}
												{project.githubUrl && (
													<a
														href={project.githubUrl}
														target='_blank'
														rel='noopener noreferrer'
														className={`${textLink} [overflow-wrap:break-word]`}
													>
														{breakable(readable(project.githubUrl))}
													</a>
												)}
											</p>
										)}
									</li>
								))}
							</ul>
						</section>
					)}
				</div>
			</div>
		</article>
	);
}
