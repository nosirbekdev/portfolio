import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ContactMessage, DeliveryStatus, Prisma } from '@prisma/client';
import { decodeCursor, encodeCursor } from '../common/cursor';
import { PrismaService } from '../prisma/prisma.service';
import { CreateContactDto, ListMessagesQuery } from './contact.dto';
import { TELEGRAM_TEXT_LIMIT, TelegramService } from './telegram.service';

export const MAX_ATTEMPTS = 5;
const RETRY_EVERY_MS = 60 * 1000;
// Rows this new are left to the delivery started by submit().
const FRESH_MS = 60 * 1000;
/**
 * Exponential backoff without a "next attempt" column: after n attempts, the next one is
 * due BACKOFF_BASE_MS * (2^n - 1) after the message was created, i.e. 2, 6, 14 and 30
 * minutes. Derived from createdAt and telegramAttempts only, so it survives restarts.
 */
const BACKOFF_BASE_MS = 2 * 60 * 1000;
const TRUNCATED_NOTE = '\n\n… (xabar qisqartirildi, toʻliq matn admin panelda)';

@Injectable()
export class ContactService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ContactService.name);
  private timer?: NodeJS.Timeout;
  /**
   * Set when Telegram answers 429 with retry_after. The limit applies to the bot as a whole,
   * so every delivery waits. Kept in memory: after a restart the next 429 sets it again.
   */
  private pausedUntil = 0;
  /**
   * Messages Telegram accepted whose SENT status could not be saved. This process never
   * sends them again, and saving the status is retried on the next run.
   */
  private readonly sentUnsaved = new Set<string>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly telegram: TelegramService,
  ) {}

  onModuleInit(): void {
    if (!this.telegram.isConfigured) return;
    this.timer = setInterval(() => void this.retryUndelivered(), RETRY_EVERY_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.timer);
  }

  /**
   * The message is stored first; Telegram is told afterwards and outside the request,
   * so a slow or failing Telegram can neither lose a message nor delay the visitor.
   */
  async submit(dto: CreateContactDto): Promise<{ id: string }> {
    // Bots fill every field. Answer as if it worked and store nothing.
    if (dto.website) {
      this.logger.log('Contact submission dropped by honeypot');
      return { id: dto.id };
    }

    try {
      await this.prisma.contactMessage.create({
        data: {
          id: dto.id,
          name: dto.name,
          email: dto.email,
          message: dto.message,
          phone: dto.phone,
          telegramUser: dto.telegramUser,
          // Without Telegram there is nothing to send, now or later, so the admin panel
          // shows "not sent" instead of a delivery that never finishes.
          telegramStatus: this.telegram.isConfigured
            ? DeliveryStatus.PENDING
            : DeliveryStatus.SKIPPED,
        },
      });
    } catch (err) {
      // Same id again means the visitor's browser retried: already stored, nothing to do.
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        return { id: dto.id };
      }
      throw err;
    }

    if (this.telegram.isConfigured) void this.deliver(dto.id);
    return { id: dto.id };
  }

  async list(query: ListMessagesQuery) {
    // Rows after the cursor in (createdAt desc, id asc) order; matches the orderBy below.
    const after = query.cursor && decodeCursor(query.cursor, { c: 'date', i: 'uuid' });
    const rows = await this.prisma.contactMessage.findMany({
      where: after
        ? { OR: [{ createdAt: { lt: after.c } }, { createdAt: after.c, id: { gt: after.i } }] }
        : undefined,
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      take: query.limit + 1,
    });
    const page = rows.slice(0, query.limit);
    const last = page[page.length - 1];
    return {
      items: page,
      nextCursor:
        rows.length > query.limit
          ? encodeCursor({ c: last.createdAt.toISOString(), i: last.id })
          : null,
    };
  }

  async unreadCount(): Promise<{ count: number }> {
    return { count: await this.prisma.contactMessage.count({ where: { readAt: null } }) };
  }

  async markRead(id: string) {
    return this.prisma.contactMessage.update({ where: { id }, data: { readAt: new Date() } });
  }

  /** Removes a message for good: spam, or a sender who asked for their details to go. */
  async remove(id: string): Promise<void> {
    await this.prisma.contactMessage.delete({ where: { id } });
  }

  async retryUndelivered(): Promise<void> {
    try {
      for (const id of [...this.sentUnsaved]) await this.saveSent(id);
      if (Date.now() < this.pausedUntil) return;

      const now = Date.now();
      const pending = await this.prisma.contactMessage.findMany({
        where: {
          // SKIPPED rows were stored while Telegram was off and are never sent.
          telegramStatus: { in: [DeliveryStatus.PENDING, DeliveryStatus.FAILED] },
          // Only rows whose backoff has passed: one condition per attempt count.
          OR: Array.from({ length: MAX_ATTEMPTS }, (_, attempts) => ({
            telegramAttempts: attempts,
            createdAt: { lt: new Date(now - backoffMs(attempts)) },
          })),
        },
        orderBy: { createdAt: 'asc' },
        take: 20,
        select: { id: true },
      });
      for (const { id } of pending) await this.deliver(id);
    } catch (err) {
      this.logger.error({ err }, 'Retry of undelivered contact messages failed');
    }
  }

  private async deliver(id: string): Promise<void> {
    try {
      if (this.sentUnsaved.has(id) || Date.now() < this.pausedUntil) return;
      const message = await this.prisma.contactMessage.findUnique({ where: { id } });
      if (!message || message.telegramStatus === DeliveryStatus.SENT) return;
      // Stored while Telegram was off; only PENDING and FAILED rows are ever sent.
      if (message.telegramStatus === DeliveryStatus.SKIPPED) return;
      if (!this.telegram.isConfigured) return;

      // Claim the attempt first so two overlapping runs cannot both send.
      const claimed = await this.prisma.contactMessage.updateMany({
        where: { id, telegramAttempts: message.telegramAttempts, telegramStatus: message.telegramStatus },
        data: { telegramAttempts: { increment: 1 } },
      });
      if (claimed.count !== 1) return;

      const result = await this.telegram.send(formatForTelegram(message));
      if (result.ok) {
        await this.saveSent(id);
        return;
      }

      if (result.retryAfterMs) this.pausedUntil = Date.now() + result.retryAfterMs;
      await this.prisma.contactMessage.update({
        where: { id },
        data: {
          telegramStatus: DeliveryStatus.FAILED,
          // Telegram refused the request itself; sending it again cannot help.
          telegramAttempts: result.permanent ? MAX_ATTEMPTS : undefined,
        },
      });
      this.logger.warn(
        { messageId: id, permanent: result.permanent },
        'Contact message not delivered to Telegram',
      );
    } catch (err) {
      this.logger.error({ err, messageId: id }, 'Contact delivery crashed');
    }
  }

  /**
   * Records a delivery Telegram accepted. If the database fails here the id is kept in
   * memory, so the message is not sent a second time and the status is saved later.
   */
  private async saveSent(id: string): Promise<void> {
    try {
      await this.prisma.contactMessage.updateMany({
        where: { id },
        data: { telegramStatus: DeliveryStatus.SENT },
      });
      this.sentUnsaved.delete(id);
    } catch (err) {
      this.sentUnsaved.add(id);
      this.logger.error({ err, messageId: id }, 'Delivered contact message could not be marked sent');
    }
  }
}

/** How long after creation a message with this many attempts may be tried again. */
function backoffMs(attempts: number): number {
  return attempts === 0 ? FRESH_MS : BACKOFF_BASE_MS * (2 ** attempts - 1);
}

/**
 * The Telegram text for a message. Name, email and the other short fields always fit; a
 * long message is cut so the whole text stays within Telegram's limit, with a note.
 */
export function formatForTelegram(m: ContactMessage): string {
  const head = [
    'Portfolio: yangi xabar',
    `Ism: ${oneLine(m.name)}`,
    `Email: ${oneLine(m.email)}`,
    m.phone ? `Telefon: ${oneLine(m.phone)}` : null,
    m.telegramUser ? `Telegram: ${oneLine(m.telegramUser)}` : null,
  ]
    .filter((line) => line !== null)
    .join('\n');
  return `${head}\n\n${fit(m.message, TELEGRAM_TEXT_LIMIT - head.length - 2)}`;
}

/**
 * Single-line fields stay on their line even if a row predates input validation, so a
 * stored name cannot fake an "Email:" line of its own. Runs of line breaks and other control
 * characters become one space.
 */
function oneLine(value: string): string {
  return value.replace(/[\p{Cc}\u2028\u2029]+/gu, ' ');
}

function fit(text: string, room: number): string {
  if (text.length <= room) return text;
  let cut = Math.max(room - TRUNCATED_NOTE.length, 0);
  // Never split an emoji or another character made of two UTF-16 units.
  const last = text.charCodeAt(cut - 1);
  if (last >= 0xd800 && last <= 0xdbff) cut -= 1;
  return `${text.slice(0, cut).trimEnd()}${TRUNCATED_NOTE}`;
}
