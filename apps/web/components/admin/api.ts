// Browser-side client for the admin pages. Every call goes to /api/admin on this site,
// which holds the tokens (see app/api/admin/[...path]/route.ts).

export class AdminError extends Error {
	constructor(
		public status: number,
		public code: string,
		public detail?: string,
		/** Field-level messages from the API's validation, in English. */
		public errors: string[] = []
	) {
		super(detail ?? code);
	}
}

export interface AdminUser {
	id: string;
	email: string;
}

let accessExpiresAt = 0;
let renewal: Promise<AdminUser> | null = null;

// The session can end while a page is open (the refresh token ran out or was revoked).
// Admin calls report it here, so the frame can ask the owner to sign in again instead of
// every page showing its own failure.
const expiryListeners = new Set<() => void>();

/** Calls `listener` whenever an admin call finds the session has ended. Returns the unsubscribe. */
export function onSessionExpired(listener: () => void): () => void {
	expiryListeners.add(listener);
	return () => {
		expiryListeners.delete(listener);
	};
}

/** Passes the error on, first telling the listeners when it means the session has ended. */
function reportExpiry(err: unknown): never {
	if (err instanceof AdminError && err.status === 401) {
		accessExpiresAt = 0;
		expiryListeners.forEach(listener => listener());
	}
	throw err;
}

async function parse<T>(res: Response): Promise<T> {
	if (res.status === 204) return undefined as T;
	const body = await res.json().catch(() => null);
	if (!res.ok) {
		throw new AdminError(res.status, body?.code ?? 'INTERNAL', body?.detail, body?.errors ?? []);
	}
	return body as T;
}

/**
 * Runs `task` while holding a lock shared by every tab of this site, so two tabs never
 * renew the session at the same moment (the second would replay the refresh token the
 * first just used, and the API would end the session). Browsers without the Web Locks
 * API run it straight away, guarded only by the in-tab sharing in loadSession.
 */
function acrossTabs<T>(task: () => Promise<T>): Promise<T> {
	if (typeof navigator === 'undefined' || !navigator.locks) return task();
	return navigator.locks.request('admin-session-renewal', task);
}

/**
 * Who is signed in. Also renews the access token when it has run out. Calls made at the
 * same moment share one request, and tabs take turns (see acrossTabs), because the API
 * ends every session when the same refresh token is used twice.
 *
 * A tab that waited for the lock needs no check of its own: /api/admin/session first tries
 * the access-token cookie, which every tab shares, and refreshes only when that has run
 * out. If another tab renewed while this one waited, its new token is used as it is.
 */
export function loadSession(): Promise<AdminUser> {
	renewal ??= acrossTabs(() =>
		fetch('/api/admin/session', { cache: 'no-store' }).then(res =>
			parse<{ user: AdminUser; expiresIn: number }>(res)
		)
	)
		.then(session => {
			accessExpiresAt = Date.now() + session.expiresIn * 1000;
			return session.user;
		})
		.finally(() => {
			renewal = null;
		});
	return renewal;
}

export function adminFetch<T>(
	path: string,
	options: { method?: 'GET' | 'POST' | 'PUT' | 'DELETE'; body?: unknown } = {}
): Promise<T> {
	return send<T>(path, options).catch(reportExpiry);
}

async function send<T>(
	path: string,
	options: { method?: 'GET' | 'POST' | 'PUT' | 'DELETE'; body?: unknown }
): Promise<T> {
	return parse<T>(
		await withRenewal(() =>
			fetch(`/api/admin/${path}`, {
				method: options.method ?? 'GET',
				headers: options.body === undefined ? undefined : { 'content-type': 'application/json' },
				body: options.body === undefined ? undefined : JSON.stringify(options.body),
				cache: 'no-store',
			})
		)
	);
}

/**
 * Sends a request, renewing the session first when the access token is about to run out.
 * The token can also stop working before this tab expects it to (its cookie was cleared,
 * or the API no longer accepts it), so a 401 gets one silent renewal and the request is
 * sent once more. Only when that renewal fails does the 401 reach the caller, and the
 * owner is asked to sign in again. The renewal goes through loadSession, so it is shared
 * with other calls and other tabs (see acrossTabs).
 */
async function withRenewal(request: () => Promise<Response>): Promise<Response> {
	if (Date.now() > accessExpiresAt - 15_000) await loadSession();
	const res = await request();
	if (res.status !== 401) return res;

	accessExpiresAt = 0;
	await loadSession();
	return request();
}

export async function signIn(email: string, password: string): Promise<void> {
	const res = await fetch('/api/admin/login', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ email, password }),
	});
	const { expiresIn } = await parse<{ expiresIn: number }>(res);
	accessExpiresAt = Date.now() + expiresIn * 1000;
}

export async function signOut(): Promise<void> {
	await fetch('/api/admin/logout', { method: 'POST' });
	accessExpiresAt = 0;
}

export const MAX_FILE_BYTES = 4 * 1024 * 1024;
export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
/** Résumés and certificates may also be a PDF. */
export const DOCUMENT_TYPES = [...IMAGE_TYPES, 'application/pdf'];

/** Stores a file and resolves to the address to save with the record. */
export function uploadFile(file: File): Promise<string> {
	return upload(file).catch(reportExpiry);
}

async function upload(file: File): Promise<string> {
	const form = new FormData();
	form.append('file', file);
	const res = await withRenewal(() => fetch('/api/admin/uploads', { method: 'POST', body: form }));
	const saved = await parse<{ id: string }>(res);
	return `/api/media/${saved.id}`;
}
