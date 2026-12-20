'use client';

import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { getAdminDictionary } from '@/i18n/admin';
import { LOCALES, type Locale } from '@/i18n/config';
import { getDictionary } from '@/i18n/dictionaries';
import { useI18n } from '@/i18n/locale-provider';
import type { PublishStatus } from '@/interfaces/admin';
import { cn } from '@/lib/utils';
import * as Dialog from '@radix-ui/react-dialog';
import { AlertTriangle, FileText, ImageIcon, Upload, X } from 'lucide-react';
import {
	Children,
	cloneElement,
	isValidElement,
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
	useSyncExternalStore,
	type ChangeEvent,
	type KeyboardEvent,
	type ReactElement,
	type ReactNode,
	type Ref,
} from 'react';
import { toast } from 'sonner';
import {
	adminFetch,
	AdminError,
	DOCUMENT_TYPES,
	IMAGE_TYPES,
	MAX_FILE_BYTES,
	uploadFile,
} from './api';
import type { FieldErrors, SaveProblem } from './form-helpers';

/** The admin texts in the page's language. */
export function useAdminTexts() {
	const { locale } = useI18n();
	return { locale, a: getAdminDictionary(locale) };
}

/** Loads one admin resource and keeps its loading and failure states. */
export function useResource<T>(path: string) {
	const [data, setData] = useState<T | null>(null);
	const [error, setError] = useState<AdminError | null>(null);
	const [loading, setLoading] = useState(true);

	const reload = useCallback(async () => {
		setLoading(true);
		setError(null);
		try {
			setData(await adminFetch<T>(path));
		} catch (err) {
			setError(err instanceof AdminError ? err : new AdminError(0, 'INTERNAL'));
		} finally {
			setLoading(false);
		}
	}, [path]);

	useEffect(() => {
		void reload();
	}, [reload]);

	return { data, setData, error, loading, reload };
}

/** A field's value in a form, by the key a FieldErrors entry uses: "url", "links.2", "title.ru". */
function valueAt(form: unknown, key: string): string {
	const [name, sub] = key.split('.');
	const record = form as Record<string, unknown>;
	const value =
		name in record
			? sub === undefined
				? record[name]
				: (record[name] as Record<string, unknown> | undefined)?.[sub]
			: (record.texts as Record<string, Record<string, unknown>> | undefined)?.[sub]?.[name];
	return JSON.stringify(value ?? null);
}

/**
 * The summary above a form and the messages under its fields after a failed save. They
 * follow the form rather than the last save, so nothing stale is left on screen:
 *
 * - problems the form found itself (`validate`) are checked again on every edit, so a
 *   fixed item drops out of the list and the summary goes once nothing is left;
 * - the API's complaints cannot be checked here, so its summary goes at the first edit
 *   (the next save asks again), and a field's message goes once that field is changed.
 */
export function useSaveProblems<Form>(form: Form | null, validate: (form: Form) => string[]) {
	const [state, setState] = useState<
		| { source: 'form' }
		| { source: 'api'; problem: SaveProblem; sentForm: Form; sent: string }
		| null
	>(null);

	const shown = useMemo((): SaveProblem | null => {
		if (!state || form === null) return null;
		if (state.source === 'form') {
			const items = validate(form);
			return items.length > 0 ? { items, fields: {} } : null;
		}
		const fields: FieldErrors = {};
		for (const [key, text] of Object.entries(state.problem.fields)) {
			if (valueAt(form, key) === valueAt(state.sentForm, key)) fields[key] = text;
		}
		const items = JSON.stringify(form) === state.sent ? state.problem.items : [];
		if (items.length === 0 && Object.keys(fields).length === 0) return null;
		return { items, fields };
	}, [state, form, validate]);

	return {
		/** Lines for the summary; null when there is nothing to show. */
		items: shown && shown.items.length > 0 ? shown.items : null,
		fields: shown?.fields ?? {},
		/** Checks the form before sending it; false (and the summary shown) when it has problems. */
		check: (current: Form) => {
			if (validate(current).length === 0) {
				setState(null);
				return true;
			}
			setState({ source: 'form' });
			return false;
		},
		/** Shows what the API said about `sentForm`. */
		fail: (problem: SaveProblem, sentForm: Form) =>
			setState({ source: 'api', problem, sentForm, sent: JSON.stringify(sentForm) }),
		clear: () => setState(null),
	};
}

export function PageHeader({
	title,
	lead,
	action,
	headingRef,
}: {
	title: string;
	lead?: string;
	action?: ReactNode;
	/** Lets the page move focus to the heading when its view changes. */
	headingRef?: Ref<HTMLHeadingElement>;
}) {
	return (
		<header className='mb-8 flex flex-wrap items-end justify-between gap-4'>
			<div>
				<h1
					ref={headingRef}
					tabIndex={headingRef ? -1 : undefined}
					className='font-display text-3xl font-semibold tracking-[-0.02em] focus:outline-none'
				>
					{title}
				</h1>
				{lead && <p className='mt-2 max-w-xl text-muted-foreground'>{lead}</p>}
			</div>
			{action}
		</header>
	);
}

export function Panel({
	title,
	hint,
	children,
	className,
}: {
	title?: string;
	hint?: string;
	children: ReactNode;
	className?: string;
}) {
	return (
		<section className={cn('rounded-lg border bg-white p-5 dark:bg-secondary sm:p-6', className)}>
			{title && <h2 className='font-display text-lg font-semibold'>{title}</h2>}
			{hint && <p className='mt-1 text-sm text-muted-foreground'>{hint}</p>}
			<div className={cn((title || hint) && 'mt-5')}>{children}</div>
		</section>
	);
}

/** The accessibility props Field hands to the control it wraps. */
export interface DescribedProps {
	'aria-describedby'?: string;
	'aria-invalid'?: boolean;
}

/**
 * A label, its control and the help or error text under it. The control (an input,
 * textarea, select, TagInput or FileField) is told which texts describe it and whether
 * its value is wrong.
 */
export function Field({
	id,
	label,
	hint,
	error,
	optional,
	children,
	className,
}: {
	id: string;
	label: string;
	hint?: string;
	/** What is wrong with the value; also marks the control invalid. */
	error?: string;
	optional?: boolean;
	children: ReactNode;
	className?: string;
}) {
	const { a } = useAdminTexts();
	const hintId = `${id}-hint`;
	const errorId = `${id}-error`;
	const describedBy = [error && errorId, hint && hintId].filter(Boolean).join(' ');

	const control = Children.map(children, child => {
		if (!isValidElement<DescribedProps>(child)) return child;
		const ids = [describedBy, child.props['aria-describedby']].filter(Boolean).join(' ');
		return cloneElement(child as ReactElement<DescribedProps>, {
			'aria-describedby': ids || undefined,
			'aria-invalid': error ? true : child.props['aria-invalid'],
		});
	});

	return (
		<div className={className}>
			<Label htmlFor={id} className='mb-1.5 flex items-baseline gap-2 text-sm font-medium'>
				{label}
				{optional && (
					<span className='font-normal text-muted-foreground'>{a.common.optional}</span>
				)}
			</Label>
			{control}
			{error && (
				<p id={errorId} className='mt-1.5 text-sm font-medium text-destructive'>
					{error}
				</p>
			)}
			{hint && (
				<p id={hintId} className='mt-1.5 text-sm text-muted-foreground'>
					{hint}
				</p>
			)}
		</div>
	);
}

export const controlClass =
	'flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50';

export function Toggle({
	id,
	label,
	hint,
	checked,
	onChange,
}: {
	id: string;
	label: string;
	hint?: string;
	checked: boolean;
	onChange: (checked: boolean) => void;
}) {
	return (
		<div className='flex items-start gap-3'>
			<input
				id={id}
				type='checkbox'
				checked={checked}
				onChange={event => onChange(event.target.checked)}
				className='mt-1 h-4 w-4 flex-none accent-[hsl(var(--primary))]'
			/>
			<div>
				<Label htmlFor={id} className='text-sm font-medium'>
					{label}
				</Label>
				{hint && <p className='mt-1 text-sm text-muted-foreground'>{hint}</p>}
			</div>
		</div>
	);
}

/**
 * One set of fields per language. The tab shows whether that language has text yet, so
 * a missing translation is visible without opening it.
 */
export function TranslationTabs({
	idPrefix,
	filled,
	children,
}: {
	idPrefix: string;
	filled: Record<Locale, boolean>;
	children: (locale: Locale) => ReactNode;
}) {
	const { a } = useAdminTexts();
	const [active, setActive] = useState<Locale>(LOCALES[0]);
	const tabs = useRef<Partial<Record<Locale, HTMLButtonElement | null>>>({});

	// Arrow keys, Home and End move between the languages; Tab leaves the list.
	const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
		const index = LOCALES.indexOf(active);
		const last = LOCALES.length - 1;
		const moves: Record<string, number> = {
			ArrowRight: index === last ? 0 : index + 1,
			ArrowLeft: index === 0 ? last : index - 1,
			Home: 0,
			End: last,
		};
		const next = moves[event.key];
		if (next === undefined) return;
		event.preventDefault();
		setActive(LOCALES[next]);
		tabs.current[LOCALES[next]]?.focus();
	};

	return (
		<div>
			<div role='tablist' aria-label={a.common.translations} className='flex gap-1 border-b'>
				{LOCALES.map(locale => (
					<button
						key={locale}
						ref={element => {
							tabs.current[locale] = element;
						}}
						type='button'
						role='tab'
						id={`${idPrefix}-tab-${locale}`}
						aria-selected={locale === active}
						// Only the open language's panel is in the page.
						aria-controls={locale === active ? `${idPrefix}-panel-${locale}` : undefined}
						tabIndex={locale === active ? 0 : -1}
						onClick={() => setActive(locale)}
						onKeyDown={onKeyDown}
						className={cn(
							'-mb-px flex items-center gap-2 border-b-2 border-transparent px-3 py-2.5 text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
							locale === active && 'border-anor font-semibold text-foreground'
						)}
					>
						{getDictionary(locale).language.name}
						<span
							className={cn(
								'h-2 w-2 rounded-full border border-muted-foreground',
								filled[locale] && 'border-transparent bg-[var(--thread-emerald)]'
							)}
						/>
						<span className='sr-only'>{filled[locale] ? a.common.filled : a.common.empty}</span>
					</button>
				))}
			</div>
			<div
				role='tabpanel'
				id={`${idPrefix}-panel-${active}`}
				aria-labelledby={`${idPrefix}-tab-${active}`}
				lang={active}
				className='grid gap-5 pt-5'
			>
				{children(active)}
			</div>
		</div>
	);
}

/** Published reads green, draft grey; the word carries the state, the colour repeats it. */
export function StatusPill({ status }: { status: PublishStatus }) {
	const { a } = useAdminTexts();
	const published = status === 'PUBLISHED';
	return (
		<span
			className={cn(
				'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium',
				published
					? 'bg-[color-mix(in_srgb,var(--thread-emerald)_16%,transparent)] text-[color:color-mix(in_srgb,var(--thread-emerald)_75%,hsl(var(--foreground)))]'
					: 'bg-muted text-muted-foreground'
			)}
		>
			<span
				aria-hidden='true'
				className={cn(
					'h-1.5 w-1.5 rounded-full',
					published ? 'bg-[var(--thread-emerald)]' : 'bg-muted-foreground'
				)}
			/>
			{published ? a.common.published : a.common.draft}
		</span>
	);
}

/** What stopped a save: our own checks first, then whatever the API reported. */
export function ErrorList({ title, items }: { title: string; items: string[] }) {
	return (
		<div
			role='alert'
			className='rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm'
		>
			<p className='flex items-center gap-2 font-medium text-destructive'>
				<AlertTriangle aria-hidden='true' className='h-4 w-4' />
				{title}
			</p>
			{items.length > 0 && (
				<ul className='mt-2 list-disc space-y-1 pl-6'>
					{items.map(item => (
						<li key={item}>{item}</li>
					))}
				</ul>
			)}
		</div>
	);
}

export function LoadState({
	loading,
	failed,
	onRetry,
}: {
	loading: boolean;
	failed: boolean;
	onRetry: () => void;
}) {
	const { a } = useAdminTexts();
	if (failed) {
		return (
			<div role='alert' className='flex flex-wrap items-center gap-4 rounded-lg border p-5'>
				<p>{a.common.loadFailed}</p>
				<Button variant='outline' onClick={onRetry}>
					{a.common.retry}
				</Button>
			</div>
		);
	}
	if (loading) {
		return (
			<p role='status' aria-live='polite' className='text-muted-foreground'>
				{a.common.loading}
			</p>
		);
	}
	return null;
}

/** Sticks to the bottom of the screen while a form has changes that are not saved. */
export function SaveBar({
	dirty,
	saving,
	onDiscard,
}: {
	dirty: boolean;
	saving: boolean;
	onDiscard: () => void;
}) {
	const { a } = useAdminTexts();
	return (
		<div className='sticky bottom-0 z-10 -mx-4 mt-8 flex flex-wrap items-center justify-end gap-3 border-t bg-background/95 px-4 py-3 backdrop-blur sm:-mx-8 sm:px-8'>
			<p aria-live='polite' className='mr-auto text-sm text-muted-foreground'>
				{dirty ? a.common.unsaved : ''}
			</p>
			<Button type='button' variant='ghost' disabled={!dirty || saving} onClick={onDiscard}>
				{a.common.discard}
			</Button>
			<Button type='submit' disabled={!dirty || saving}>
				{saving ? a.common.saving : a.common.save}
			</Button>
		</div>
	);
}

/**
 * A question that must be answered before something is lost: a delete, or leaving a form
 * with changes that are not saved. The confirm button names the action.
 */
export function ConfirmDialog({
	open,
	title,
	body,
	confirmLabel,
	cancelLabel,
	busy = false,
	confirmVariant = 'destructive',
	onConfirm,
	onCancel,
}: {
	open: boolean;
	title: string;
	body: string;
	confirmLabel: string;
	cancelLabel?: string;
	busy?: boolean;
	/** Destructive for a loss; default when the confirm button is the way out of trouble. */
	confirmVariant?: 'destructive' | 'default';
	onConfirm: () => void;
	onCancel: () => void;
}) {
	const { a } = useAdminTexts();
	return (
		<Dialog.Root open={open} onOpenChange={next => !next && onCancel()}>
			<Dialog.Portal>
				{/* The shade is the cloth's ground thread taken down to dusk. */}
				<Dialog.Overlay className='fixed inset-0 z-50 bg-[color-mix(in_srgb,color-mix(in_srgb,var(--thread-ground)_45%,black)_60%,transparent)]' />
				<Dialog.Content className='fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-lg border bg-popover p-6 text-popover-foreground shadow-[0_24px_48px_-24px_color-mix(in_srgb,color-mix(in_srgb,var(--thread-ground)_45%,black)_60%,transparent)]'>
					<Dialog.Title className='flex items-center gap-2 font-display text-lg font-semibold'>
						<AlertTriangle aria-hidden='true' className='h-5 w-5 text-destructive' />
						{title}
					</Dialog.Title>
					<Dialog.Description className='mt-3 text-muted-foreground'>{body}</Dialog.Description>
					<div className='mt-6 flex flex-wrap justify-end gap-3'>
						<Button variant='ghost' onClick={onCancel} disabled={busy}>
							{cancelLabel ?? a.common.cancel}
						</Button>
						<Button variant={confirmVariant} onClick={onConfirm} disabled={busy}>
							{confirmLabel}
						</Button>
					</div>
				</Dialog.Content>
			</Dialog.Portal>
		</Dialog.Root>
	);
}

/** Every delete asks first, naming what will be lost. */
export function ConfirmDelete(props: {
	open: boolean;
	title: string;
	body: string;
	busy: boolean;
	onConfirm: () => void;
	onCancel: () => void;
}) {
	const { a } = useAdminTexts();
	return <ConfirmDialog {...props} confirmLabel={a.common.delete} />;
}

/** Leaving a form with changes that are not saved asks first. */
export function ConfirmLeave({
	open,
	onLeave,
	onStay,
}: {
	open: boolean;
	onLeave: () => void;
	onStay: () => void;
}) {
	const { a } = useAdminTexts();
	return (
		<ConfirmDialog
			open={open}
			title={a.common.leaveTitle}
			body={a.common.leaveBody}
			confirmLabel={a.common.leave}
			cancelLabel={a.common.stay}
			onConfirm={onLeave}
			onCancel={onStay}
		/>
	);
}

// How many forms on the page hold unsaved changes. The frame reads it to ask before its
// own links (sections, language, sign out) take the owner away from the form.
let unsavedForms = 0;
const unsavedListeners = new Set<() => void>();

function subscribeUnsaved(listener: () => void) {
	unsavedListeners.add(listener);
	return () => {
		unsavedListeners.delete(listener);
	};
}

function setUnsavedForms(change: number) {
	unsavedForms += change;
	unsavedListeners.forEach(listener => listener());
}

/** True while any form on the page has changes that are not saved. */
export function useHasUnsavedChanges(): boolean {
	return useSyncExternalStore(
		subscribeUnsaved,
		() => unsavedForms > 0,
		() => false
	);
}

/**
 * While a form holds changes that are not saved, closing the tab, reloading or going to
 * another site makes the browser ask first, and the frame's own links ask too.
 */
export function useUnsavedGuard(active: boolean) {
	useEffect(() => {
		if (!active) return;
		const onBeforeUnload = (event: BeforeUnloadEvent) => {
			event.preventDefault();
			// Some browsers only ask when a value is set.
			event.returnValue = '';
		};
		window.addEventListener('beforeunload', onBeforeUnload);
		setUnsavedForms(1);
		return () => {
			window.removeEventListener('beforeunload', onBeforeUnload);
			setUnsavedForms(-1);
		};
	}, [active]);
}

/**
 * A list of short names (technologies, skills) as removable chips. Enter or a comma adds
 * the typed name; names that already contain a comma stay whole.
 */
export function TagInput({
	id,
	value,
	onChange,
	max,
	maxLength = 60,
	...described
}: {
	id: string;
	value: string[];
	onChange: (value: string[]) => void;
	max: number;
	maxLength?: number;
} & DescribedProps) {
	const { a } = useAdminTexts();
	const [draft, setDraft] = useState('');

	const add = () => {
		const name = draft.trim();
		setDraft('');
		if (!name || value.length >= max) return;
		if (value.some(existing => existing.toLowerCase() === name.toLowerCase())) return;
		onChange([...value, name]);
	};

	const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
		if (event.key === 'Enter' || event.key === ',') {
			event.preventDefault();
			add();
		} else if (event.key === 'Backspace' && !draft && value.length > 0) {
			onChange(value.slice(0, -1));
		}
	};

	return (
		// The inner input draws no ring of its own, so the whole box shows the focus.
		<div
			className={cn(
				controlClass,
				'min-h-10 flex-wrap items-center gap-1.5 py-1.5 focus-within:outline-none focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2'
			)}
		>
			{value.map(name => (
				<span
					key={name}
					className='inline-flex items-center gap-1 rounded-sm bg-secondary py-0.5 pl-2 pr-1 text-sm dark:bg-background'
				>
					{name}
					<button
						type='button'
						aria-label={`${a.common.remove}: ${name}`}
						onClick={() => onChange(value.filter(existing => existing !== name))}
						className='rounded-sm p-0.5 text-muted-foreground hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
					>
						<X aria-hidden='true' className='h-3.5 w-3.5' />
					</button>
				</span>
			))}
			<input
				id={id}
				value={draft}
				maxLength={maxLength}
				disabled={value.length >= max}
				onChange={event => setDraft(event.target.value)}
				onKeyDown={onKeyDown}
				onBlur={add}
				{...described}
				className='min-w-28 flex-1 bg-transparent py-0.5 outline-none'
			/>
		</div>
	);
}

/**
 * A picture or document for a record: choose a file from the computer, or paste an
 * address. An image is shown as soon as there is one, so a wrong file is noticed before
 * saving; a document gets a link to open it.
 */
export function FileField({
	id,
	value,
	onChange,
	documents = false,
	'aria-describedby': describedBy,
	'aria-invalid': invalid,
}: {
	id: string;
	value: string;
	onChange: (value: string) => void;
	/** Also accept PDF (résumé, certificate). */
	documents?: boolean;
} & DescribedProps) {
	const { a } = useAdminTexts();
	const t = documents ? a.file : a.image;
	const types = documents ? DOCUMENT_TYPES : IMAGE_TYPES;
	const picker = useRef<HTMLInputElement>(null);
	const [uploading, setUploading] = useState(false);
	// A PDF or a dead address cannot be drawn as a picture.
	const [notPicture, setNotPicture] = useState(false);

	useEffect(() => setNotPicture(false), [value]);

	const onPick = async (event: ChangeEvent<HTMLInputElement>) => {
		const file = event.target.files?.[0];
		// Lets the same file be chosen again after a failure.
		event.target.value = '';
		if (!file) return;
		if (!types.includes(file.type)) return void toast.error(t.wrongType);
		if (file.size > MAX_FILE_BYTES) return void toast.error(t.tooLarge);

		setUploading(true);
		try {
			onChange(await uploadFile(file));
			toast.success(t.uploaded);
		} catch (err) {
			const status = err instanceof AdminError ? err.status : 0;
			toast.error(status === 413 ? t.tooLarge : status === 422 ? t.wrongType : t.failed);
		} finally {
			setUploading(false);
		}
	};

	return (
		<div className='flex flex-wrap items-start gap-4'>
			<div className='grid h-24 w-24 flex-none place-items-center overflow-hidden rounded-md border bg-background'>
				{value && !notPicture ? (
					// Any address the owner types is allowed here, so next/image cannot be used.
					// eslint-disable-next-line @next/next/no-img-element
					<img
						src={value}
						alt=''
						className='h-full w-full object-cover'
						onError={() => setNotPicture(true)}
					/>
				) : value && documents ? (
					<FileText aria-hidden='true' className='h-6 w-6 text-anor' />
				) : (
					<ImageIcon aria-hidden='true' className='h-6 w-6 text-muted-foreground' />
				)}
			</div>

			<div className='min-w-0 flex-1 basis-64'>
				<div className='flex flex-wrap gap-2'>
					<Button
						type='button'
						variant='outline'
						disabled={uploading}
						onClick={() => picker.current?.click()}
					>
						<Upload aria-hidden='true' className='mr-2 h-4 w-4' />
						{uploading ? a.image.uploading : a.image.choose}
					</Button>
					{value && (
						<Button asChild type='button' variant='ghost'>
							<a href={value} target='_blank' rel='noopener noreferrer'>
								{a.file.open}
							</a>
						</Button>
					)}
					{value && (
						<Button type='button' variant='ghost' disabled={uploading} onClick={() => onChange('')}>
							{a.common.remove}
						</Button>
					)}
				</div>
				<input
					ref={picker}
					type='file'
					accept={types.join(',')}
					className='hidden'
					tabIndex={-1}
					onChange={onPick}
				/>
				<input
					id={id}
					value={value}
					placeholder='https://'
					onChange={event => onChange(event.target.value)}
					aria-describedby={[`${id}-file-hint`, describedBy].filter(Boolean).join(' ')}
					aria-invalid={invalid}
					className={cn(controlClass, 'mt-2 h-10')}
				/>
				<p id={`${id}-file-hint`} className='mt-1.5 text-sm text-muted-foreground'>
					{!documents && notPicture ? a.image.broken : t.hint}
				</p>
			</div>
		</div>
	);
}
