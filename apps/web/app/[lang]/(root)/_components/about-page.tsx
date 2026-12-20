import { PageTitle } from '@/components/shared/page-title';
import { Button } from '@/components/ui/button';
import type { Locale } from '@/i18n/config';
import { getDictionary } from '@/i18n/dictionaries';
import type { Experience } from '@/interfaces/content';
import { formatDate, isLocalImage } from '@/lib/utils';
import { ArrowUpRight } from 'lucide-react';
import Image from 'next/image';

interface AboutPageComponentProps {
	cards: Experience[];
	locale: Locale;
}

function Tags({ item }: { item: Experience }) {
	if (item.tags.length === 0) return null;
	return (
		<ul className='mt-5 flex flex-wrap gap-2'>
			{item.tags.map(tag => (
				<li key={tag.slug} className='rounded-sm border px-2.5 py-1 text-sm font-medium'>
					{tag.name}
				</li>
			))}
		</ul>
	);
}

/**
 * Undated entries are the introduction and come first as plain text; dated ones follow
 * as a timeline, each with its dates in the left column.
 */
export function AboutPageComponent({ cards, locale }: AboutPageComponentProps) {
	const t = getDictionary(locale);
	const monthYear = (value: string) =>
		formatDate(value, locale, { year: 'numeric', month: 'long' });

	const intro = cards.filter(item => !item.startedAt);
	const dated = cards.filter(item => item.startedAt);

	return (
		<div className='container pb-20'>
			<PageTitle title={t.meta.about} />

			{cards.length === 0 && (
				<p className='rounded-lg border border-dashed p-10 text-center text-lg text-muted-foreground'>
					{t.about.empty}
				</p>
			)}

			{intro.map(item => (
				// The API answers in Uzbek where a translation is missing.
				<section key={item.id} lang={item.locale} className='max-w-3xl pb-14'>
					<p className='text-xl leading-relaxed md:text-2xl md:leading-relaxed'>{item.summary}</p>
					<Tags item={item} />
				</section>
			))}

			{dated.length > 0 && (
				<section aria-labelledby='about-journey'>
					<h2
						id='about-journey'
						className='border-t pt-10 font-display text-2xl font-semibold tracking-[-0.02em] md:text-3xl'
					>
						{t.resume.journey}
					</h2>

					<ol className='mt-4'>
						{dated.map(item => (
							<li
								key={item.id}
								className='grid gap-x-10 gap-y-3 border-b py-10 last:border-b-0 md:grid-cols-[13rem_minmax(0,1fr)]'
							>
								<p className='font-medium text-anor md:pt-1.5'>
									{monthYear(item.startedAt!)}
									{' – '}
									{item.endedAt
										? monthYear(item.endedAt)
										: item.isCompleted
											? t.about.completed
											: t.about.present}
								</p>

								<div lang={item.locale} className='max-w-2xl'>
									<h3 className='font-display text-2xl font-semibold tracking-[-0.02em]'>
										{item.title}
									</h3>
									<p className='mt-3 text-lg leading-relaxed text-muted-foreground'>{item.summary}</p>
									<Tags item={item} />

									{(item.certificateUrl || item.url) && (
										<div lang={locale} className='mt-6 flex flex-wrap items-center gap-x-6 gap-y-3'>
											{item.certificateUrl && (
												<Button asChild variant='outline'>
													<a href={item.certificateUrl} target='_blank' rel='noopener noreferrer'>
														{t.about.certificate}
													</a>
												</Button>
											)}
											{item.url && (
												<a
													href={item.url}
													target='_blank'
													rel='noopener noreferrer'
													className='inline-flex min-h-11 items-center gap-1.5 rounded-sm font-medium underline decoration-anor decoration-2 underline-offset-[6px] hover:text-anor focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
												>
													{t.about.viewCourse}
													<ArrowUpRight aria-hidden='true' className='h-4 w-4' />
												</a>
											)}
										</div>
									)}

									{item.imageUrl && (
										<Image
											src={item.imageUrl}
											alt={item.title}
											width={560}
											height={350}
											sizes='(max-width: 768px) 100vw, 560px'
											unoptimized={!isLocalImage(item.imageUrl)}
											className='mt-6 h-auto w-full max-w-md rounded-lg border object-cover'
										/>
									)}
								</div>
							</li>
						))}
					</ol>
				</section>
			)}
		</div>
	);
}
