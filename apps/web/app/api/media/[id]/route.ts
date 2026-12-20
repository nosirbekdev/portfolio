import { NextResponse } from 'next/server';

// Images uploaded in the admin panel are stored by the API. They are served from the
// site's own address, so a stored address like "/api/media/abc" works wherever the API
// itself is hosted.

export const dynamic = 'force-dynamic';

// Error answers must not be cached: an id that 404s now may exist after the next upload.
function failure(status: number) {
	return new NextResponse(null, { status, headers: { 'cache-control': 'no-store' } });
}

export async function GET(_request: Request, { params }: { params: { id: string } }) {
	const base = process.env.API_URL;
	if (!base || !/^[a-z0-9]{10,40}$/.test(params.id)) return failure(404);

	// Streamed straight through, never through Next's data cache: files run up to 4 MB and
	// that cache refuses entries over 2 MB. Browsers and CDNs cache the answer instead.
	let upstream: Response;
	try {
		upstream = await fetch(`${base}/uploads/${params.id}`, { cache: 'no-store' });
	} catch {
		return failure(502);
	}
	if (upstream.status !== 200) {
		// Not awaited: under Next's patched fetch the cancel never settles, which hung every
		// request for a missing file.
		void upstream.body?.cancel().catch(() => undefined);
		return failure(upstream.ok ? 502 : upstream.status);
	}

	return new NextResponse(upstream.body, {
		headers: {
			'content-type': upstream.headers.get('content-type') ?? 'application/octet-stream',
			// An upload never changes once stored.
			'cache-control': 'public, max-age=31536000, immutable',
			'x-content-type-options': 'nosniff',
			// Opened directly (an SVG, say), the file runs with no script and no origin.
			'content-security-policy': 'sandbox',
		},
	});
}
