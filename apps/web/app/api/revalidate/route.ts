import { timingSafeEqual } from 'crypto';
import { revalidateTag } from 'next/cache';
import { NextResponse } from 'next/server';

const ALLOWED_TAGS = ['profile', 'projects', 'categories', 'experiences'];

function secretMatches(given: string | null): boolean {
	const expected = process.env.REVALIDATE_SECRET;
	if (!expected || !given) return false;
	const a = Buffer.from(given);
	const b = Buffer.from(expected);
	return a.length === b.length && timingSafeEqual(a, b);
}

/** Called by the API after content changes, so cached pages show the new content at once. */
export async function POST(request: Request) {
	if (!secretMatches(request.headers.get('x-revalidate-secret'))) {
		return NextResponse.json({ error: 'Not allowed' }, { status: 401 });
	}

	const body = await request.json().catch(() => null);
	const tags: string[] = Array.isArray(body?.tags)
		? body.tags.filter((tag: unknown) => ALLOWED_TAGS.includes(tag as string))
		: [];
	tags.forEach(tag => revalidateTag(tag));

	return NextResponse.json({ revalidated: tags });
}
