import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/** Telegram refuses a text longer than this. */
export const TELEGRAM_TEXT_LIMIT = 4096;

export type SendResult =
  | { ok: true }
  /**
   * permanent: sending the same text again cannot work (400 Bad Request).
   * retryAfterMs: Telegram asked the bot to pause (429) for this long.
   */
  | { ok: false; permanent: boolean; retryAfterMs?: number };

@Injectable()
export class TelegramService {
  private readonly logger = new Logger(TelegramService.name);
  private readonly token?: string;
  private readonly chatId?: string;

  constructor(config: ConfigService) {
    this.token = config.get<string>('TG_BOT_API');
    this.chatId = config.get<string>('TG_CHAT_ID');
    if (!this.isConfigured) {
      this.logger.warn('Telegram is not configured, contact messages are stored only');
    }
  }

  get isConfigured(): boolean {
    return Boolean(this.token && this.chatId);
  }

  /** Says whether Telegram accepted the message, and if not, whether to try again. Never throws. */
  async send(text: string): Promise<SendResult> {
    if (!this.isConfigured) return { ok: false, permanent: false };
    try {
      // The bot token is part of the URL by Telegram's design, so the URL is never logged.
      const res = await fetch(`https://api.telegram.org/bot${this.token}/sendMessage`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        // No parse_mode: the text is user input and must be shown literally.
        body: JSON.stringify({ chat_id: this.chatId, text, disable_web_page_preview: true }),
        signal: AbortSignal.timeout(5000),
      });
      if (res.ok) return { ok: true };

      this.logger.warn({ status: res.status }, 'Telegram rejected the message');
      if (res.status === 400) return { ok: false, permanent: true };
      if (res.status === 429) {
        return { ok: false, permanent: false, retryAfterMs: await retryAfterMs(res) };
      }
      return { ok: false, permanent: false };
    } catch (err) {
      this.logger.warn({ reason: (err as Error).name }, 'Telegram request failed');
      return { ok: false, permanent: false };
    }
  }
}

/** Telegram puts the pause in the body (parameters.retry_after, seconds); a header may also carry it. */
async function retryAfterMs(res: Response): Promise<number> {
  let seconds = Number(res.headers.get('retry-after'));
  try {
    const body = (await res.json()) as { parameters?: { retry_after?: unknown } };
    const fromBody = Number(body?.parameters?.retry_after);
    if (Number.isFinite(fromBody) && fromBody > 0) seconds = fromBody;
  } catch {
    // No JSON body; the header (or the default) is used.
  }
  // An absurd value must not silence delivery for days.
  if (!Number.isFinite(seconds) || seconds <= 0) seconds = 30;
  return Math.min(seconds, 60 * 60) * 1000;
}
