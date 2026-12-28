import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../src/clients/errors.js';
import { TelegramClient } from '../../src/clients/telegram.js';

const TEST_TOKEN = '123456:SECRET_TELEGRAM_TOKEN';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('TelegramClient', () => {
  it('calls getMe and maps the bot profile', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      jsonResponse({
        ok: true,
        result: { id: 42, username: 'luckyfox_bot', first_name: 'LuckyFoxCode' },
      }),
    );

    const client = new TelegramClient({ botToken: TEST_TOKEN, fetchImpl: fetchMock });
    const profile = await client.getMe();

    expect(profile).toEqual({
      id: 42,
      username: 'luckyfox_bot',
      firstName: 'LuckyFoxCode',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(`https://api.telegram.org/bot${TEST_TOKEN}/getMe`);
    expect(init?.method).toBe('GET');
  });

  it('sends a JSON text message with optional parseMode', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      jsonResponse({
        ok: true,
        result: { message_id: 101, chat: { id: -100123 } },
      }),
    );

    const client = new TelegramClient({ botToken: TEST_TOKEN, fetchImpl: fetchMock });
    const sent = await client.sendMessage({
      chatId: '@testchannel',
      text: '<b>Hello</b>',
      parseMode: 'HTML',
    });

    expect(sent).toEqual({ messageId: 101, chatId: -100123 });
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(`https://api.telegram.org/bot${TEST_TOKEN}/sendMessage`);
    expect(init?.method).toBe('POST');
    expect(JSON.parse(String(init?.body))).toEqual({
      chat_id: '@testchannel',
      text: '<b>Hello</b>',
      parse_mode: 'HTML',
    });
  });

  it('uploads a photo using multipart FormData with caption and filename', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      jsonResponse({
        ok: true,
        result: { message_id: 202, chat: { id: -100123 } },
      }),
    );

    const client = new TelegramClient({ botToken: TEST_TOKEN, fetchImpl: fetchMock });
    const bytes = new Uint8Array([137, 80, 78, 71]);
    const sent = await client.sendPhoto({
      chatId: '@testchannel',
      photo: { bytes, filename: 'overlay.png', contentType: 'image/png' },
      caption: 'New overlay scene',
      parseMode: 'HTML',
    });

    expect(sent).toEqual({ messageId: 202, chatId: -100123 });
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(`https://api.telegram.org/bot${TEST_TOKEN}/sendPhoto`);
    expect(init?.body).toBeInstanceOf(FormData);

    const formData = init?.body as FormData;
    expect(formData.get('chat_id')).toBe('@testchannel');
    expect(formData.get('caption')).toBe('New overlay scene');
    expect(formData.get('parse_mode')).toBe('HTML');

    const photoField = formData.get('photo');
    expect(photoField).toBeInstanceOf(File);
    expect((photoField as File).name).toBe('overlay.png');
    expect((photoField as File).type).toBe('image/png');
  });

  it('throws ApiError with retryAfterSeconds on rate limit without leaking token', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      jsonResponse(
        {
          ok: false,
          error_code: 429,
          description: `Too Many Requests (bot ${TEST_TOKEN})`,
          parameters: { retry_after: 12 },
        },
        429,
      ),
    );

    const client = new TelegramClient({ botToken: TEST_TOKEN, fetchImpl: fetchMock });

    await expect(
      client.sendMessage({ chatId: '@testchannel', text: 'Ping' }),
    ).rejects.toMatchObject({
      name: 'ApiError',
      provider: 'telegram',
      status: 429,
      retryAfterSeconds: 12,
    });

    try {
      const retryFetch = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(
          jsonResponse({ ok: false, error_code: 403, description: `Forbidden ${TEST_TOKEN}` }, 403),
        );
      const retryClient = new TelegramClient({ botToken: TEST_TOKEN, fetchImpl: retryFetch });
      await retryClient.sendMessage({ chatId: '@testchannel', text: 'Ping' });
      expect.fail('Expected ApiError');
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      expect((error as ApiError).message).not.toContain(TEST_TOKEN);
      expect((error as ApiError).message).toContain('[REDACTED]');
    }
  });

  it('redacts bot token when fetch rejects with a network error', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new Error(`Failed fetching /bot${TEST_TOKEN}/sendMessage`));

    const client = new TelegramClient({ botToken: TEST_TOKEN, fetchImpl: fetchMock });

    try {
      await client.sendMessage({ chatId: '@testchannel', text: 'Ping' });
      expect.fail('Expected ApiError');
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      expect((error as ApiError).message).not.toContain(TEST_TOKEN);
      expect((error as ApiError).message).toContain('[REDACTED]');
    }
  });

  it('throws ApiError when Telegram returns non-JSON response', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('<html>502 Bad Gateway</html>', { status: 502 }));

    const client = new TelegramClient({ botToken: TEST_TOKEN, fetchImpl: fetchMock });

    await expect(client.getMe()).rejects.toMatchObject({
      name: 'ApiError',
      provider: 'telegram',
      status: 502,
    });
  });

  it('throws ApiError when Telegram ok payload has unexpected shape', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ ok: true, result: { unexpected: true } }));

    const client = new TelegramClient({ botToken: TEST_TOKEN, fetchImpl: fetchMock });

    await expect(client.getMe()).rejects.toMatchObject({
      name: 'ApiError',
      provider: 'telegram',
      status: 200,
    });
  });
});
