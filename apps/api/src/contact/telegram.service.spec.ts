import { ConfigService } from '@nestjs/config';
import { TelegramService } from './telegram.service';

const config = (values: Record<string, string>) =>
  ({ get: (key: string) => values[key] }) as unknown as ConfigService;

describe('TelegramService', () => {
  const realFetch = global.fetch;
  let fetchMock: jest.Mock;
  let telegram: TelegramService;

  beforeEach(() => {
    fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof fetch;
    telegram = new TelegramService(config({ TG_BOT_API: 'token', TG_CHAT_ID: '42' }));
  });

  afterAll(() => {
    global.fetch = realFetch;
  });

  const answer = (status: number, body?: object, headers: Record<string, string> = {}) =>
    fetchMock.mockResolvedValueOnce(
      new Response(body ? JSON.stringify(body) : null, { status, headers }),
    );

  it('reports success', async () => {
    answer(200, { ok: true });
    await expect(telegram.send('hi')).resolves.toEqual({ ok: true });
  });

  it('treats 400 as permanent', async () => {
    answer(400, { ok: false, error_code: 400, description: 'Bad Request: message is too long' });
    await expect(telegram.send('hi')).resolves.toEqual({ ok: false, permanent: true });
  });

  it('reads retry_after from a 429 body', async () => {
    answer(429, { ok: false, error_code: 429, parameters: { retry_after: 17 } });
    await expect(telegram.send('hi')).resolves.toEqual({
      ok: false,
      permanent: false,
      retryAfterMs: 17_000,
    });
  });

  it('falls back to the Retry-After header and caps absurd pauses', async () => {
    answer(429, undefined, { 'retry-after': '5' });
    await expect(telegram.send('hi')).resolves.toMatchObject({ retryAfterMs: 5_000 });
    answer(429, { parameters: { retry_after: 10 ** 7 } });
    await expect(telegram.send('hi')).resolves.toMatchObject({ retryAfterMs: 3_600_000 });
  });

  it('treats a server error or a network failure as temporary', async () => {
    answer(502);
    await expect(telegram.send('hi')).resolves.toEqual({ ok: false, permanent: false });
    fetchMock.mockRejectedValueOnce(new TypeError('fetch failed'));
    await expect(telegram.send('hi')).resolves.toEqual({ ok: false, permanent: false });
  });

  it('does not call Telegram when it is not configured', async () => {
    const off = new TelegramService(config({}));
    await expect(off.send('hi')).resolves.toEqual({ ok: false, permanent: false });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
