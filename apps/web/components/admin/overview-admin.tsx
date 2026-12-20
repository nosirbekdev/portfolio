'use client';

import { localeHref } from '@/i18n/config';
import type {
	AdminExperience,
	AdminMessage,
	AdminProfile,
	AdminProject,
} from '@/interfaces/admin';
import { getYearsSince } from '@/lib/utils';
import { ArrowUpRight } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { MessageRow } from './messages-admin';
import { LoadState, PageHeader, useAdminTexts, useResource } from './ui';

/** How many of the newest messages the overview reads. */
const LATEST = 20;

const published = (items: { status: string }[]) =>
	items.filter(item => item.status === 'PUBLISHED').length;

/** Where things stand: what is public, what is waiting, and the newest messages. */
export function OverviewAdmin() {
	const { locale, a } = useAdminTexts();
	const t = a.overview;
	const router = useRouter();
	const profile = useResource<AdminProfile>('profile');
	const projects = useResource<AdminProject[]>('projects');
	const experiences = useResource<AdminExperience[]>('experiences');
	const messages = useResource<{ items: AdminMessage[]; nextCursor: string | null }>(
		`messages?limit=${LATEST}`
	);
	const unreadCount = useResource<{ count: number }>('messages/unread-count');

	// A site with no profile yet answers 404; that is not a failure here.
	const profileFailed = Boolean(profile.error && profile.error.status !== 404);
	const failed = Boolean(
		profileFailed || projects.error || experiences.error || messages.error || unreadCount.error
	);
	const ready =
		(profile.data || profile.error?.status === 404) &&
		projects.data &&
		experiences.data &&
		messages.data &&
		unreadCount.data;
	const retry = () => {
		void profile.reload();
		void projects.reload();
		void experiences.reload();
		void messages.reload();
		void unreadCount.reload();
	};

	if (!ready) {
		return (
			<>
				<PageHeader title={t.heading} />
				<LoadState loading={!failed} failed={failed} onRetry={retry} />
			</>
		);
	}

	const figures = [
		{
			label: t.projects,
			value: projects.data!.length,
			note: t.publishedOf(published(projects.data!), projects.data!.length),
			href: '/admin/projects',
		},
		{
			label: t.experiences,
			value: experiences.data!.length,
			note: t.publishedOf(published(experiences.data!), experiences.data!.length),
			href: '/admin/experiences',
		},
		{
			label: t.unread,
			value: unreadCount.data!.count,
			note: a.nav.messages,
			href: '/admin/messages',
		},
		{
			label: t.years,
			value: profile.data ? getYearsSince(profile.data.careerStartYear) : '—',
			note: t.yearsHint,
			href: '/admin/profile',
		},
	];

	return (
		<>
			<PageHeader title={t.heading} />

			<ul className='grid gap-4 sm:grid-cols-2'>
				{figures.map(figure => (
					<li key={figure.href}>
						<Link
							href={localeHref(locale, figure.href)}
							className='group flex h-full items-start justify-between gap-4 rounded-lg border bg-white p-5 transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:bg-secondary'
						>
							<span>
								<span className='block text-sm text-muted-foreground'>{figure.label}</span>
								<span className='mt-1 block font-display text-4xl font-semibold tabular-nums'>
									{figure.value}
								</span>
								<span className='mt-2 block text-sm text-muted-foreground'>{figure.note}</span>
							</span>
							<ArrowUpRight
								aria-hidden='true'
								className='h-5 w-5 flex-none text-muted-foreground transition-colors group-hover:text-foreground'
							/>
						</Link>
					</li>
				))}
			</ul>

			<section className='mt-10'>
				<div className='mb-4 flex flex-wrap items-baseline justify-between gap-3'>
					<h2 className='font-display text-lg font-semibold'>{t.latestMessages}</h2>
					<Link
						href={localeHref(locale, '/admin/messages')}
						className='rounded-sm text-sm underline decoration-anor decoration-2 underline-offset-4 hover:text-anor focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
					>
						{t.allMessages}
					</Link>
				</div>
				{messages.data!.items.length === 0 ? (
					<p className='rounded-lg border border-dashed p-8 text-center text-muted-foreground'>
						{t.noMessages}
					</p>
				) : (
					<ul className='divide-y overflow-hidden rounded-lg border bg-white dark:bg-secondary'>
						{messages.data!.items.slice(0, 4).map(message => (
							<li key={message.id}>
								<MessageRow
									message={message}
									onOpen={() => router.push(localeHref(locale, '/admin/messages'))}
								/>
							</li>
						))}
					</ul>
				)}
			</section>
		</>
	);
}
