'use client';

import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import type { AdminCategory, AdminProject } from '@/interfaces/admin';
import { useMemo } from 'react';
import {
	filledLocales,
	fromTexts,
	missingTexts,
	optionalText,
	slugFromTitle,
	toTexts,
	type Texts,
} from './form-helpers';
import { ResourceManager, type ResourceConfig } from './resource-manager';
import {
	controlClass,
	Field,
	FileField,
	Panel,
	TagInput,
	TranslationTabs,
	useAdminTexts,
	useResource,
} from './ui';

const TEXT_FIELDS = ['title', 'summary', 'descriptionMd'] as const;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

// A saved project keeps its address; a new one takes it from the Uzbek title.
const slugOf = (form: ProjectForm) => form.slug || slugFromTitle(form.texts.uz.title);

interface ProjectForm {
	/** Empty while the project is new: the address is then made from the Uzbek title. */
	slug: string;
	imageUrl: string;
	url: string;
	githubUrl: string;
	categoryId: string;
	sortOrder: number;
	tags: string[];
	texts: Texts<(typeof TEXT_FIELDS)[number]>;
}

export function ProjectsAdmin() {
	const { locale, a } = useAdminTexts();
	const categories = useResource<AdminCategory[]>('categories');

	const config = useMemo<ResourceConfig<AdminProject, ProjectForm>>(() => {
		const t = a.projects;
		const titleOf = (item: AdminProject) =>
			item.translations.find(x => x.locale === locale)?.title ??
			item.translations[0]?.title ??
			item.slug;

		return {
			path: 'projects',
			texts: t,
			name: titleOf,
			detail: item => `/${item.slug}`,
			blank: items => ({
				slug: '',
				imageUrl: '',
				url: '',
				githubUrl: '',
				categoryId: '',
				sortOrder: items.reduce((max, item) => Math.max(max, item.sortOrder + 1), 0),
				tags: [],
				texts: toTexts(TEXT_FIELDS, []),
			}),
			toForm: item => ({
				slug: item.slug,
				imageUrl: item.imageUrl ?? '',
				url: item.url ?? '',
				githubUrl: item.githubUrl ?? '',
				categoryId: item.categoryId ?? '',
				sortOrder: item.sortOrder,
				tags: item.tags.map(tag => tag.name),
				texts: toTexts(TEXT_FIELDS, item.translations),
			}),
			validate: form => [
				...(SLUG.test(slugOf(form)) ? [] : [t.slugMissing]),
				...missingTexts(form.texts, { title: t.title, summary: t.summary }),
			],
			toBody: form => ({
				slug: slugOf(form),
				imageUrl: optionalText(form.imageUrl),
				url: optionalText(form.url),
				githubUrl: optionalText(form.githubUrl),
				categoryId: form.categoryId || undefined,
				sortOrder: form.sortOrder,
				tags: form.tags,
				translations: fromTexts(form.texts, ['descriptionMd']),
			}),
			fields: (form, change, errors) => {
				const setText = (
					l: keyof ProjectForm['texts'],
					field: (typeof TEXT_FIELDS)[number],
					value: string
				) => change({ texts: { ...form.texts, [l]: { ...form.texts[l], [field]: value } } });

				return (
					<>
						<Panel title={a.common.translations} hint={a.common.translationsHint}>
							<TranslationTabs idPrefix='project' filled={filledLocales(form.texts)}>
								{l => (
									<>
										<Field
											id={`project-title-${l}`}
											label={t.title}
											error={errors[`title.${l}`]}
										>
											<Input
												id={`project-title-${l}`}
												maxLength={160}
												value={form.texts[l].title}
												onChange={event => setText(l, 'title', event.target.value)}
											/>
										</Field>
										<Field
											id={`project-summary-${l}`}
											label={t.summary}
											error={errors[`summary.${l}`]}
										>
											<Textarea
												id={`project-summary-${l}`}
												maxLength={1000}
												rows={3}
												value={form.texts[l].summary}
												onChange={event => setText(l, 'summary', event.target.value)}
											/>
										</Field>
										<Field
											id={`project-description-${l}`}
											label={t.description}
											error={errors[`descriptionMd.${l}`]}
											optional
										>
											<Textarea
												id={`project-description-${l}`}
												maxLength={20000}
												rows={10}
												className='font-firacode text-[0.8125rem]'
												value={form.texts[l].descriptionMd}
												onChange={event => setText(l, 'descriptionMd', event.target.value)}
											/>
										</Field>
									</>
								)}
							</TranslationTabs>
						</Panel>

						<Panel>
							<div className='grid gap-5 sm:grid-cols-2'>
								<Field id='project-slug' label={t.slug} hint={t.slugHint} error={errors.slug}>
									<Input
										id='project-slug'
										readOnly
										value={slugOf(form)}
										className='bg-muted text-muted-foreground'
									/>
								</Field>
								<Field id='project-category' label={t.category} error={errors.categoryId}>
									<select
										id='project-category'
										className={`${controlClass} h-10`}
										value={form.categoryId}
										onChange={event => change({ categoryId: event.target.value })}
									>
										<option value=''>{t.noCategory}</option>
										{(categories.data ?? []).map(category => (
											<option key={category.id} value={category.id}>
												{category.translations.find(x => x.locale === locale)?.label ??
													category.translations[0]?.label ??
													category.slug}
											</option>
										))}
									</select>
								</Field>
								<Field id='project-url' label={t.url} error={errors.url} optional>
									<Input
										id='project-url'
										type='url'
										placeholder='https://'
										value={form.url}
										onChange={event => change({ url: event.target.value })}
									/>
								</Field>
								<Field id='project-github' label={t.githubUrl} error={errors.githubUrl} optional>
									<Input
										id='project-github'
										type='url'
										placeholder='https://github.com/'
										value={form.githubUrl}
										onChange={event => change({ githubUrl: event.target.value })}
									/>
								</Field>
								<Field
									id='project-image'
									label={t.imageUrl}
									error={errors.imageUrl}
									optional
									className='sm:col-span-2'
								>
									<FileField
										id='project-image'
										value={form.imageUrl}
										onChange={imageUrl => change({ imageUrl })}
									/>
								</Field>
								<Field
									id='project-tags'
									label={a.common.tags}
									error={errors.tags}
									hint={a.common.tagsHint}
									className='sm:col-span-2'
								>
									<TagInput
										id='project-tags'
										value={form.tags}
										onChange={tags => change({ tags })}
										max={20}
									/>
								</Field>
								<Field
									id='project-sort'
									label={a.common.sortOrder}
									hint={a.common.sortOrderHint}
									error={errors.sortOrder}
								>
									<Input
										id='project-sort'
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
	}, [a, locale, categories.data]);

	return <ResourceManager config={config} />;
}
