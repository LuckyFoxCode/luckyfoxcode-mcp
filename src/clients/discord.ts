import { z } from 'zod';
import { ApiError, type ImageAttachment } from './errors.js';

const DISCORD_API_BASE = 'https://discord.com/api/v10';
const DEFAULT_TIMEOUT_MS = 15_000;
const USER_AGENT = 'DiscordBot (https://github.com/LuckyFoxCode/luckyfoxcode-mcp, 0.1.0)';

export interface DiscordClientOptions {
  readonly botToken: string;
  readonly fetchImpl?: typeof fetch;
  readonly timeoutMs?: number;
}

export interface DiscordEmbedField {
  readonly name: string;
  readonly value: string;
  readonly inline?: boolean;
}

export interface DiscordEmbed {
  readonly title?: string;
  readonly description?: string;
  readonly color?: number;
  readonly url?: string;
  readonly fields?: readonly DiscordEmbedField[];
  readonly footer?: { readonly text: string };
}

export interface DiscordGuild {
  readonly id: string;
  readonly name: string;
  readonly description: string | null;
}

export interface DiscordForumTag {
  readonly id: string;
  readonly name: string;
}

export interface DiscordChannel {
  readonly id: string;
  readonly name: string;
  readonly type: number;
  readonly parentId: string | null;
  readonly position: number;
  readonly topic: string | null;
  readonly availableTags: readonly DiscordForumTag[];
}

export interface DiscordMessageAttachment {
  readonly filename: string;
  readonly contentType: string | null;
  readonly size: number;
}

export interface DiscordMessage {
  readonly id: string;
  readonly content: string;
  readonly timestamp: string;
  readonly pinned: boolean;
  readonly authorUsername: string;
  readonly authorIsBot: boolean;
  readonly attachments: readonly DiscordMessageAttachment[];
  readonly embedTitles: readonly string[];
}

export interface SendDiscordMessageInput {
  readonly channelId: string;
  readonly content?: string;
  readonly embed?: DiscordEmbed;
  readonly attachment?: ImageAttachment;
}

export interface CreateDiscordForumPostInput {
  readonly channelId: string;
  readonly title: string;
  readonly content?: string;
  readonly appliedTagIds?: readonly string[];
  readonly embed?: DiscordEmbed;
  readonly attachment?: ImageAttachment;
}

export interface DiscordSentMessage {
  readonly id: string;
  readonly channelId: string;
}

const discordErrorSchema = z.object({
  message: z.string().optional(),
  code: z.number().optional(),
  retry_after: z.number().optional(),
});

const discordGuildSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable().optional(),
});

const discordForumTagSchema = z.object({
  id: z.string(),
  name: z.string(),
});

const discordChannelSchema = z.object({
  id: z.string(),
  name: z.string(),
  type: z.number(),
  parent_id: z.string().nullable().optional(),
  position: z.number().optional(),
  topic: z.string().nullable().optional(),
  available_tags: z.array(discordForumTagSchema).optional(),
});

const discordMessageSchema = z.object({
  id: z.string(),
  content: z.string(),
  timestamp: z.string(),
  pinned: z.boolean().optional(),
  author: z.object({
    username: z.string(),
    bot: z.boolean().optional(),
  }),
  attachments: z
    .array(
      z.object({
        filename: z.string(),
        content_type: z.string().nullable().optional(),
        size: z.number(),
      }),
    )
    .optional(),
  embeds: z
    .array(
      z.object({
        title: z.string().optional(),
      }),
    )
    .optional(),
});

const discordSentMessageSchema = z.object({
  id: z.string(),
  channel_id: z.string(),
});

function redactToken(text: string, token: string): string {
  return token.length > 0 ? text.replaceAll(token, '[REDACTED]') : text;
}

function buildMessageBody(
  payload: Record<string, unknown>,
  attachment?: ImageAttachment,
): { body: string | FormData; headers?: Record<string, string> } {
  if (attachment === undefined) {
    return {
      body: JSON.stringify(payload),
      headers: { 'content-type': 'application/json' },
    };
  }

  // Discord REST v10 requires multipart uploads to carry JSON metadata in payload_json.
  const formData = new FormData();
  formData.append('payload_json', JSON.stringify(payload));
  formData.append(
    'files[0]',
    new Blob([attachment.bytes], { type: attachment.contentType }),
    attachment.filename,
  );
  return { body: formData };
}

function buildMessageFields(content?: string, embed?: DiscordEmbed): Record<string, unknown> {
  const fields: Record<string, unknown> = {};
  if (content !== undefined) {
    fields.content = content;
  }
  if (embed !== undefined) {
    fields.embeds = [embed];
  }
  return fields;
}

export class DiscordClient {
  readonly #botToken: string;
  readonly #fetchImpl: typeof fetch;
  readonly #timeoutMs: number;

  constructor(options: DiscordClientOptions) {
    this.#botToken = options.botToken;
    this.#fetchImpl = options.fetchImpl ?? fetch;
    this.#timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  }

  async getGuild(guildId: string): Promise<DiscordGuild> {
    const data = await this.#request('GET', `/guilds/${guildId}`, discordGuildSchema);
    return {
      id: data.id,
      name: data.name,
      description: data.description ?? null,
    };
  }

  async listChannels(guildId: string): Promise<readonly DiscordChannel[]> {
    const data = await this.#request(
      'GET',
      `/guilds/${guildId}/channels`,
      z.array(discordChannelSchema),
    );

    return data.map((channel) => ({
      id: channel.id,
      name: channel.name,
      type: channel.type,
      parentId: channel.parent_id ?? null,
      position: channel.position ?? 0,
      topic: channel.topic ?? null,
      availableTags: channel.available_tags ?? [],
    }));
  }

  async listMessages(channelId: string, limit = 50): Promise<readonly DiscordMessage[]> {
    const clampedLimit = Math.min(100, Math.max(1, Math.trunc(limit)));
    const data = await this.#request(
      'GET',
      `/channels/${channelId}/messages?limit=${clampedLimit}`,
      z.array(discordMessageSchema),
    );

    return data.map((message) => ({
      id: message.id,
      content: message.content,
      timestamp: message.timestamp,
      pinned: message.pinned ?? false,
      authorUsername: message.author.username,
      authorIsBot: message.author.bot ?? false,
      attachments: (message.attachments ?? []).map((file) => ({
        filename: file.filename,
        contentType: file.content_type ?? null,
        size: file.size,
      })),
      embedTitles: (message.embeds ?? [])
        .map((embed) => embed.title)
        .filter((title): title is string => title !== undefined),
    }));
  }

  async sendMessage(input: SendDiscordMessageInput): Promise<DiscordSentMessage> {
    const payload = buildMessageFields(input.content, input.embed);
    const { body, headers } = buildMessageBody(payload, input.attachment);

    const data = await this.#request(
      'POST',
      `/channels/${input.channelId}/messages`,
      discordSentMessageSchema,
      body,
      headers,
    );

    return {
      id: data.id,
      channelId: data.channel_id,
    };
  }

  async createForumPost(input: CreateDiscordForumPostInput): Promise<DiscordSentMessage> {
    const payload: Record<string, unknown> = {
      name: input.title,
      message: buildMessageFields(input.content, input.embed),
    };

    if (input.appliedTagIds !== undefined && input.appliedTagIds.length > 0) {
      payload.applied_tags = [...input.appliedTagIds];
    }

    const { body, headers } = buildMessageBody(payload, input.attachment);
    const data = await this.#request(
      'POST',
      `/channels/${input.channelId}/threads`,
      discordSentMessageSchema,
      body,
      headers,
    );

    return {
      id: data.id,
      channelId: data.channel_id,
    };
  }

  async #request<T extends z.ZodType>(
    method: 'GET' | 'POST',
    path: string,
    schema: T,
    body?: string | FormData,
    extraHeaders?: Record<string, string>,
  ): Promise<z.infer<T>> {
    const url = `${DISCORD_API_BASE}${path}`;
    const headers: Record<string, string> = {
      authorization: `Bot ${this.#botToken}`,
      'user-agent': USER_AGENT,
      ...extraHeaders,
    };

    let response: Response;
    try {
      const init: RequestInit = {
        method,
        headers,
        signal: AbortSignal.timeout(this.#timeoutMs),
        ...(body !== undefined ? { body } : {}),
      };
      response = await this.#fetchImpl(url, init);
    } catch (error) {
      const detail =
        error instanceof Error ? redactToken(error.message, this.#botToken) : 'unknown';
      throw new ApiError({
        provider: 'discord',
        message: `Discord ${method} ${path} request failed: ${detail}`,
        cause: error,
      });
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch (error) {
      throw new ApiError({
        provider: 'discord',
        message: `Discord ${method} ${path} returned non-JSON response (HTTP ${response.status})`,
        status: response.status,
        cause: error,
      });
    }

    if (!response.ok) {
      const parsedError = discordErrorSchema.safeParse(payload);
      const rawMessage = parsedError.success
        ? (parsedError.data.message ?? `HTTP ${response.status}`)
        : `HTTP ${response.status}`;
      const safeMessage = redactToken(rawMessage, this.#botToken);
      const retryAfter = parsedError.success ? parsedError.data.retry_after : undefined;

      throw new ApiError({
        provider: 'discord',
        message: `Discord ${method} ${path} failed: ${safeMessage}`,
        status: response.status,
        ...(retryAfter !== undefined ? { retryAfterSeconds: retryAfter } : {}),
      });
    }

    const parsed = schema.safeParse(payload);
    if (!parsed.success) {
      throw new ApiError({
        provider: 'discord',
        message: `Discord ${method} ${path} returned an unexpected response payload`,
        status: response.status,
      });
    }

    return parsed.data;
  }
}
