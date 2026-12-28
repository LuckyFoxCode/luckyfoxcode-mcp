import { z } from 'zod';
import { ApiError, type ImageAttachment } from './errors.js';

const TELEGRAM_API_BASE = 'https://api.telegram.org';
const DEFAULT_TIMEOUT_MS = 15_000;

export type TelegramParseMode = 'HTML' | 'MarkdownV2';

export interface TelegramClientOptions {
  readonly botToken: string;
  readonly fetchImpl?: typeof fetch;
  readonly timeoutMs?: number;
}

export interface SendTelegramMessageInput {
  readonly chatId: string;
  readonly text: string;
  readonly parseMode?: TelegramParseMode;
}

export interface SendTelegramPhotoInput {
  readonly chatId: string;
  readonly photo: ImageAttachment;
  readonly caption?: string;
  readonly parseMode?: TelegramParseMode;
}

export interface TelegramSentMessage {
  readonly messageId: number;
  readonly chatId: number;
}

export interface TelegramBotProfile {
  readonly id: number;
  readonly username: string;
  readonly firstName: string;
}

const telegramErrorSchema = z.object({
  ok: z.literal(false),
  error_code: z.number().optional(),
  description: z.string().optional(),
  parameters: z
    .object({
      retry_after: z.number().optional(),
    })
    .optional(),
});

const telegramMessageResultSchema = z.object({
  message_id: z.number(),
  chat: z.object({
    id: z.number(),
  }),
});

const telegramBotProfileResultSchema = z.object({
  id: z.number(),
  username: z.string(),
  first_name: z.string(),
});

const telegramOkEnvelopeSchema = z.object({
  ok: z.literal(true),
  result: z.unknown(),
});

function redactToken(text: string, token: string): string {
  return token.length > 0 ? text.replaceAll(token, '[REDACTED]') : text;
}

export class TelegramClient {
  readonly #botToken: string;
  readonly #fetchImpl: typeof fetch;
  readonly #timeoutMs: number;

  constructor(options: TelegramClientOptions) {
    this.#botToken = options.botToken;
    this.#fetchImpl = options.fetchImpl ?? fetch;
    this.#timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  }

  async getMe(): Promise<TelegramBotProfile> {
    const result = await this.#request('getMe', telegramBotProfileResultSchema, {
      method: 'GET',
    });

    return {
      id: result.id,
      username: result.username,
      firstName: result.first_name,
    };
  }

  async sendMessage(input: SendTelegramMessageInput): Promise<TelegramSentMessage> {
    const body: Record<string, string> = {
      chat_id: input.chatId,
      text: input.text,
    };

    if (input.parseMode !== undefined) {
      body.parse_mode = input.parseMode;
    }

    const result = await this.#request('sendMessage', telegramMessageResultSchema, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });

    return {
      messageId: result.message_id,
      chatId: result.chat.id,
    };
  }

  async sendPhoto(input: SendTelegramPhotoInput): Promise<TelegramSentMessage> {
    const formData = new FormData();
    formData.append('chat_id', input.chatId);
    formData.append(
      'photo',
      new Blob([input.photo.bytes], { type: input.photo.contentType }),
      input.photo.filename,
    );

    if (input.caption !== undefined) {
      formData.append('caption', input.caption);
    }

    if (input.parseMode !== undefined) {
      formData.append('parse_mode', input.parseMode);
    }

    const result = await this.#request('sendPhoto', telegramMessageResultSchema, {
      method: 'POST',
      body: formData,
    });

    return {
      messageId: result.message_id,
      chatId: result.chat.id,
    };
  }

  async #request<T extends z.ZodType>(
    method: string,
    resultSchema: T,
    init: RequestInit,
  ): Promise<z.infer<T>> {
    // Telegram Bot API embeds the token in the URL, so never include the URL in error messages.
    const url = `${TELEGRAM_API_BASE}/bot${this.#botToken}/${method}`;

    let response: Response;
    try {
      response = await this.#fetchImpl(url, {
        ...init,
        signal: AbortSignal.timeout(this.#timeoutMs),
      });
    } catch (error) {
      const detail =
        error instanceof Error ? redactToken(error.message, this.#botToken) : 'unknown';
      throw new ApiError({
        provider: 'telegram',
        message: `Telegram ${method} request failed: ${detail}`,
        cause: error,
      });
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch (error) {
      throw new ApiError({
        provider: 'telegram',
        message: `Telegram ${method} returned non-JSON response (HTTP ${response.status})`,
        status: response.status,
        cause: error,
      });
    }

    const errorEnvelope = telegramErrorSchema.safeParse(payload);
    if (errorEnvelope.success) {
      const { error_code, description, parameters } = errorEnvelope.data;
      const safeDescription = redactToken(description ?? 'Telegram API error', this.#botToken);
      const apiErrorOptions = {
        provider: 'telegram' as const,
        message: `Telegram ${method} failed: ${safeDescription}`,
        status: error_code ?? response.status,
        ...(parameters?.retry_after !== undefined
          ? { retryAfterSeconds: parameters.retry_after }
          : {}),
      };

      throw new ApiError(apiErrorOptions);
    }

    if (!response.ok) {
      throw new ApiError({
        provider: 'telegram',
        message: `Telegram ${method} failed with HTTP ${response.status}`,
        status: response.status,
      });
    }

    const okEnvelope = telegramOkEnvelopeSchema.safeParse(payload);
    if (!okEnvelope.success) {
      throw new ApiError({
        provider: 'telegram',
        message: `Telegram ${method} returned an unexpected response payload`,
        status: response.status,
      });
    }

    const parsedResult = resultSchema.safeParse(okEnvelope.data.result);
    if (!parsedResult.success) {
      throw new ApiError({
        provider: 'telegram',
        message: `Telegram ${method} returned an unexpected result payload`,
        status: response.status,
      });
    }

    return parsedResult.data;
  }
}
