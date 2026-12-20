'use client';

import IkatBand from '@/components/shared/ikat-band';
import LanguageSwitch from '@/components/shared/language-switch';
import ModeToggle from '@/components/shared/mode-toggle';
import { localeHref, stripLocale } from '@/i18n/config';
import { cn } from '@/lib/utils';
import {
	AlertTriangle,
	ExternalLink,
	FolderKanban,
	GraduationCap,
	LayoutDashboard,
	LogOut,
	Mail,
	Tags,
	UserRound,
	type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { AdminError, loadSession, onSessionExpired, signOut, type AdminUser } from './api';
import { loginHref } from './login-form';
import { ConfirmDialog, ConfirmLeave, LoadState, useAdminTexts, useHasUnsavedChanges } from './ui';

const sections: { key: 'overview' | 'profile' | 'projects' | 'experiences' | 'categories' | 'messages'; route: string; icon: LucideIcon }[] = [
	{ key: 'overview', route: '/admin', icon: LayoutDashboard },
	{ key: 'profile', route: '/admin/profile', icon: UserRound },
	{ key: 'projects', route: '/admin/projects', icon: FolderKanban },
	{ key: 'experiences', route: '/admin/experiences', icon: GraduationCap },
	{ key: 'categories', route: '/admin/categories', icon: Tags },
	{ key: 'messages', route: '/admin/messages', icon: Mail },
];

/**
 * Frame of every admin page: checks the session, then shows the section list beside the
 * page. The login page renders bare.
 *
 * When the session ends while a page is open, the page stays as it is (so unsaved text can
 * still be copied) and a dialog offers to sign in again and come back here. While a form
 * has unsaved changes, the frame's own links ask before leaving it.
 */
export function AdminShell({ children }: { children: ReactNode }) {
	const { locale, a } = useAdminTexts();
	const router = useRouter();
	const path = stripLocale(usePathname());
	const isLogin = path === '/admin/login';
	const [user, setUser] = useState<AdminUser | null>(null);
	const [sessionFailed, setSessionFailed] = useState(false);
	const [attempt, setAttempt] = useState(0);
	const retry = useCallback(() => setAttempt(current => current + 1), []);
	// Read, not followed: moving between pages must not check the session again.
	const pathRef = useRef(path);
	pathRef.current = path;
	const [expired, setExpired] = useState(false);
	const [expiredOpen, setExpiredOpen] = useState(false);
	const unsaved = useHasUnsavedChanges();
	// What to do once the owner agrees to leave a form with unsaved changes.
	const [pendingLeave, setPendingLeave] = useState<(() => void) | null>(null);

	useEffect(
		() =>
			onSessionExpired(() => {
				setExpired(true);
				setExpiredOpen(true);
			}),
		[]
	);

	useEffect(() => {
		if (isLogin) {
			// Signing in again starts a fresh session.
			setExpired(false);
			setExpiredOpen(false);
			return;
		}
		let cancelled = false;
		setSessionFailed(false);
		loadSession()
			.then(found => !cancelled && setUser(found))
			.catch(err => {
				if (cancelled) return;
				// Only a missing or ended session sends the owner to sign in; a server or
				// network failure keeps them here with a way to try again.
				if (err instanceof AdminError && err.status === 401) {
					router.replace(loginHref(locale, pathRef.current));
				} else {
					setSessionFailed(true);
				}
			});
		return () => {
			cancelled = true;
		};
	}, [isLogin, locale, router, attempt]);

	if (isLogin) return <>{children}</>;

	const leaveIfAllowed = (go: () => void) => (unsaved ? setPendingLeave(() => go) : go());

	const onSignOut = () =>
		leaveIfAllowed(async () => {
			await signOut();
			router.replace(localeHref(locale, '/admin/login'));
		});

	// Section links and the language list are plain links; while a form has unsaved
	// changes, a click on one is held until the owner confirms. Links that open a new tab
	// (the site) leave the form as it is, so they pass.
	const guardLinks = (event: MouseEvent<HTMLElement>) => {
		if (!unsaved || event.defaultPrevented || event.button !== 0) return;
		if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
		const link = (event.target as HTMLElement).closest('a');
		if (!link || link.target === '_blank' || link.hasAttribute('download')) return;
		const url = new URL(link.href, window.location.href);
		if (url.origin !== window.location.origin || url.pathname === window.location.pathname) return;
		event.preventDefault();
		const href = `${url.pathname}${url.search}${url.hash}`;
		setPendingLeave(() => () => router.push(href));
	};

	const onLeave = () => {
		const go = pendingLeave;
		setPendingLeave(null);
		go?.();
	};

	const links = sections.map(section => {
		const active = path === section.route;
		return (
			<Link
				key={section.route}
				href={localeHref(locale, section.route)}
				aria-current={active ? 'page' : undefined}
				className={cn(
					// Small screens: a tile with the icon over the name, so all six fit in a grid.
					'flex min-w-0 flex-col items-center gap-1 rounded-md px-1 py-2 text-center text-[0.8125rem] leading-tight text-[color:color-mix(in_srgb,var(--thread-silk)_75%,transparent)] transition-colors hover:bg-white/10 hover:text-[color:var(--thread-silk)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--thread-saffron)] lg:flex-row lg:gap-3 lg:px-3 lg:py-2.5 lg:text-left lg:text-[0.9375rem] lg:leading-normal',
					active && 'bg-white/[0.14] font-medium text-[color:var(--thread-silk)]'
				)}
			>
				<section.icon aria-hidden='true' className='h-[1.125rem] w-[1.125rem] flex-none' />
				<span className='max-w-full [overflow-wrap:anywhere]'>{a.nav[section.key]}</span>
			</Link>
		);
	});

	return (
		<div className='min-h-screen lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]'>
			{/* The section list keeps the cloth's indigo in both themes. */}
			<aside
				onClickCapture={guardLinks}
				className='bg-[var(--thread-ground)] text-[color:var(--thread-silk)] lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col'
			>
				<IkatBand className='!h-3 lg:!h-16' />
				<p className='hidden px-6 pt-6 font-display text-lg font-semibold lg:block'>{a.title}</p>
				{/* Every section in view at any width: three tiles a row on a phone, one row of
				    six on a tablet, the sidebar list from lg up. */}
				<nav
					aria-label={a.nav.openMenu}
					className='grid grid-cols-3 gap-1 px-3 py-2 md:grid-cols-6 lg:mt-4 lg:flex lg:flex-1 lg:flex-col lg:px-3 lg:py-0'
				>
					{links}
				</nav>
				<div className='hidden border-t border-white/15 p-3 lg:block'>
					{user && <p className='truncate px-3 pb-2 text-sm text-[color:color-mix(in_srgb,var(--thread-silk)_60%,transparent)]'>{user.email}</p>}
					<button
						type='button'
						onClick={onSignOut}
						className='flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-[0.9375rem] text-[color:color-mix(in_srgb,var(--thread-silk)_75%,transparent)] transition-colors hover:bg-white/10 hover:text-[color:var(--thread-silk)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--thread-saffron)]'
					>
						<LogOut aria-hidden='true' className='h-[1.125rem] w-[1.125rem]' />
						{a.nav.signOut}
					</button>
				</div>
			</aside>

			<div className='min-w-0'>
				<div
					onClickCapture={guardLinks}
					className='flex h-14 items-center justify-end gap-1 border-b px-4 sm:px-8'
				>
					<Link
						href={localeHref(locale, '/')}
						target='_blank'
						className='mr-auto inline-flex items-center gap-2 rounded-sm text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
					>
						<ExternalLink aria-hidden='true' className='h-4 w-4' />
						{a.nav.viewSite}
					</Link>
					<LanguageSwitch />
					<ModeToggle />
					<button
						type='button'
						onClick={onSignOut}
						aria-label={a.nav.signOut}
						className='inline-flex h-10 w-10 items-center justify-center rounded-md hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:hidden'
					>
						<LogOut aria-hidden='true' className='h-5 w-5' />
					</button>
				</div>
				{expired && !expiredOpen && (
					<div
						role='status'
						className='flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-destructive/40 bg-destructive/5 px-4 py-3 text-sm sm:px-8'
					>
						<p className='flex items-center gap-2 font-medium'>
							<AlertTriangle aria-hidden='true' className='h-4 w-4 flex-none text-destructive' />
							{a.session.banner}
						</p>
						<Link
							href={loginHref(locale, path)}
							className='rounded-sm font-medium underline decoration-anor decoration-2 underline-offset-4 hover:text-anor focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
						>
							{a.session.signIn}
						</Link>
					</div>
				)}
				<main className='mx-auto w-full max-w-5xl px-4 py-8 sm:px-8 sm:py-10'>
					{user ? (
						children
					) : (
						<LoadState loading={!sessionFailed} failed={sessionFailed} onRetry={retry} />
					)}
				</main>
			</div>

			<ConfirmLeave
				open={pendingLeave !== null}
				onLeave={onLeave}
				onStay={() => setPendingLeave(null)}
			/>
			<ConfirmDialog
				open={expiredOpen}
				title={a.session.title}
				body={a.session.body}
				confirmLabel={a.session.signIn}
				cancelLabel={a.session.stay}
				confirmVariant='default'
				onConfirm={() => router.push(loginHref(locale, path))}
				onCancel={() => setExpiredOpen(false)}
			/>
		</div>
	);
}
