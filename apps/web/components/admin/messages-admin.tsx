'use client';

import { Button } from '@/components/ui/button';
import type { AdminMessage, DeliveryStatus } from '@/interfaces/admin';
import { cn, formatDate } from '@/lib/utils';
import { ArrowLeft, Mail, Phone, Search, Send, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type Ref } from 'react';
import { toast } from 'sonner';
import { adminFetch } from './api';
import { ConfirmDelete, controlClass, LoadState, PageHeader, useAdminTexts } from './ui';

interface Page {
	items: AdminMessage[];
	nextCursor: string | null;
}

/** Day and month for the list; the reading pane shows the full moment. */
function useMessageDates() {
	const { locale } = useAdminTexts();
	return {
		short: (value: string) =>
			formatDate(value, locale, { month: 'short', day: 'numeric', timeZone: undefined }),
		full: (value: string) =>
			formatDate(value, locale, {
				year: 'numeric',
				month: 'long',
				day: 'numeric',
				hour: '2-digit',
				minute: '2-digit',
				timeZone: undefined,
			}),
	};
}

/**
 * How the message fared with Telegram. Only a delivery and a failure are coloured: a
 * message waiting in the queue, or one kept only here because Telegram is not set up,
 * is neither good nor bad news.
 */
function DeliveryPill({ status }: { status: DeliveryStatus }) {
	const { a } = useAdminTexts();
	const tone =
		status === 'SENT'
			? {
					pill: 'bg-[color-mix(in_srgb,var(--thread-emerald)_16%,transparent)] text-[color:color-mix(in_srgb,var(--thread-emerald)_75%,hsl(var(--foreground)))]',
					dot: 'bg-[var(--thread-emerald)]',
				}
			: status === 'FAILED'
				? { pill: 'bg-destructive/10 text-destructive', dot: 'bg-destructive' }
				: { pill: 'bg-muted text-muted-foreground', dot: 'bg-muted-foreground' };
	return (
		<span
			className={cn(
				// A long status wraps in the narrow reading pane, so the corners stay soft rather than round.
				'inline-flex items-center gap-1.5 rounded-xl px-2.5 py-0.5 text-xs font-medium leading-snug',
				tone.pill
			)}
		>
			<span aria-hidden='true' className={cn('h-1.5 w-1.5 flex-none rounded-full', tone.dot)} />
			{a.messages.telegram[status] ?? status}
		</span>
	);
}

/** One line of the inbox: who wrote, when, and how the message starts. */
export function MessageRow({
	message,
	selected,
	onOpen,
}: {
	message: AdminMessage;
	selected?: boolean;
	onOpen: () => void;
}) {
	const { a } = useAdminTexts();
	const dates = useMessageDates();
	const unread = !message.readAt;

	return (
		<button
			type='button'
			onClick={onOpen}
			data-message-id={message.id}
			aria-current={selected ? 'true' : undefined}
			className={cn(
				'grid w-full grid-cols-[0.5rem_minmax(0,1fr)_auto] items-baseline gap-x-3 border-l-2 border-transparent px-4 py-3.5 text-left transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:outline-none',
				selected && 'border-anor bg-accent'
			)}
		>
			<span
				aria-hidden='true'
				className={cn('h-2 w-2 self-center rounded-full', unread && 'bg-anor')}
			/>
			<span className={cn('truncate', unread ? 'font-semibold' : 'font-medium')}>
				{message.name}
				{unread && <span className='sr-only'> ({a.messages.unread})</span>}
			</span>
			<time dateTime={message.createdAt} className='text-sm text-muted-foreground'>
				{dates.short(message.createdAt)}
			</time>
			<span className='col-start-2 col-end-4 truncate text-sm text-muted-foreground'>
				{message.message}
			</span>
		</button>
	);
}

function Detail({
	message,
	headingRef,
	onBack,
	onDelete,
}: {
	message: AdminMessage;
	headingRef: Ref<HTMLHeadingElement>;
	onBack: () => void;
	onDelete: () => void;
}) {
	const { a } = useAdminTexts();
	const t = a.messages;
	const dates = useMessageDates();
	const telegram = message.telegramUser?.replace(/^@/, '');

	const facts = [
		{ label: t.received, value: dates.full(message.createdAt) },
		{ label: t.email, value: message.email, href: `mailto:${message.email}` },
		message.phone && {
			label: t.phone,
			value: message.phone,
			href: `tel:${message.phone.replace(/[^+0-9]/g, '')}`,
		},
		telegram && { label: t.telegramUser, value: `@${telegram}`, href: `https://t.me/${telegram}` },
		{ label: t.delivery, value: <DeliveryPill status={message.telegramStatus} /> },
	].filter(Boolean) as { label: string; value: ReactNode; href?: string }[];

	return (
		<article className='flex h-full flex-col'>
			<button
				type='button'
				onClick={onBack}
				className='mb-4 inline-flex min-h-11 items-center gap-2 self-start rounded-sm text-sm text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:hidden'
			>
				<ArrowLeft aria-hidden='true' className='h-4 w-4' />
				{t.back}
			</button>

			<header className='flex flex-wrap items-start justify-between gap-4'>
				<h2
					ref={headingRef}
					tabIndex={-1}
					className='font-display text-2xl font-semibold tracking-[-0.02em] [overflow-wrap:anywhere] focus:outline-none'
				>
					{message.name}
				</h2>
				<Button
					variant='ghost'
					size='icon'
					className='text-destructive hover:bg-destructive/10 hover:text-destructive'
					aria-label={`${a.common.delete}: ${message.name}`}
					onClick={onDelete}
				>
					<Trash2 aria-hidden='true' className='h-4 w-4' />
				</Button>
			</header>

			<dl className='mt-4 grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2 text-[0.9375rem]'>
				{facts.map(fact => (
					<div key={fact.label} className='contents'>
						<dt className='text-muted-foreground'>{fact.label}</dt>
						<dd className='[overflow-wrap:anywhere]'>
							{fact.href ? (
								<a
									href={fact.href}
									target={fact.href.startsWith('http') ? '_blank' : undefined}
									rel='noopener noreferrer'
									className='rounded-sm font-medium underline decoration-anor decoration-2 underline-offset-4 hover:text-anor focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
								>
									{fact.value}
								</a>
							) : (
								fact.value
							)}
						</dd>
					</div>
				))}
			</dl>

			{/* Shown as written, whatever language the visitor used. */}
			<p className='mt-6 max-w-[65ch] flex-1 whitespace-pre-wrap border-t pt-6 text-lg leading-relaxed [overflow-wrap:anywhere]'>
				{message.message}
			</p>

			<footer className='mt-8 flex flex-wrap gap-3'>
				<Button asChild>
					<a href={`mailto:${message.email}`}>
						<Mail aria-hidden='true' className='mr-2 h-4 w-4' />
						{t.replyEmail}
					</a>
				</Button>
				{telegram && (
					<Button asChild variant='outline'>
						<a href={`https://t.me/${telegram}`} target='_blank' rel='noopener noreferrer'>
							<Send aria-hidden='true' className='mr-2 h-4 w-4' />
							{t.replyTelegram}
						</a>
					</Button>
				)}
				{message.phone && (
					<Button asChild variant='outline'>
						<a href={`tel:${message.phone.replace(/[^+0-9]/g, '')}`}>
							<Phone aria-hidden='true' className='mr-2 h-4 w-4' />
							{t.call}
						</a>
					</Button>
				)}
			</footer>
		</article>
	);
}

/**
 * The inbox: messages on the left, the open one on the right (on a phone, one at a
 * time). Opening a message marks it as read.
 */
export function MessagesAdmin() {
	const { a } = useAdminTexts();
	const t = a.messages;
	const [items, setItems] = useState<AdminMessage[] | null>(null);
	const [cursor, setCursor] = useState<string | null>(null);
	const [loading, setLoading] = useState(true);
	const [failed, setFailed] = useState(false);
	const [openId, setOpenId] = useState<string | null>(null);
	const [onlyUnread, setOnlyUnread] = useState(false);
	const [query, setQuery] = useState('');
	const [toDelete, setToDelete] = useState<AdminMessage | null>(null);
	const [deleting, setDeleting] = useState(false);

	// Where focus goes once the view has changed: the open message's heading, back to the
	// row that opened it, or the search box when that row is gone.
	type FocusTarget = { to: 'detail' } | { to: 'row'; id: string } | { to: 'search' };
	const [focusTarget, setFocusTarget] = useState<FocusTarget | null>(null);
	const detailHeading = useRef<HTMLHeadingElement>(null);
	const inbox = useRef<HTMLDivElement>(null);
	const search = useRef<HTMLInputElement>(null);

	useEffect(() => {
		if (!focusTarget) return;
		setFocusTarget(null);
		if (focusTarget.to === 'detail') return void detailHeading.current?.focus();
		const row =
			focusTarget.to === 'row'
				? inbox.current?.querySelector<HTMLElement>(
						`[data-message-id="${CSS.escape(focusTarget.id)}"]`
					)
				: null;
		(row ?? search.current)?.focus();
	}, [focusTarget]);

	const load = useCallback(async (after: string | null) => {
		setLoading(true);
		setFailed(false);
		try {
			const page = await adminFetch<Page>(`messages?limit=30${after ? `&cursor=${encodeURIComponent(after)}` : ''}`);
			setItems(current => (after && current ? [...current, ...page.items] : page.items));
			setCursor(page.nextCursor);
		} catch {
			setFailed(true);
		} finally {
			setLoading(false);
		}
	}, []);

	// The list arrives a page at a time, so the number of new messages comes from the API,
	// which counts all of them. Opening or deleting one adjusts it here.
	const [unreadTotal, setUnreadTotal] = useState<number | null>(null);
	const loadUnread = useCallback(async () => {
		try {
			setUnreadTotal((await adminFetch<{ count: number }>('messages/unread-count')).count);
		} catch {
			setUnreadTotal(null);
		}
	}, []);

	useEffect(() => {
		void load(null);
		void loadUnread();
	}, [load, loadUnread]);

	const loadedUnread = items?.filter(item => !item.readAt).length ?? 0;
	// Until the API has answered, the loaded messages give at least a lower bound.
	const unreadCount = Math.max(unreadTotal ?? 0, loadedUnread);
	const lessUnread = () => setUnreadTotal(current => (current === null ? null : Math.max(0, current - 1)));
	const visible = useMemo(() => {
		const needle = query.trim().toLowerCase();
		return (items ?? []).filter(
			item =>
				// The open message stays in the list after it is marked read.
				(!onlyUnread || !item.readAt || item.id === openId) &&
				(!needle ||
					[item.name, item.email, item.message].some(text => text.toLowerCase().includes(needle)))
		);
	}, [items, onlyUnread, query, openId]);
	const open = items?.find(item => item.id === openId) ?? null;

	const onOpen = async (message: AdminMessage) => {
		setOpenId(message.id);
		setFocusTarget({ to: 'detail' });
		if (message.readAt) return;
		try {
			const updated = await adminFetch<AdminMessage>(`messages/${message.id}/read`, {
				method: 'POST',
			});
			setItems(current => current?.map(item => (item.id === updated.id ? updated : item)) ?? null);
			lessUnread();
		} catch {
			// Reading still works; the message just keeps its "new" mark until next time.
		}
	};

	const onDelete = async () => {
		if (!toDelete) return;
		setDeleting(true);
		try {
			await adminFetch(`messages/${toDelete.id}`, { method: 'DELETE' });
			setItems(current => current?.filter(item => item.id !== toDelete.id) ?? null);
			if (!toDelete.readAt) lessUnread();
			if (openId === toDelete.id) {
				setOpenId(null);
				setFocusTarget({ to: 'search' });
			}
			setToDelete(null);
			toast.success(a.common.deleted);
		} catch {
			toast.error(a.common.actionFailed);
		} finally {
			setDeleting(false);
		}
	};

	const filterTab = (active: boolean) =>
		cn(
			'rounded-md px-3 py-1.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
			active ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent'
		);

	return (
		<>
			<PageHeader title={t.heading} lead={unreadCount > 0 ? t.unreadCount(unreadCount) : undefined} />
			<LoadState
				loading={loading && !items}
				failed={failed}
				onRetry={() => {
					void load(null);
					void loadUnread();
				}}
			/>

			{items && items.length === 0 && (
				<p className='rounded-lg border border-dashed p-8 text-center text-muted-foreground'>
					{t.empty}
				</p>
			)}

			{items && items.length > 0 && (
				<div className='grid grid-cols-[minmax(0,1fr)] overflow-hidden rounded-lg border bg-white dark:bg-secondary lg:min-h-[32rem] lg:grid-cols-[22rem_minmax(0,1fr)]'>
					<div ref={inbox} className={cn('lg:border-r', open && 'max-lg:hidden')}>
						<div className='space-y-3 border-b p-3'>
							<div className='relative'>
								<Search
									aria-hidden='true'
									className='pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground'
								/>
								<input
									ref={search}
									type='search'
									value={query}
									onChange={event => setQuery(event.target.value)}
									placeholder={t.search}
									aria-label={t.search}
									aria-describedby='message-search-hint'
									className={cn(controlClass, 'h-10 pl-9')}
								/>
							</div>
							{/* The API has no search; only the pages loaded so far are looked through. */}
							<p id='message-search-hint' className='text-xs text-muted-foreground'>
								{t.searchHint}
							</p>
							<div className='flex gap-1'>
								<button
									type='button'
									aria-pressed={!onlyUnread}
									onClick={() => setOnlyUnread(false)}
									className={filterTab(!onlyUnread)}
								>
									{t.all}
								</button>
								<button
									type='button'
									aria-pressed={onlyUnread}
									onClick={() => setOnlyUnread(true)}
									className={filterTab(onlyUnread)}
								>
									{t.unread}
									{unreadCount > 0 && ` ${unreadCount}`}
								</button>
							</div>
						</div>

						{visible.length === 0 ? (
							<p className='p-6 text-sm text-muted-foreground'>
								{cursor ? t.noMatchMore : t.noMatch}
							</p>
						) : (
							<ul className='divide-y'>
								{visible.map(message => (
									<li key={message.id}>
										<MessageRow
											message={message}
											selected={message.id === openId}
											onOpen={() => onOpen(message)}
										/>
									</li>
								))}
							</ul>
						)}

						{cursor && (
							<div className='border-t p-3'>
								<Button
									variant='outline'
									className='w-full'
									disabled={loading}
									onClick={() => load(cursor)}
								>
									{loading ? a.common.loading : t.loadMore}
								</Button>
							</div>
						)}
					</div>

					<div className={cn('p-5 sm:p-8', !open && 'max-lg:hidden')}>
						{open ? (
							<Detail
								message={open}
								headingRef={detailHeading}
								onBack={() => {
									setOpenId(null);
									setFocusTarget({ to: 'row', id: open.id });
								}}
								onDelete={() => setToDelete(open)}
							/>
						) : (
							<p className='grid h-full place-items-center text-center text-muted-foreground'>
								{t.pick}
							</p>
						)}
					</div>
				</div>
			)}

			<ConfirmDelete
				open={toDelete !== null}
				title={t.deleteTitle}
				body={toDelete ? t.deleteBody(toDelete.name) : ''}
				busy={deleting}
				onConfirm={onDelete}
				onCancel={() => setToDelete(null)}
			/>
		</>
	);
}
