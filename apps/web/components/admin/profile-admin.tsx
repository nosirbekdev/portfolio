'use client';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { LINK_KINDS } from '@/i18n/admin';
import { getDictionary } from '@/i18n/dictionaries';
import type { AdminProfile } from '@/interfaces/admin';
import type { LinkKind, Locale } from '@/interfaces/profile';
import { formatDate, formatUzPhone, getYearsSince } from '@/lib/utils';
import { Plus, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { adminFetch } from './api';
import {
	filledLocales,
	fromTexts,
	missingTexts,
	optionalText,
	saveErrors,
	type FieldErrors,
	toTexts,
	type Texts,
} from './form-helpers';
import {
	controlClass,
	ErrorList,
	Field,
	FileField,
	LoadState,
	PageHeader,
	Panel,
	SaveBar,
	TagInput,
	Toggle,
	TranslationTabs,
	useAdminTexts,
	useResource,
	useSaveProblems,
	useUnsavedGuard,
} from './ui';

const TEXT_FIELDS = ['fullName', 'headline', 'bio', 'location', 'resumeUrl'] as const;
type TextField = (typeof TEXT_FIELDS)[number];

interface ProfileForm {
	avatarUrl: string;
	email: string;
	phone: string;
	careerStartYear: number;
	openToWork: boolean;
	skills: string[];
	texts: Texts<TextField>;
	languages: Record<Locale, string[]>;
	links: { kind: LinkKind; url: string }[];
}

const blank = (): ProfileForm => ({
	avatarUrl: '',
	email: '',
	phone: '',
	careerStartYear: new Date().getFullYear(),
	openToWork: false,
	skills: [],
	texts: toTexts(TEXT_FIELDS, []),
	languages: { uz: [], ru: [], en: [] },
	links: [],
});

const toForm = (profile: AdminProfile): ProfileForm => ({
	avatarUrl: profile.avatarUrl ?? '',
	email: profile.email ?? '',
	phone: profile.phone ?? '',
	careerStartYear: profile.careerStartYear,
	openToWork: profile.openToWork,
	skills: profile.skills,
	texts: toTexts(TEXT_FIELDS, profile.translations),
	languages: {
		uz: [],
		ru: [],
		en: [],
		...Object.fromEntries(profile.translations.map(x => [x.locale, x.languages ?? []])),
	},
	links: profile.links.map(link => ({ kind: link.kind, url: link.url })),
});

export function ProfileAdmin() {
	const { locale, a } = useAdminTexts();
	const linkLabels = getDictionary(locale).linkLabels;
	const t = a.profile;
	const profile = useResource<AdminProfile>('profile');

	const [form, setForm] = useState<ProfileForm>(blank);
	const [initial, setInitial] = useState('');
	const [saving, setSaving] = useState(false);
	const validate = useCallback(
		(current: ProfileForm) =>
			missingTexts(current.texts, {
				fullName: t.fullName,
				headline: t.headline,
				bio: t.bio,
				location: t.location,
			}),
		[t]
	);
	const problems = useSaveProblems(form, validate);
	const fieldErrors = problems.fields;

	// A site with no profile yet answers 404; the form then starts empty.
	const missing = profile.error?.status === 404;

	useEffect(() => {
		if (!profile.data) return;
		const next = toForm(profile.data);
		setForm(next);
		setInitial(JSON.stringify(next));
	}, [profile.data]);

	const dirty = useMemo(() => JSON.stringify(form) !== initial, [form, initial]);
	// With no profile saved yet there is no loaded copy to compare with, so only a form
	// that differs from the empty one has something to lose.
	const empty = useMemo(() => JSON.stringify(blank()), []);
	useUnsavedGuard(initial ? dirty : JSON.stringify(form) !== empty);
	const change = (patch: Partial<ProfileForm>) => setForm(current => ({ ...current, ...patch }));
	const setText = (l: keyof ProfileForm['texts'], field: TextField, value: string) =>
		change({ texts: { ...form.texts, [l]: { ...form.texts[l], [field]: value } } });
	const setLink = (index: number, patch: Partial<ProfileForm['links'][number]>) =>
		change({ links: form.links.map((link, i) => (i === index ? { ...link, ...patch } : link)) });

	const onSubmit = async (event: FormEvent) => {
		event.preventDefault();

		if (!problems.check(form)) return;

		setSaving(true);
		// Empty link rows are not sent, so the API's "links.2" is the third filled row.
		const sentLinks = form.links.flatMap((link, index) =>
			link.url.trim() ? [{ index, kind: link.kind, url: link.url.trim() }] : []
		);
		const body = {
			avatarUrl: optionalText(form.avatarUrl),
			email: optionalText(form.email),
			phone: optionalText(form.phone),
			careerStartYear: form.careerStartYear,
			openToWork: form.openToWork,
			skills: form.skills,
			translations: fromTexts(form.texts, ['resumeUrl']).map(entry => ({
				...entry,
				languages: form.languages[entry.locale as Locale],
			})),
			links: sentLinks.map(({ kind, url }) => ({ kind, url })),
		};
		try {
			const saved = await adminFetch<AdminProfile>('profile', { method: 'PUT', body });
			profile.setData(saved);
			toast.success(a.common.saved);
		} catch (err) {
			const problem = saveErrors(err, a, { body });
			const fields: FieldErrors = {};
			for (const [key, text] of Object.entries(problem.fields)) {
				const link = key.match(/^links\.(\d+)/);
				const row = link ? sentLinks[Number(link[1])]?.index : undefined;
				fields[row === undefined ? key : `links.${row}`] = text;
			}
			problems.fail({ items: problem.items, fields }, form);
		} finally {
			setSaving(false);
		}
	};

	if (!profile.data && !missing) {
		return (
			<>
				<PageHeader title={t.heading} lead={t.lead} />
				<LoadState
					loading={profile.loading}
					failed={Boolean(profile.error)}
					onRetry={profile.reload}
				/>
			</>
		);
	}

	return (
		<form onSubmit={onSubmit} noValidate>
			<PageHeader
				title={t.heading}
				lead={
					profile.data
						? `${t.lead} ${a.common.updated(formatDate(profile.data.updatedAt, locale))}`
						: t.lead
				}
			/>

			<div className='grid gap-6'>
				{problems.items && <ErrorList title={a.common.saveFailed} items={problems.items} />}

				<Panel title={a.common.translations} hint={a.common.translationsHint}>
					<TranslationTabs idPrefix='profile' filled={filledLocales(form.texts)}>
						{l => (
							<div className='grid gap-5 sm:grid-cols-2'>
								<Field
									id={`profile-name-${l}`}
									label={t.fullName}
									error={fieldErrors[`fullName.${l}`]}
								>
									<Input
										id={`profile-name-${l}`}
										maxLength={120}
										autoComplete='off'
										value={form.texts[l].fullName}
										onChange={event => setText(l, 'fullName', event.target.value)}
									/>
								</Field>
								<Field
									id={`profile-headline-${l}`}
									label={t.headline}
									error={fieldErrors[`headline.${l}`]}
								>
									<Input
										id={`profile-headline-${l}`}
										maxLength={160}
										value={form.texts[l].headline}
										onChange={event => setText(l, 'headline', event.target.value)}
									/>
								</Field>
								<Field
									id={`profile-bio-${l}`}
									label={t.bio}
									error={fieldErrors[`bio.${l}`]}
									hint={`${t.bioHint} ${form.texts[l].bio.length}/600`}
									className='sm:col-span-2'
								>
									<Textarea
										id={`profile-bio-${l}`}
										maxLength={600}
										rows={4}
										value={form.texts[l].bio}
										onChange={event => setText(l, 'bio', event.target.value)}
									/>
								</Field>
								<Field
									id={`profile-location-${l}`}
									label={t.location}
									error={fieldErrors[`location.${l}`]}
								>
									<Input
										id={`profile-location-${l}`}
										maxLength={120}
										value={form.texts[l].location}
										onChange={event => setText(l, 'location', event.target.value)}
									/>
								</Field>
								<Field
									id={`profile-resume-${l}`}
									label={t.resumeUrl}
									error={fieldErrors[`resumeUrl.${l}`]}
									optional
									className='sm:col-span-2'
								>
									<FileField
										id={`profile-resume-${l}`}
										documents
										value={form.texts[l].resumeUrl}
										onChange={value => setText(l, 'resumeUrl', value)}
									/>
								</Field>
								<Field
									id={`profile-languages-${l}`}
									label={t.languages}
									error={fieldErrors[`languages.${l}`]}
									hint={t.languagesHint}
									optional
									className='sm:col-span-2'
								>
									<TagInput
										id={`profile-languages-${l}`}
										value={form.languages[l]}
										onChange={value => change({ languages: { ...form.languages, [l]: value } })}
										max={8}
									/>
								</Field>
							</div>
						)}
					</TranslationTabs>
				</Panel>

				<Panel title={t.basics}>
					<div className='grid gap-5 sm:grid-cols-2'>
						<Field id='profile-email' label={t.email} error={fieldErrors.email} optional>
							<Input
								id='profile-email'
								type='email'
								value={form.email}
								onChange={event => change({ email: event.target.value })}
							/>
						</Field>
						<Field id='profile-phone' label={t.phone} error={fieldErrors.phone} optional>
							<Input
								id='profile-phone'
								type='tel'
								inputMode='tel'
								placeholder='+998 90 123 45 67'
								value={form.phone}
								onChange={event => change({ phone: formatUzPhone(event.target.value) })}
							/>
						</Field>
						<Field
							id='profile-start'
							label={t.careerStartYear}
							error={fieldErrors.careerStartYear}
							hint={t.careerStartHint(getYearsSince(form.careerStartYear))}
						>
							<Input
								id='profile-start'
								type='number'
								min={1990}
								max={2100}
								value={form.careerStartYear}
								onChange={event => change({ careerStartYear: Number(event.target.value) || 0 })}
							/>
						</Field>
						<Field
							id='profile-avatar'
							label={t.avatarUrl}
							error={fieldErrors.avatarUrl}
							optional
							className='sm:col-span-2'
						>
							<FileField
								id='profile-avatar'
								value={form.avatarUrl}
								onChange={avatarUrl => change({ avatarUrl })}
							/>
						</Field>
						<Field
							id='profile-skills'
							label={t.skills}
							hint={t.skillsHint}
							error={fieldErrors.skills}
							className='sm:col-span-2'
						>
							<TagInput
								id='profile-skills'
								value={form.skills}
								onChange={skills => change({ skills })}
								max={24}
								maxLength={40}
							/>
						</Field>
						<div className='sm:col-span-2'>
							<Toggle
								id='profile-open'
								label={t.openToWork}
								hint={t.openToWorkHint}
								checked={form.openToWork}
								onChange={openToWork => change({ openToWork })}
							/>
						</div>
					</div>
				</Panel>

				<Panel title={t.links} hint={`${t.linksHint} ${t.emailLinkHint}`}>
					{form.links.length === 0 && <p className='text-muted-foreground'>{t.noLinks}</p>}
					<ul className='grid gap-3'>
						{form.links.map((link, index) => (
							<li key={index} className='grid grid-cols-[9rem_minmax(0,1fr)_auto] gap-2 max-sm:grid-cols-[minmax(0,1fr)_auto]'>
								<select
									aria-label={t.linkKind}
									className={`${controlClass} h-10 max-sm:col-span-2`}
									value={link.kind}
									onChange={event => setLink(index, { kind: event.target.value as LinkKind })}
								>
									{LINK_KINDS.map(kind => (
										<option key={kind} value={kind}>
											{linkLabels[kind]}
										</option>
									))}
								</select>
								<div>
									<Input
										aria-label={t.linkUrl}
										aria-invalid={fieldErrors[`links.${index}`] ? true : undefined}
										aria-describedby={
											fieldErrors[`links.${index}`] ? `profile-link-${index}-error` : undefined
										}
										placeholder={link.kind === 'EMAIL' ? 'mailto:' : 'https://'}
										value={link.url}
										onChange={event => setLink(index, { url: event.target.value })}
									/>
									{fieldErrors[`links.${index}`] && (
										<p
											id={`profile-link-${index}-error`}
											className='mt-1.5 text-sm font-medium text-destructive'
										>
											{fieldErrors[`links.${index}`]}
										</p>
									)}
								</div>
								<Button
									type='button'
									variant='ghost'
									size='icon'
									aria-label={`${a.common.remove}: ${linkLabels[link.kind]}`}
									className='text-destructive hover:bg-destructive/10 hover:text-destructive'
									onClick={() => change({ links: form.links.filter((_, i) => i !== index) })}
								>
									<Trash2 aria-hidden='true' className='h-4 w-4' />
								</Button>
							</li>
						))}
					</ul>
					{form.links.length < 10 && (
						<Button
							type='button'
							variant='outline'
							className='mt-4'
							onClick={() => change({ links: [...form.links, { kind: 'TELEGRAM', url: '' }] })}
						>
							<Plus aria-hidden='true' className='mr-2 h-4 w-4' />
							{t.addLink}
						</Button>
					)}
				</Panel>
			</div>

			<SaveBar
				dirty={dirty}
				saving={saving}
				onDiscard={() => initial && setForm(JSON.parse(initial) as ProfileForm)}
			/>
		</form>
	);
}
