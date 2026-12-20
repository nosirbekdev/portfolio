import { localeHref, type Locale } from '@/i18n/config';
import { getDictionary } from '@/i18n/dictionaries';
import type { Project } from '@/interfaces/content';
import { isLocalImage } from '@/lib/utils';
import { ArrowUpRight } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';

interface ProjectCardProps {
	project: Project;
	locale: Locale;
	/** The first cards are above the fold, so their images load at once. */
	priority?: boolean;
}

/** One project in a grid: the whole card opens its page, the site link sits beside it. */
export function ProjectCard({ project, locale, priority }: ProjectCardProps) {
	const t = getDictionary(locale).projects;

	return (
		<article className='group relative flex h-full flex-col'>
			<div className='relative aspect-[16/10] overflow-hidden rounded-lg border bg-secondary'>
				{project.imageUrl ? (
					<Image
						src={project.imageUrl}
						alt=''
						fill
						priority={priority}
						sizes='(max-width: 768px) 100vw, 50vw'
						// Only this site's uploads go through the optimizer; typed-in addresses load as is.
						unoptimized={!isLocalImage(project.imageUrl)}
						className='object-cover object-top transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transition-none'
					/>
				) : (
					<span
						aria-hidden='true'
						className='grid h-full place-items-center font-display text-4xl font-bold text-muted-foreground/40'
					>
						{project.title.charAt(0)}
					</span>
				)}
			</div>

			<div className='flex flex-1 flex-col pt-5'>
				{project.category && (
					<p className='text-sm font-medium text-anor'>{project.category.label}</p>
				)}
				{/* The API answers in Uzbek where a translation is missing. */}
				<h2 lang={project.locale} className='mt-1 font-display text-2xl font-semibold tracking-[-0.02em]'>
					<Link
						href={localeHref(locale, `/projects/${project.slug}`)}
						className='rounded-sm after:absolute after:inset-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-background'
					>
						{project.title}
					</Link>
				</h2>
				<p lang={project.locale} className='mt-2 line-clamp-3 leading-relaxed text-muted-foreground'>
					{project.summary}
				</p>

				{project.tags.length > 0 && (
					<p className='mt-4 line-clamp-1 text-sm text-muted-foreground'>
						{project.tags.map(tag => tag.name).join(', ')}
					</p>
				)}

				{project.url && (
					<a
						href={project.url}
						target='_blank'
						rel='noopener noreferrer'
						className='relative z-10 mt-4 inline-flex min-h-11 items-center gap-1.5 self-start rounded-sm font-medium underline decoration-anor decoration-2 underline-offset-[6px] hover:text-anor focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
					>
						{t.openSite}
						<ArrowUpRight aria-hidden='true' className='h-4 w-4' />
					</a>
				)}
			</div>
		</article>
	);
}
