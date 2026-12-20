import { revalidateTag } from 'next/cache';
import { NextResponse, type NextRequest } from 'next/server';

// The admin pages never talk to the API directly. They call this route on the site's own
// origin; it keeps the API tokens in httpOnly cookies and adds them to each request, so
// page scripts cannot read a token and the API needs no cross-site cookie.

export const dynamic = 'force-dynamic';

const ACCESS = 'admin_access';
const ACCESS_EXPIRES = 'admin_access_exp';
const REFRESH = 'admin_refresh';
const REFRESH_DAYS = 30;
const COOKIE_PATH = '/api/admin';

// Which cached public pages a change under each admin path makes stale.
const STALE_TAGS: Record<string, string[]> = {
	profile: ['profile'],
	projects: ['projects'],
	experiences: ['experiences'],
	categories: ['categories', 'projects'],
};

interface Tokens {
	accessToken: string;
	expiresIn: number;
	refreshToken: string;
}

function apiUrl(path: string): string {
	const base = process.env.API_URL;
	if (!base) throw new Error('API_URL is not defined');
	return `${base}${path}`;
}

/**
 * Every API call from here comes from this server's address, so the visitor's own address
 * is passed on for the API's rate limits. The API believes it only alongside the shared
 * secret, which never leaves the server.
 *
 * The address must be one the visitor cannot choose. request.ip is set by the hosting
 * platform (Vercel) and x-real-ip by a reverse proxy in front of a self-hosted server;
 * both overwrite what the client sent. x-forwarded-for is only appended to, so its first
 * entry is whatever the client wrote; the last entry, added by the proxy nearest this
 * server, is the only one to trust, and only as a last resort.
 */
function clientHeaders(request: NextRequest): Record<string, string> {
	const secret = process.env.PROXY_SECRET;
	if (!secret) return {};
	const ip =
		request.ip ||
		request.headers.get('x-real-ip')?.trim() ||
		request.headers.get('x-forwarded-for')?.split(',').pop()?.trim();
	return ip ? { 'x-client-ip': ip, 'x-proxy-secret': secret } : { 'x-proxy-secret': secret };
}

function problem(status: number, code: string, detail?: string) {
	return NextResponse.json({ status, code, detail }, { status });
}

/** Reads the API's token response; the refresh token arrives as a Set-Cookie header. */
async function readTokens(res: Response): Promise<Tokens | null> {
	if (!res.ok) return null;
	const body = (await res.json()) as { accessToken: string; expiresIn: number };
	const cookies = res.headers.getSetCookie?.() ?? [res.headers.get('set-cookie') ?? ''];
	const refreshToken = cookies
		.map(cookie => /(?:^|,\s*)refresh_token=([^;]+)/.exec(cookie)?.[1])
		.find(Boolean);
	if (!refreshToken) return null;
	return { accessToken: body.accessToken, expiresIn: body.expiresIn, refreshToken };
}

function withTokens(response: NextResponse, tokens: Tokens): NextResponse {
	const base = {
		httpOnly: true,
		secure: process.env.NODE_ENV === 'production',
		sameSite: 'strict' as const,
		path: COOKIE_PATH,
	};
	response.cookies.set(ACCESS, tokens.accessToken, { ...base, maxAge: tokens.expiresIn });
	response.cookies.set(ACCESS_EXPIRES, String(Date.now() + tokens.expiresIn * 1000), {
		...base,
		maxAge: tokens.expiresIn,
	});
	response.cookies.set(REFRESH, tokens.refreshToken, {
		...base,
		maxAge: REFRESH_DAYS * 24 * 60 * 60,
	});
	return response;
}

function withoutTokens(response: NextResponse): NextResponse {
	for (const name of [ACCESS, ACCESS_EXPIRES, REFRESH]) {
		response.cookies.set(name, '', { path: COOKIE_PATH, maxAge: 0 });
	}
	return response;
}

/** Changes are accepted only from this site's own pages. */
function sameOrigin(request: NextRequest): boolean {
	const origin = request.headers.get('origin');
	if (!origin) return false;
	try {
		return new URL(origin).host === request.headers.get('host');
	} catch {
		return false;
	}
}

async function login(request: NextRequest) {
	const body = await request.json().catch(() => null);
	const res = await fetch(apiUrl('/auth/login'), {
		method: 'POST',
		headers: {
			...clientHeaders(request),
			'content-type': 'application/json',
			'user-agent': request.headers.get('user-agent') ?? 'portfolio-admin',
		},
		body: JSON.stringify({ email: body?.email, password: body?.password }),
		cache: 'no-store',
	});
	const tokens = await readTokens(res.clone());
	if (!tokens) {
		const failure = await res.json().catch(() => null);
		const status = res.ok ? 502 : res.status;
		return NextResponse.json(failure ?? { status, code: 'INTERNAL' }, { status });
	}
	return withTokens(NextResponse.json({ expiresIn: tokens.expiresIn }), tokens);
}

async function logout(request: NextRequest) {
	const refresh = request.cookies.get(REFRESH)?.value;
	if (refresh) {
		await fetch(apiUrl('/auth/logout'), {
			method: 'POST',
			headers: { ...clientHeaders(request), cookie: `refresh_token=${refresh}` },
			cache: 'no-store',
		}).catch(() => undefined);
	}
	return withoutTokens(new NextResponse(null, { status: 204 }));
}

/** Only the API refusing the credentials ends a session; any other failure is an outage. */
function refused(res: Response): boolean {
	return res.status === 401 || res.status === 403;
}

/**
 * Answers who is signed in and for how long the access token still works, renewing it
 * from the refresh token when it has run out. The admin pages call this before a request
 * whenever the token is about to expire, one call at a time (see components/admin/api.ts).
 *
 * The cookies are cleared, and 401 answered, only when the API refuses the tokens. When it
 * fails for another reason (5xx, rate limit) the answer is 502 and the cookies stay, so the
 * admin pages offer a retry instead of signing the owner out.
 */
async function session(request: NextRequest) {
	const access = request.cookies.get(ACCESS)?.value;
	const expiresAt = Number(request.cookies.get(ACCESS_EXPIRES)?.value ?? 0);
	const secondsLeft = Math.floor((expiresAt - Date.now()) / 1000);

	if (access && secondsLeft > 30) {
		const me = await fetch(apiUrl('/auth/me'), {
			headers: { ...clientHeaders(request), authorization: `Bearer ${access}` },
			cache: 'no-store',
		});
		if (me.ok) return NextResponse.json({ user: await me.json(), expiresIn: secondsLeft });
		if (!refused(me)) return problem(502, 'INTERNAL', `API answered ${me.status}`);
	}

	const refresh = request.cookies.get(REFRESH)?.value;
	if (!refresh) return withoutTokens(problem(401, 'UNAUTHENTICATED'));

	const renewed = await fetch(apiUrl('/auth/refresh'), {
		method: 'POST',
		headers: {
			...clientHeaders(request),
			cookie: `refresh_token=${refresh}`,
			'user-agent': request.headers.get('user-agent') ?? 'portfolio-admin',
		},
		cache: 'no-store',
	});
	if (refused(renewed)) return withoutTokens(problem(401, 'UNAUTHENTICATED'));
	const tokens = await readTokens(renewed);
	if (!tokens) return problem(502, 'INTERNAL', `API answered ${renewed.status}`);

	// The refresh token has been rotated by now, so the new pair is kept whatever /me says.
	const me = await fetch(apiUrl('/auth/me'), {
		headers: { ...clientHeaders(request), authorization: `Bearer ${tokens.accessToken}` },
		cache: 'no-store',
	});
	if (refused(me)) return withoutTokens(problem(401, 'UNAUTHENTICATED'));
	if (!me.ok) return withTokens(problem(502, 'INTERNAL', `API answered ${me.status}`), tokens);
	return withTokens(
		NextResponse.json({ user: await me.json(), expiresIn: tokens.expiresIn }),
		tokens
	);
}

/** Everything else is passed to the API's /admin routes with the access token attached. */
async function forward(request: NextRequest, path: string[]) {
	const access = request.cookies.get(ACCESS)?.value;
	if (!access) return problem(401, 'UNAUTHENTICATED');

	const hasBody = request.method !== 'GET' && request.method !== 'DELETE';
	// A file upload keeps its own multipart content type; everything else is JSON.
	const isUpload = path[0] === 'uploads';
	const body = !hasBody ? undefined : isUpload ? await request.arrayBuffer() : await request.text();
	const contentType = isUpload ? request.headers.get('content-type') : 'application/json';
	const res = await fetch(
		apiUrl(`/admin/${path.map(encodeURIComponent).join('/')}${request.nextUrl.search}`),
		{
			method: request.method,
			headers: {
				...clientHeaders(request),
				authorization: `Bearer ${access}`,
				...(body && contentType ? { 'content-type': contentType } : {}),
			},
			body: body || undefined,
			cache: 'no-store',
		}
	);

	// A saved change shows on the public pages straight away.
	if (res.ok && request.method !== 'GET') {
		(STALE_TAGS[path[0]] ?? []).forEach(tag => revalidateTag(tag));
	}

	if (res.status === 204) return new NextResponse(null, { status: 204 });
	return new NextResponse(await res.text(), {
		status: res.status,
		headers: { 'content-type': res.headers.get('content-type') ?? 'application/json' },
	});
}

/** "." and ".." would be resolved by the URL parser and reach a different API route. */
function unsafeSegment(segment: string): boolean {
	return segment === '.' || segment === '..' || /[/\\]/.test(segment);
}

async function handle(request: NextRequest, { params }: { params: { path: string[] } }) {
	if (params.path.some(unsafeSegment)) return problem(400, 'BAD_REQUEST', 'Invalid path');
	const route = params.path.join('/');
	try {
		if (request.method !== 'GET' && !sameOrigin(request)) return problem(403, 'FORBIDDEN');
		if (route === 'login' && request.method === 'POST') return await login(request);
		if (route === 'logout' && request.method === 'POST') return await logout(request);
		if (route === 'session' && request.method === 'GET') return await session(request);
		return await forward(request, params.path);
	} catch {
		// The API did not answer at all.
		return problem(502, 'INTERNAL', 'API unreachable');
	}
}

export { handle as DELETE, handle as GET, handle as POST, handle as PUT };
