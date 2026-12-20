import { ContactMessage, DeliveryStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ContactService, formatForTelegram, MAX_ATTEMPTS } from './contact.service';
import { SendResult, TELEGRAM_TEXT_LIMIT, TelegramService } from './telegram.service';

const message = (overrides: Partial<ContactMessage> = {}): ContactMessage => ({
  id: '00000000-0000-4000-8000-000000000001',
  name: 'Ali Valiyev',
  email: 'ali@example.com',
  message: 'Salom',
  phone: null,
  telegramUser: null,
  telegramStatus: DeliveryStatus.PENDING,
  telegramAttempts: 0,
  readAt: null,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  ...overrides,
});

type Data = { telegramStatus?: DeliveryStatus; telegramAttempts?: number | { increment: number } };

/** One stored row and the few Prisma calls delivery makes, with the real claim semantics. */
function fakePrisma(row: ContactMessage) {
  const apply = (data: Data) => {
    if (data.telegramStatus) row.telegramStatus = data.telegramStatus;
    const attempts = data.telegramAttempts;
    if (typeof attempts === 'number') row.telegramAttempts = attempts;
    else if (attempts) row.telegramAttempts += attempts.increment;
  };
  const contactMessage = {
    findUnique: jest.fn(async () => ({ ...row })),
    findMany: jest.fn(async () => [{ id: row.id }]),
    updateMany: jest.fn(async ({ where, data }: { where: Partial<ContactMessage>; data: Data }) => {
      const matches = Object.entries(where).every(
        ([key, value]) => row[key as keyof ContactMessage] === value,
      );
      if (matches) apply(data);
      return { count: matches ? 1 : 0 };
    }),
    update: jest.fn(async ({ data }: { data: Data }) => {
      apply(data);
      return { ...row };
    }),
  };
  return { contactMessage } as unknown as PrismaService & { contactMessage: typeof contactMessage };
}

function setup(row: ContactMessage, results: SendResult[], isConfigured = true) {
  const prisma = fakePrisma(row);
  const send = jest.fn(async () => results.shift() ?? { ok: true as const });
  const telegram = { isConfigured, send } as unknown as TelegramService;
  const service = new ContactService(prisma, telegram);
  const deliver = (id = row.id) => (service as unknown as { deliver(id: string): Promise<void> }).deliver(id);
  return { prisma, send, service, deliver };
}

describe('formatForTelegram', () => {
  it('leaves a short message whole', () => {
    expect(formatForTelegram(message())).toBe(
      'Portfolio: yangi xabar\nIsm: Ali Valiyev\nEmail: ali@example.com\n\nSalom',
    );
  });

  it('cuts the message so the whole text fits, with a note', () => {
    const text = formatForTelegram(
      message({
        name: 'n'.repeat(100),
        email: `${'e'.repeat(240)}@example.com`,
        phone: '+998 90 123 45 67 89 01 23 45 67',
        telegramUser: `@${'u'.repeat(63)}`,
        message: 'm'.repeat(4000),
      }),
    );
    expect(text.length).toBeLessThanOrEqual(TELEGRAM_TEXT_LIMIT);
    expect(text).toMatch(/m\n\n… \(xabar qisqartirildi, toʻliq matn admin panelda\)$/);
    expect(text).toContain(`Email: ${'e'.repeat(240)}@example.com`);
  });

  it('keeps single-line fields on one line', () => {
    const text = formatForTelegram(
      message({
        name: 'Ali\r\nEmail: fake@example.com',
        phone: '+998\n90',
        telegramUser: '@ali\u2028x',
        message: 'line one\nline two',
      }),
    );
    expect(text).toBe(
      'Portfolio: yangi xabar\nIsm: Ali Email: fake@example.com\nEmail: ali@example.com\n' +
        'Telefon: +998 90\nTelegram: @ali x\n\nline one\nline two',
    );
  });

  it('never splits a character made of two UTF-16 units', () => {
    const text = formatForTelegram(message({ message: '😀'.repeat(3000) }));
    expect(text.length).toBeLessThanOrEqual(TELEGRAM_TEXT_LIMIT);
    expect(text).not.toMatch(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/);
  });
});

describe('ContactService delivery', () => {
  it('marks a delivered message as sent', async () => {
    const row = message();
    const { deliver, send } = setup(row, [{ ok: true }]);
    await deliver();
    expect(send).toHaveBeenCalledTimes(1);
    expect(row).toMatchObject({ telegramStatus: DeliveryStatus.SENT, telegramAttempts: 1 });
  });

  it('gives up at once when Telegram answers 400', async () => {
    const row = message();
    const { deliver, send } = setup(row, [{ ok: false, permanent: true }]);
    await deliver();
    expect(row).toMatchObject({ telegramStatus: DeliveryStatus.FAILED, telegramAttempts: MAX_ATTEMPTS });
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('keeps a temporary failure eligible for another attempt', async () => {
    const row = message();
    const { deliver } = setup(row, [{ ok: false, permanent: false }]);
    await deliver();
    expect(row).toMatchObject({ telegramStatus: DeliveryStatus.FAILED, telegramAttempts: 1 });
  });

  it('pauses every delivery for the retry_after of a 429', async () => {
    const row = message();
    const { deliver, send, service, prisma } = setup(row, [
      { ok: false, permanent: false, retryAfterMs: 60_000 },
    ]);
    await deliver();
    expect(send).toHaveBeenCalledTimes(1);

    await deliver();
    await service.retryUndelivered();
    expect(send).toHaveBeenCalledTimes(1);
    expect(prisma.contactMessage.findMany).not.toHaveBeenCalled();
    expect(row.telegramAttempts).toBe(1);
  });

  it('does not send again when the sent status cannot be saved', async () => {
    const row = message();
    const { deliver, send, service, prisma } = setup(row, [{ ok: true }]);
    prisma.contactMessage.updateMany
      .mockImplementationOnce(async ({ data }) => {
        row.telegramAttempts += (data.telegramAttempts as { increment: number }).increment;
        return { count: 1 };
      })
      .mockRejectedValueOnce(new Error('database went away'));

    await deliver();
    expect(row.telegramStatus).toBe(DeliveryStatus.PENDING);

    // The next run saves the status instead of sending a second copy.
    await service.retryUndelivered();
    expect(send).toHaveBeenCalledTimes(1);
    expect(row.telegramStatus).toBe(DeliveryStatus.SENT);
  });

  it('does not send when another run claimed the attempt first', async () => {
    const row = message();
    const { deliver, send, prisma } = setup(row, []);
    prisma.contactMessage.findUnique.mockResolvedValueOnce({ ...row, telegramAttempts: 3 });
    await deliver();
    expect(send).not.toHaveBeenCalled();
  });

  it('retries only messages whose backoff has passed', async () => {
    const now = new Date('2026-01-01T12:00:00Z').getTime();
    jest.useFakeTimers({ now });
    try {
      const { service, prisma } = setup(message({ telegramStatus: DeliveryStatus.FAILED }), []);
      await service.retryUndelivered();
      const calls = prisma.contactMessage.findMany.mock.calls as unknown as [{ where: any }][];
      const where = calls[0][0].where;
      const minutes = where.OR.map(
        (c: { createdAt: { lt: Date } }) => (now - c.createdAt.lt.getTime()) / 60_000,
      );
      expect(where.OR.map((c: { telegramAttempts: number }) => c.telegramAttempts)).toEqual([
        0, 1, 2, 3, 4,
      ]);
      expect(minutes).toEqual([1, 2, 6, 14, 30]);
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('ContactService without Telegram', () => {
  const dto = {
    id: '00000000-0000-4000-8000-000000000002',
    name: 'Ali Valiyev',
    email: 'ali@example.com',
    message: 'Salom, dunyo',
  };
  const stored = (prisma: { contactMessage: object }) => {
    const create = jest.fn(async () => ({}));
    Object.assign(prisma.contactMessage, { create });
    return create;
  };

  it('stores a new message as SKIPPED and never tries to send it', async () => {
    const { service, prisma, send } = setup(message(), [], false);
    const create = stored(prisma);
    await service.submit(dto);
    expect(create).toHaveBeenCalledWith({
      data: expect.objectContaining({ id: dto.id, telegramStatus: DeliveryStatus.SKIPPED }),
    });
    expect(prisma.contactMessage.findUnique).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  it('stores a new message as PENDING when Telegram is configured', async () => {
    const { service, prisma } = setup(message(), []);
    const create = stored(prisma);
    await service.submit(dto);
    expect(create).toHaveBeenCalledWith({
      data: expect.objectContaining({ telegramStatus: DeliveryStatus.PENDING }),
    });
  });

  it('never delivers a SKIPPED message, even once Telegram is configured', async () => {
    const row = message({ telegramStatus: DeliveryStatus.SKIPPED });
    const { deliver, send } = setup(row, []);
    await deliver();
    expect(send).not.toHaveBeenCalled();
    expect(row).toMatchObject({ telegramStatus: DeliveryStatus.SKIPPED, telegramAttempts: 0 });
  });

  it('leaves SKIPPED messages out of the retry run', async () => {
    const { service, prisma } = setup(message(), []);
    await service.retryUndelivered();
    const calls = prisma.contactMessage.findMany.mock.calls as unknown as [
      { where: { telegramStatus: { in: DeliveryStatus[] } } },
    ][];
    expect(calls[0][0].where.telegramStatus.in).toEqual([
      DeliveryStatus.PENDING,
      DeliveryStatus.FAILED,
    ]);
  });
});
