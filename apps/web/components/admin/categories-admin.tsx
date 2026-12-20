'use client';

import { Input } from '@/components/ui/input';
import type { AdminCategory } from '@/interfaces/admin';
import { useMemo } from 'react';
import {
	filledLocales,
	fromTexts,
	missingTexts,
	slugFromTitle,
	toTexts,
	type Texts,
} from './form-helpers';
import { ResourceManager, type ResourceConfig } from './resource-manager';
import { Field, Panel, TranslationTabs, useAdminTexts } from './ui';

const TEXT_FIELDS = ['label'] as const;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

// A saved category keeps its address; a new one takes it from the Uzbek name.
const slugOf = (form: CategoryForm) => form.slug || slugFromTitle(form.texts.uz.label);

interface CategoryForm {
	slug: string;
	sortOrder: number;
	texts: Texts<'label'>;
}

export function CategoriesAdmin() {
	const { locale, a } = useAdminTexts();

	const config = useMemo<ResourceConfig<AdminCategory, CategoryForm>>(() => {
		const t = a.categories;
		return {
			path: 'categories',
			texts: t,
			name: item =>
				item.translations.find(x => x.locale === locale)?.label ??
				item.translations[0]?.label ??
				item.slug,
			detail: item => item.slug,
			blank: items => ({
				slug: '',
				sortOrder: items.reduce((max, item) => Math.max(max, item.sortOrder + 1), 0),
				texts: toTexts(TEXT_FIELDS, []),
			}),
			toForm: item => ({
				slug: item.slug,
				sortOrder: item.sortOrder,
				texts: toTexts(TEXT_FIELDS, item.translations),
			}),
			validate: form => [
				...(SLUG.test(slugOf(form)) ? [] : [a.projects.slugMissing]),
				...missingTexts(form.texts, { label: t.label }),
			],
			toBody: form => ({
				slug: slugOf(form),
				sortOrder: form.sortOrder,
				translations: fromTexts(form.texts),
			}),
			fields: (form, change, errors) => (
				<>
					<Panel title={a.common.translations} hint={a.common.translationsHint}>
						<TranslationTabs idPrefix='category' filled={filledLocales(form.texts)}>
							{l => (
								<Field
									id={`category-label-${l}`}
									label={t.label}
									error={errors[`label.${l}`]}
								>
									<Input
										id={`category-label-${l}`}
										maxLength={80}
										value={form.texts[l].label}
										onChange={event =>
											change({ texts: { ...form.texts, [l]: { label: event.target.value } } })
										}
									/>
								</Field>
							)}
						</TranslationTabs>
					</Panel>
					<Panel>
						<div className='grid gap-5 sm:grid-cols-2'>
							<Field
								id='category-slug'
								label={t.slug}
								hint={a.projects.slugHint}
								error={errors.slug}
							>
								<Input
									id='category-slug'
									readOnly
									value={slugOf(form)}
									className='bg-muted text-muted-foreground'
								/>
							</Field>
							<Field
								id='category-sort'
								label={a.common.sortOrder}
								hint={a.common.sortOrderHint}
								error={errors.sortOrder}
							>
								<Input
									id='category-sort'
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
			),
		};
	}, [a, locale]);

	return <ResourceManager config={config} />;
}
