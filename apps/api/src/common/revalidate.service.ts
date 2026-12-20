import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export type ContentTag = 'profile' | 'projects' | 'categories' | 'experiences';

/**
 * Tells the web app that content changed so it can drop its cached pages.
 * Best effort: a failed call only means the site stays stale until its cache expires.
 */
@Injectable()
export class RevalidateService {
  private readonly logger = new Logger(RevalidateService.name);

  constructor(private readonly config: ConfigService) {}

  async notify(...tags: ContentTag[]): Promise<void> {
    const url = this.config.get<string>('WEB_REVALIDATE_URL');
    const secret = this.config.get<string>('WEB_REVALIDATE_SECRET');
    if (!url || !secret) return;

    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-revalidate-secret': secret },
        body: JSON.stringify({ tags }),
        signal: AbortSignal.timeout(3000),
      });
      if (!res.ok) this.logger.warn({ status: res.status, tags }, 'Web revalidation rejected');
    } catch (err) {
      this.logger.warn({ err, tags }, 'Web revalidation failed');
    }
  }
}
