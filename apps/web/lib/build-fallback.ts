const isBuild = () => process.env.NEXT_PHASE === 'phase-production-build';

let warnedAtBuild = false;

/**
 * Resolves `fallback` instead of failing, but only while `next build` prerenders: a page
 * built without the API is saved with the fallback and refilled by the first revalidation
 * once the API is up (API reads revalidate every five minutes, see lib/api.ts).
 *
 * At runtime the error is rethrown. An ISR regeneration that throws is discarded, so Next
 * keeps serving the last good copy instead of caching one without the API content; a page
 * rendered for the first time shows the error boundary.
 */
export async function withBuildFallback<T>(read: Promise<T>, fallback: T): Promise<T> {
	try {
		return await read;
	} catch (error) {
		if (!isBuild()) throw error;
		if (!warnedAtBuild) {
			warnedAtBuild = true;
			console.warn(
				'[api] Read failed during build; prerendering without API content. ' +
					'Pages fill in on the first revalidation after the API is up.',
				error instanceof Error ? error.message : error
			);
		}
		return fallback;
	}
}
