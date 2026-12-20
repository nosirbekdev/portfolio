import { Header } from '@nestjs/common';

/**
 * Public read endpoints: short shared cache, served stale while the web app refetches.
 * Nest sets this header before the handler runs; ProblemFilter replaces it with no-store
 * when the request ends in an error, so only successful responses are cached.
 */
export const PublicCache = () =>
  Header('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
