'use client';

import { Button } from '@/components/ui/button';
import type { PublishStatus } from '@/interfaces/admin';
import { ArrowLeft, Pencil, Plus, Trash2 } from 'lucide-react';
import {
	useEffect,
	useMemo,
	useRef,
	useState,
	type FormEvent,
	type ReactNode,
} from 'react';
import { toast } from 'sonner';
import { adminFetch } from './api';
import { saveErrors, type FieldErrors } from './form-helpers';
import {
	ConfirmDelete,
	ConfirmLeave,
	ErrorList,
	LoadState,
	PageHeader,
	SaveBar,
	StatusPill,
	useAdminTexts,
	useResource,
	useSaveProblems,
	useUnsavedGuard,
} from './ui';

interface ResourceTexts {
	heading: string;
	create: string;
	empty: string;
	editing: string;
	creating: string;
	deleteTitle: string;
	deleteBody: (name: string) => string;
	/** Shown above a new record when it will not be public until published. */
	newIsDraft?: string;
}

export interface ResourceConfig<Item extends { id: string; status?: PublishStatus }, Form> {
	/** API path under /admin, e.g. "projects". */
	path: string;
	texts: ResourceTexts;
	/** What the record is called in the list and in the delete question. */
	name: (item: Item) => string;
	/** Second line of the list row. */
	detail?: (item: Item) => ReactNode;
	blank: (items: Item[]) => Form;
	toForm: (item: Item) => Form;
	/** Problems the form can report before asking the API. */
	validate: (form: Form) => string[];
	toBody: (form: Form) => unknown;
	/** `errors` holds the API's complaints about single fields, for their Field `error`. */
	fields: (form: Form, change: (patch: Partial<Form>) => void, errors: FieldErrors) => ReactNode;
}

/**
 * The list, the editor and the delete question for one kind of record. Projects,
 * experience entries and categories all use it, so they behave the same way.
 */
export function ResourceManager<Item extends { id: string; status?: PublishStatus }, Form>({
	config,
}: {
	config: ResourceConfig<Item, Form>;
}) {
	const { a } = useAdminTexts();
	const { texts } = config;
	const list = useResource<Item[]>(config.path);

	// null: the list is showing. 'new' or a record id: the editor is showing.
	const [editing, setEditing] = useState<string | null>(null);
	const [form, setForm] = useState<Form | null>(null);
	const [initial, setInitial] = useState('');
	const [saving, setSaving] = useState(false);
	const problems = useSaveProblems(form, config.validate);
	const [toDelete, setToDelete] = useState<Item | null>(null);
	const [busyId, setBusyId] = useState<string | null>(null);

	const [confirmLeave, setConfirmLeave] = useState(false);

	const dirty = useMemo(() => form !== null && JSON.stringify(form) !== initial, [form, initial]);
	useUnsavedGuard(dirty);

	// Focus follows the view: into the editor's heading when it opens, and back to the
	// button that opened it ('new' or a record id) when it closes.
	const heading = useRef<HTMLHeadingElement>(null);
	const listRoot = useRef<HTMLDivElement>(null);
	const returnTo = useRef<string | null>(null);
	const isEditing = editing !== null;

	useEffect(() => {
		if (isEditing) {
			heading.current?.focus();
			return;
		}
		const key = returnTo.current;
		if (!key) return;
		returnTo.current = null;
		listRoot.current?.querySelector<HTMLElement>(`[data-opens="${CSS.escape(key)}"]`)?.focus();
	}, [isEditing]);

	const open = (id: string, next: Form) => {
		returnTo.current = id;
		setEditing(id);
		setForm(next);
		setInitial(JSON.stringify(next));
		problems.clear();
		window.scrollTo({ top: 0 });
	};

	const close = () => {
		setConfirmLeave(false);
		setEditing(null);
		setForm(null);
		problems.clear();
	};

	const onBack = () => (dirty ? setConfirmLeave(true) : close());

	const onSubmit = async (event: FormEvent) => {
		event.preventDefault();
		if (!form || !editing) return;

		if (!problems.check(form)) return;

		setSaving(true);
		const body = config.toBody(form);
		try {
			await adminFetch(editing === 'new' ? config.path : `${config.path}/${editing}`, {
				method: editing === 'new' ? 'POST' : 'PUT',
				body,
			});
			toast.success(a.common.saved);
			close();
			await list.reload();
		} catch (err) {
			problems.fail(saveErrors(err, a, { body }), form);
		} finally {
			setSaving(false);
		}
	};

	const setStatus = async (item: Item, action: 'publish' | 'unpublish') => {
		setBusyId(item.id);
		try {
			await adminFetch(`${config.path}/${item.id}/${action}`, { method: 'POST' });
			toast.success(action === 'publish' ? a.common.published : a.common.draft);
			await list.reload();
		} catch {
			toast.error(a.common.actionFailed);
		} finally {
			setBusyId(null);
		}
	};

	const onDelete = async () => {
		if (!toDelete) return;
		setBusyId(toDelete.id);
		try {
			await adminFetch(`${config.path}/${toDelete.id}`, { method: 'DELETE' });
			toast.success(a.common.deleted);
			setToDelete(null);
			await list.reload();
		} catch {
			toast.error(a.common.actionFailed);
		} finally {
			setBusyId(null);
		}
	};

	if (editing && form) {
		return (
			<form onSubmit={onSubmit} noValidate>
				<button
					type='button'
					onClick={onBack}
					className='mb-4 inline-flex items-center gap-2 rounded-sm text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
				>
					<ArrowLeft aria-hidden='true' className='h-4 w-4' />
					{a.common.back}
				</button>
				<PageHeader
					headingRef={heading}
					title={editing === 'new' ? texts.creating : texts.editing}
					lead={editing === 'new' ? texts.newIsDraft : undefined}
				/>
				<div className='grid gap-6'>
					{problems.items && <ErrorList title={a.common.saveFailed} items={problems.items} />}
					{config.fields(
						form,
						patch => setForm(current => ({ ...(current as Form), ...patch })),
						problems.fields
					)}
				</div>
				<SaveBar
					dirty={dirty || editing === 'new'}
					saving={saving}
					onDiscard={() => (editing === 'new' ? close() : setForm(JSON.parse(initial) as Form))}
				/>
				<ConfirmLeave
					open={confirmLeave}
					onLeave={close}
					onStay={() => setConfirmLeave(false)}
				/>
			</form>
		);
	}

	const items = list.data ?? [];

	return (
		<div ref={listRoot}>
			<PageHeader
				title={texts.heading}
				action={
					<Button data-opens='new' onClick={() => open('new', config.blank(items))}>
						<Plus aria-hidden='true' className='mr-2 h-4 w-4' />
						{texts.create}
					</Button>
				}
			/>

			<LoadState
				loading={list.loading && !list.data}
				failed={Boolean(list.error)}
				onRetry={list.reload}
			/>

			{list.data && items.length === 0 && (
				<p className='rounded-lg border border-dashed p-8 text-center text-muted-foreground'>
					{texts.empty}
				</p>
			)}

			{items.length > 0 && (
				<ul className='divide-y rounded-lg border bg-white dark:bg-secondary'>
					{items.map(item => (
						<li
							key={item.id}
							className='grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 px-4 py-4 sm:px-5 md:flex md:flex-wrap'
						>
							<div className='min-w-0 flex-1 basis-56'>
								<p className='flex flex-wrap items-center gap-x-3 gap-y-1 font-medium'>
									<span className='truncate'>{config.name(item)}</span>
									{item.status && <StatusPill status={item.status} />}
								</p>
								{config.detail && (
									<p className='mt-1 truncate text-sm text-muted-foreground'>
										{config.detail(item)}
									</p>
								)}
							</div>
							{/* Below md the actions take a line of their own under the name and the delete
							    button stays up beside the name, so it never ends up alone on a line. */}
							<div className='col-span-2 row-start-2 flex flex-wrap items-center gap-2'>
								{item.status && (
									<Button
										variant='outline'
										size='sm'
										disabled={busyId === item.id}
										onClick={() =>
											setStatus(item, item.status === 'PUBLISHED' ? 'unpublish' : 'publish')
										}
									>
										{item.status === 'PUBLISHED' ? a.common.unpublish : a.common.publish}
									</Button>
								)}
								<Button
									variant='outline'
									size='sm'
									data-opens={item.id}
									onClick={() => open(item.id, config.toForm(item))}
								>
									<Pencil aria-hidden='true' className='mr-2 h-3.5 w-3.5' />
									{a.common.edit}
								</Button>
							</div>
							<Button
								variant='ghost'
								size='icon'
								className='col-start-2 row-start-1 -mr-2 h-9 w-9 flex-none self-start text-destructive hover:bg-destructive/10 hover:text-destructive md:mr-0 md:self-auto'
								aria-label={`${a.common.delete}: ${config.name(item)}`}
								onClick={() => setToDelete(item)}
							>
								<Trash2 aria-hidden='true' className='h-4 w-4' />
							</Button>
						</li>
					))}
				</ul>
			)}

			<ConfirmDelete
				open={toDelete !== null}
				title={texts.deleteTitle}
				body={toDelete ? texts.deleteBody(config.name(toDelete)) : ''}
				busy={busyId !== null}
				onConfirm={onDelete}
				onCancel={() => setToDelete(null)}
			/>
		</div>
	);
}
