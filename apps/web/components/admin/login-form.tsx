'use client';

import IkatBand from '@/components/shared/ikat-band';
import LanguageSwitch from '@/components/shared/language-switch';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { localeHref, stripLocale, type Locale } from '@/i18n/config';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { AdminError, signIn } from './api';
import { useAdminTexts } from './ui';

/**
 * Where to go after signing in. Only a page of this site's admin panel is accepted, so a
 * crafted link cannot send the owner to another site; anything else opens the overview.
 */
export function safeNextPath(next: string | null): string {
	const fallback = '/admin';
	// One leading slash only: "//host" and "/\host" are read as other sites.
	if (!next || !/^\/(?![/\\])/.test(next) || /[\\\u0000-\u001f]/.test(next)) return fallback;
	try {
		const base = 'https://admin.invalid';
		const url = new URL(next, base);
		if (url.origin !== base) return fallback;
		const path = stripLocale(url.pathname);
		const inPanel = path === '/admin' || path.startsWith('/admin/');
		return inPanel && path !== '/admin/login' ? path : fallback;
	} catch {
		return fallback;
	}
}

/** The sign-in page, set to come back to `path` (a path without the language prefix). */
export function loginHref(locale: Locale, path?: string): string {
	const next = path && path !== '/admin' ? `?next=${encodeURIComponent(path)}` : '';
	return localeHref(locale, `/admin/login${next}`);
}

export function LoginForm() {
	const { locale, a } = useAdminTexts();
	const router = useRouter();
	const [email, setEmail] = useState('');
	const [password, setPassword] = useState('');
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const onSubmit = async (event: FormEvent) => {
		event.preventDefault();
		setBusy(true);
		setError(null);
		try {
			await signIn(email.trim(), password);
			const next = new URLSearchParams(window.location.search).get('next');
			router.replace(localeHref(locale, safeNextPath(next)));
		} catch (err) {
			const status = err instanceof AdminError ? err.status : 0;
			setError(
				status === 429 ? a.login.locked : status === 401 || status === 422 ? a.login.wrong : a.login.unreachable
			);
			setBusy(false);
		}
	};

	return (
		<div className='flex min-h-screen flex-col'>
			<IkatBand className='!h-24' />
			<div className='flex justify-end px-4 pt-3 sm:px-8'>
				<LanguageSwitch />
			</div>
			<main className='mx-auto w-full max-w-sm flex-1 px-4 pb-16 pt-10 sm:pt-16'>
				<h1 className='font-display text-3xl font-semibold tracking-[-0.02em]'>
					{a.login.heading}
				</h1>
				<p className='mt-2 text-muted-foreground'>{a.login.lead}</p>

				<form onSubmit={onSubmit} className='mt-8 grid gap-5'>
					<div>
						<Label htmlFor='login-email' className='mb-1.5 block text-sm font-medium'>
							{a.login.email}
						</Label>
						<Input
							id='login-email'
							type='email'
							autoComplete='username'
							required
							value={email}
							onChange={event => setEmail(event.target.value)}
							disabled={busy}
						/>
					</div>
					<div>
						<Label htmlFor='login-password' className='mb-1.5 block text-sm font-medium'>
							{a.login.password}
						</Label>
						<Input
							id='login-password'
							type='password'
							autoComplete='current-password'
							required
							value={password}
							onChange={event => setPassword(event.target.value)}
							disabled={busy}
						/>
					</div>
					{error && (
						<p role='alert' className='text-sm font-medium text-destructive'>
							{error}
						</p>
					)}
					<Button type='submit' size='lg' disabled={busy} className='text-base'>
						{busy ? a.login.submitting : a.login.submit}
					</Button>
				</form>
			</main>
		</div>
	);
}
