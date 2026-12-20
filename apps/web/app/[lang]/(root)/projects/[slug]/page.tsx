import { Avatar } from '@/components/shared/avatar';
import { JsonLd } from '@/components/shared/json-ld';
import { DEFAULT_LOCALE, localeHref, LOCALES, type Locale } from '@/i18n/config';
import { getDictionary } from '@/i18n/dictionaries';
import type { Project } from '@/interfaces/content';
import { getProfile, getProject, getProjectSlugs } from '@/lib/api';
import { withBuildFallback } from '@/lib/build-fallback';
import { absoluteAsset, absoluteUrl, pageMetadata } from '@/lib/seo';
import { formatDate, getReadingTime, isLocalImage } from '@/lib/utils';
import { ArrowLeft, ArrowUpRight } from 'lucide-react';
import { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import Markdown from 'react-markdown';
import ShareBtns from '../../_components/share-btns';

// No revalidate here: API reads are cached for five minutes (lib/api.ts) and refreshed
// sooner when the API reports a change.

interface PageProps {
	params: { lang: Locale; slug: string };
}

/**
 * Prerenders every published project. If the API cannot be listed during the build, no
 * project page is prerendered at all and each is rendered on its first request instead:
 * prerendering one without its content would cache a 404 that outlives the outage.
 *
 * Once listed, a project page reads its own content during the build without a fallback.
 * Should the API drop out between the two, the build fails rather than shipping that 404.
 */
export async function generateStaticParams() {
	try {
		const slugs = await getProjectSlugs();
		return slugs.map(slug => ({ slug }));
	} catch (error) {
		console.warn('[projects] Cannot list projects; their pages render on first request.', error);
		return [];
	}
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
	const project = await getProject(params.slug, params.lang);

	if (!project) return { title: getDictionary(params.lang).meta.projectNotFound };

	const path = `/projects/${project.slug}`;
	const metadata = pageMetadata({
		locale: params.lang,
		path,
		title: project.title,
		description: project.summary || getDictionary(params.lang).meta.projectsDescription,
		image: project.imageUrl,
		type: 'article',
	});

	// The API falls back to Uzbek where this language has no translation. Such a page
	// repeats another URL's text, so it points there and stays out of the index.
	if (project.locale !== params.lang) {
		return {
			...metadata,
			alternates: { canonical: localeHref(project.locale, path) },
			openGraph: { ...metadata.openGraph, url: absoluteUrl(project.locale, path) },
			robots: { index: false, follow: true },
		};
	}

	// hreflang lists only the languages the project is actually written in.
	const translated = await translatedLocales(project.slug);
	const languages: Record<string, string> = {
		'x-default': localeHref(translated.includes(DEFAULT_LOCALE) ? DEFAULT_LOCALE : project.locale, path),
	};
	for (const l of translated) languages[l] = localeHref(l, path);

	return { ...metadata, alternates: { canonical: localeHref(params.lang, path), languages } };
}

/** Languages the project has its own text in (each answer reports its real `locale`). */
async function translatedLocales(slug: string): Promise<Locale[]> {
	const versions = await Promise.all(
		LOCALES.map(l => withBuildFallback(getProject(slug, l), null))
	);
	return LOCALES.filter((l, i) => versions[i]?.locale === l);
}

function creativeWorkJsonLd(project: Project, locale: Locale, authorName: string | null) {
	const sameAs = [project.url, project.githubUrl].filter(Boolean);
	return {
		'@context': 'https://schema.org',
		'@type': 'CreativeWork',
		name: project.title,
		description: project.summary || undefined,
		// The language actually served, so this agrees with the canonical on an
		// untranslated page.
		url: absoluteUrl(project.locale, `/projects/${project.slug}`),
		inLanguage: project.locale,
		image: project.imageUrl ? absoluteAsset(project.imageUrl) : undefined,
		datePublished: project.publishedAt ?? undefined,
		genre: project.category?.label,
		keywords: project.tags.length > 0 ? project.tags.map(tag => tag.name).join(', ') : undefined,
		sameAs: sameAs.length > 0 ? sameAs : undefined,
		author: authorName
			? { '@type': 'Person', name: authorName, url: absoluteUrl(locale, '/') }
			: undefined,
	};
}

const readable = (url: string) => url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');

async function SlugPage({ params }: PageProps) {
	const [project, author] = await Promise.all([
		getProject(params.slug, params.lang),
		withBuildFallback(getProfile(params.lang), null),
	]);

	// Only a real 404 from the API gets here as null; a failed read throws.
	if (!project) notFound();

	const t = getDictionary(params.lang).projects;
	const sideHeading = 'font-display text-base font-semibold';
	const outLink =
		'group flex min-h-11 items-center gap-2 rounded-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

	const facts = [
		author && t.by(author.fullName),
		project.publishedAt && formatDate(project.publishedAt, params.lang),
		project.descriptionMd && t.readingTime(getReadingTime(project.descriptionMd)),
	].filter(Boolean);

	return (
		<div className='container'>
		<JsonLd data={creativeWorkJsonLd(project, params.lang, author?.fullName ?? null)} />
		<article className='mx-auto max-w-6xl pb-20 pt-28 md:pt-32'>
			<Link
				href={localeHref(params.lang, '/projects')}
				className='inline-flex min-h-11 items-center gap-2 rounded-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
			>
				<ArrowLeft aria-hidden='true' className='h-4 w-4' />
				{t.allProjects}
			</Link>

			<header className='mt-4 max-w-4xl'>
				{project.category && <p className='font-medium text-anor'>{project.category.label}</p>}
				{/* The API answers in Uzbek where a translation is missing. */}
				<h1
					lang={project.locale}
					className='mt-2 font-display text-[clamp(1.875rem,6.5vw,4.25rem)] font-bold leading-[1.03] tracking-[-0.03em] [overflow-wrap:anywhere] [text-wrap:balance]'
				>
					{project.title}
				</h1>
				<p
					lang={project.locale}
					className='mt-5 text-lg leading-relaxed text-muted-foreground md:text-xl md:leading-relaxed'
				>
					{project.summary}
				</p>
				{facts.length > 0 && (
					<ul className='mt-6 flex flex-wrap gap-x-8 gap-y-1 text-sm text-muted-foreground'>
						{facts.map(fact => (
							<li key={fact as string}>{fact}</li>
						))}
					</ul>
				)}
			</header>

			{project.imageUrl && (
				<Image
					src={project.imageUrl}
					alt=''
					width={1280}
					height={800}
					priority
					// Addresses typed in the admin panel are shown as they are; the optimizer only
					// serves this site's own uploads.
					unoptimized={!isLocalImage(project.imageUrl)}
					sizes='(max-width: 1152px) 100vw, 1152px'
					className='mt-10 h-auto w-full rounded-xl border'
				/>
			)}

			<div className='mt-12 grid grid-cols-[minmax(0,1fr)] gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,1fr)_18rem]'>
				<div className='min-w-0'>
					{project.descriptionMd ? (
						<section aria-labelledby='project-about'>
							<h2
								id='project-about'
								className='font-display text-2xl font-semibold tracking-[-0.02em]'
							>
								{t.aboutProject}
							</h2>
							{/* react-markdown renders no raw HTML, so stored text cannot inject markup. */}
							<div
								lang={project.locale}
								className='prose prose-lg mt-5 max-w-[68ch] break-words dark:prose-invert prose-pre:overflow-x-auto prose-headings:font-display prose-headings:tracking-[-0.02em] prose-a:decoration-anor prose-a:decoration-2 prose-a:underline-offset-4'
							>
								<Markdown>{project.descriptionMd}</Markdown>
							</div>
						</section>
					) : null}
				</div>

				<aside className='min-w-0 space-y-9 lg:sticky lg:top-28 lg:self-start'>
					{(project.url || project.githubUrl) && (
						<section>
							<h2 className={sideHeading}>{t.links}</h2>
							<ul className='mt-2 divide-y border-y'>
								{project.url && (
									<li>
										<a href={project.url} target='_blank' rel='noopener noreferrer' className={outLink}>
											<span className='min-w-0 flex-1 py-2'>
												<span className='block text-sm font-normal text-muted-foreground'>
													{t.openSite}
												</span>
												<span className='block truncate'>{readable(project.url)}</span>
											</span>
											<ArrowUpRight
												aria-hidden='true'
												className='h-5 w-5 flex-none text-muted-foreground group-hover:text-foreground'
											/>
										</a>
									</li>
								)}
								{project.githubUrl && (
									<li>
										<a
											href={project.githubUrl}
											target='_blank'
											rel='noopener noreferrer'
											className={outLink}
										>
											<span className='min-w-0 flex-1 py-2'>
												<span className='block text-sm font-normal text-muted-foreground'>
													{t.code}
												</span>
												<span className='block truncate'>{readable(project.githubUrl)}</span>
											</span>
											<ArrowUpRight
												aria-hidden='true'
												className='h-5 w-5 flex-none text-muted-foreground group-hover:text-foreground'
											/>
										</a>
									</li>
								)}
							</ul>
						</section>
					)}

					{project.tags.length > 0 && (
						<section>
							<h2 className={sideHeading}>{t.technologies}</h2>
							<ul className='mt-3 flex flex-wrap gap-2'>
								{project.tags.map(tag => (
									<li key={tag.slug} className='rounded-sm border px-2.5 py-1 text-sm font-medium'>
										{tag.name}
									</li>
								))}
							</ul>
						</section>
					)}

					<section>
						<h2 className={sideHeading}>{t.share}</h2>
						<ShareBtns />
					</section>
				</aside>
			</div>

			{author && (
				<footer className='mt-16 flex flex-wrap items-center gap-6 border-t pt-10'>
					<Avatar
						name={author.fullName}
						src={author.avatarUrl}
						size={96}
						className='h-24 w-24 flex-none rounded-xl border'
						monogramClassName='text-3xl'
					/>
					<div className='min-w-0 flex-1 basis-72'>
						<p lang={author.locale} className='font-display text-2xl font-semibold tracking-[-0.02em]'>
							{author.fullName}
						</p>
						<p lang={author.locale} className='mt-2 line-clamp-2 max-w-2xl text-muted-foreground'>
							{author.bio}
						</p>
					</div>
					<Link
						href={localeHref(params.lang, '/resume')}
						className='inline-flex min-h-11 items-center gap-1.5 rounded-sm font-medium underline decoration-anor decoration-2 underline-offset-[6px] hover:text-anor focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
					>
						{getDictionary(params.lang).nav.resume}
						<ArrowUpRight aria-hidden='true' className='h-4 w-4' />
					</Link>
				</footer>
			)}
		</article>
		</div>
	);
}

export default SlugPage;
