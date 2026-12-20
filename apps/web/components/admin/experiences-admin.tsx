'use client';

import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import type { AdminExperience } from '@/interfaces/admin';
import { formatDate } from '@/lib/utils';
import { useMemo } from 'react';
import {
	filledLocales,
	fromTexts,
	missingTexts,
	optionalText,
	toTexts,
	type Texts,
} from './form-helpers';
import { ResourceManager, type ResourceConfig } from './resource-manager';
import {
	Field,
	FileField,
	Panel,
	TagInput,
	Toggle,
	TranslationTabs,
	useAdminTexts,
} from './ui';

const TEXT_FIELDS = ['title', 'summary'] as const;

interface ExperienceForm {
	imageUrl: string;
	certificateUrl: string;
	url: string;
	startedAt: string;
	endedAt: string;
	isCompleted: boolean;
	sortOrder: number;
	tags: string[];
	texts: Texts<(typeof TEXT_FIELDS)[number]>;
}

// The API stores dates as whole days and may answer with a full timestamp.
const day = (value: string | null) => value?.slice(0, 10) ?? '';

export function ExperiencesAdmin() {
	const { locale, a } = useAdminTexts();

	const config = useMemo<ResourceConfig<AdminExperience, ExperienceForm>>(() => {
		const t = a.experiences;
		const monthYear = (value: string) =>
			formatDate(value, locale, { year: 'numeric', month: 'long' });

		return {
			path: 'experiences',
			texts: t,
			name: item =>
				item.translations.find(x => x.locale === locale)?.title ??
				item.translations[0]?.title ??
				item.id,
			detail: item =>
				item.startedAt
					? `${monthYear(item.startedAt)}${item.endedAt ? ` – ${monthYear(item.endedAt)}` : ''}`
					: t.undated,
			blank: items => ({
				imageUrl: '',
				certificateUrl: '',
				url: '',
				startedAt: '',
				endedAt: '',
				isCompleted: false,
				sortOrder: items.reduce((max, item) => Math.max(max, item.sortOrder + 1), 0),
				tags: [],
				texts: toTexts(TEXT_FIELDS, []),
			}),
			toForm: item => ({
				imageUrl: item.imageUrl ?? '',
				certificateUrl: item.certificateUrl ?? '',
				url: item.url ?? '',
				startedAt: day(item.startedAt),
				endedAt: day(item.endedAt),
				isCompleted: item.isCompleted,
				sortOrder: item.sortOrder,
				tags: item.tags.map(tag => tag.name),
				texts: toTexts(TEXT_FIELDS, item.translations),
			}),
			validate: form => [
				...missingTexts(form.texts, { title: t.title, summary: t.summary }),
				...(form.endedAt && !form.startedAt ? [t.startNeeded] : []),
				// Both are YYYY-MM-DD, so comparing the text compares the days.
				...(form.endedAt && form.startedAt && form.endedAt < form.startedAt ? [t.endBeforeStart] : []),
				...(form.endedAt && !form.isCompleted ? [t.isCompletedHint] : []),
			],
			toBody: form => ({
				imageUrl: optionalText(form.imageUrl),
				certificateUrl: optionalText(form.certificateUrl),
				url: optionalText(form.url),
				startedAt: form.startedAt || undefined,
				endedAt: form.endedAt || undefined,
				isCompleted: form.isCompleted,
				sortOrder: form.sortOrder,
				tags: form.tags,
				translations: fromTexts(form.texts),
			}),
			fields: (form, change, errors) => {
				const setText = (
					l: keyof ExperienceForm['texts'],
					field: (typeof TEXT_FIELDS)[number],
					value: string
				) => change({ texts: { ...form.texts, [l]: { ...form.texts[l], [field]: value } } });

				return (
					<>
						<Panel title={a.common.translations} hint={a.common.translationsHint}>
							<TranslationTabs idPrefix='experience' filled={filledLocales(form.texts)}>
								{l => (
									<>
										<Field
											id={`experience-title-${l}`}
											label={t.title}
											error={errors[`title.${l}`]}
										>
											<Input
												id={`experience-title-${l}`}
												maxLength={160}
												value={form.texts[l].title}
												onChange={event => setText(l, 'title', event.target.value)}
											/>
										</Field>
										<Field
											id={`experience-summary-${l}`}
											label={t.summary}
											error={errors[`summary.${l}`]}
										>
											<Textarea
												id={`experience-summary-${l}`}
												maxLength={1000}
												rows={5}
												value={form.texts[l].summary}
												onChange={event => setText(l, 'summary', event.target.value)}
											/>
										</Field>
									</>
								)}
							</TranslationTabs>
						</Panel>

						<Panel>
							<div className='grid gap-5 sm:grid-cols-2'>
								<Field
									id='experience-start'
									label={t.startedAt}
									error={errors.startedAt}
									optional
								>
									<Input
										id='experience-start'
										type='date'
										value={form.startedAt}
										onChange={event => change({ startedAt: event.target.value })}
									/>
								</Field>
								<Field
									id='experience-end'
									label={t.endedAt}
									error={errors.endedAt}
									optional
								>
									<Input
										id='experience-end'
										type='date'
										value={form.endedAt}
										onChange={event => change({ endedAt: event.target.value })}
									/>
								</Field>
								<div className='sm:col-span-2'>
									<Toggle
										id='experience-completed'
										label={t.isCompleted}
										hint={t.isCompletedHint}
										checked={form.isCompleted}
										onChange={isCompleted => change({ isCompleted })}
									/>
								</div>
								<Field id='experience-url' label={t.url} error={errors.url} optional>
									<Input
										id='experience-url'
										placeholder='https://'
										value={form.url}
										onChange={event => change({ url: event.target.value })}
									/>
								</Field>
								<Field
									id='experience-certificate'
									label={t.certificateUrl}
									error={errors.certificateUrl}
									optional
									className='sm:col-span-2'
								>
									<FileField
										id='experience-certificate'
										documents
										value={form.certificateUrl}
										onChange={certificateUrl => change({ certificateUrl })}
									/>
								</Field>
								<Field
									id='experience-image'
									label={t.imageUrl}
									error={errors.imageUrl}
									optional
									className='sm:col-span-2'
								>
									<FileField
										id='experience-image'
										value={form.imageUrl}
										onChange={imageUrl => change({ imageUrl })}
									/>
								</Field>
								<Field
									id='experience-tags'
									label={a.common.tags}
									error={errors.tags}
									hint={a.common.tagsHint}
									className='sm:col-span-2'
								>
									<TagInput
										id='experience-tags'
										value={form.tags}
										onChange={tags => change({ tags })}
										max={20}
									/>
								</Field>
								<Field
									id='experience-sort'
									label={a.common.sortOrder}
									error={errors.sortOrder}
									hint={a.common.sortOrderHint}
								>
									<Input
										id='experience-sort'
										type='number'
										min={0}
										max={10000}
										value={form.sortOrder}
										onChange={event => change({ sortOrder: Number(event.target.value) || 0 })}
									/>
								</Field>
							</div>
						</Panel>
					</>
				);
			},
		};
	}, [a, locale]);

	return <ResourceManager config={config} />;
}
