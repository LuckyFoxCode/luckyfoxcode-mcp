import type {
  CreateDiscordForumPostInput,
  DiscordEmbed,
  DiscordSentMessage,
  SendDiscordMessageInput,
} from '../clients/discord.js';
import type { ImageAttachment } from '../clients/errors.js';
import type {
  SendTelegramMessageInput,
  SendTelegramPhotoInput,
  TelegramParseMode,
  TelegramSentMessage,
} from '../clients/telegram.js';
import type { AppConfig, TelegramTarget } from '../config/env.js';
import {
  DISCORD_MAX_ATTACHMENT_BYTES,
  loadImageAttachment,
  TELEGRAM_MAX_PHOTO_BYTES,
  ValidationError,
} from './media.js';

export const TELEGRAM_MAX_TEXT_LENGTH = 4096;
export const TELEGRAM_MAX_CAPTION_LENGTH = 1024;
export const DISCORD_MAX_TEXT_LENGTH = 2000;
export const DISCORD_MAX_FORUM_TITLE_LENGTH = 100;

export interface TelegramSender {
  sendMessage(input: SendTelegramMessageInput): Promise<TelegramSentMessage>;
  sendPhoto(input: SendTelegramPhotoInput): Promise<TelegramSentMessage>;
}

export interface DiscordSender {
  sendMessage(input: SendDiscordMessageInput): Promise<DiscordSentMessage>;
  createForumPost(input: CreateDiscordForumPostInput): Promise<DiscordSentMessage>;
}

export type ImageLoader = (imagePath: string, maxBytes: number) => Promise<ImageAttachment>;

export interface PublishTelegramRequest {
  readonly target: TelegramTarget;
  readonly text: string;
  readonly imagePath?: string;
  readonly parseMode?: TelegramParseMode;
}

export interface PublishDiscordRequest {
  readonly channelId: string;
  readonly text?: string;
  readonly title?: string;
  readonly tagIds?: readonly string[];
  readonly embed?: DiscordEmbed;
  readonly imagePath?: string;
}

export interface PublishingServiceOptions {
  readonly telegram: TelegramSender;
  readonly discord: DiscordSender;
  readonly telegramTargets: AppConfig['telegram']['targets'];
  readonly imageLoader?: ImageLoader;
}

export class PublishingService {
  readonly #telegram: TelegramSender;
  readonly #discord: DiscordSender;
  readonly #telegramTargets: AppConfig['telegram']['targets'];
  readonly #imageLoader: ImageLoader;

  constructor(options: PublishingServiceOptions) {
    this.#telegram = options.telegram;
    this.#discord = options.discord;
    this.#telegramTargets = options.telegramTargets;
    this.#imageLoader = options.imageLoader ?? loadImageAttachment;
  }

  async publishTelegram(request: PublishTelegramRequest): Promise<TelegramSentMessage> {
    const chatId = this.#resolveTelegramChatId(request.target);

    if (request.imagePath === undefined) {
      if (request.text.trim().length === 0) {
        throw new ValidationError('Telegram message text must not be empty');
      }
      if (request.text.length > TELEGRAM_MAX_TEXT_LENGTH) {
        throw new ValidationError(
          `Telegram message exceeds ${TELEGRAM_MAX_TEXT_LENGTH} characters (${request.text.length})`,
        );
      }

      return this.#telegram.sendMessage({
        chatId,
        text: request.text,
        ...(request.parseMode !== undefined ? { parseMode: request.parseMode } : {}),
      });
    }

    if (request.text.length > TELEGRAM_MAX_CAPTION_LENGTH) {
      throw new ValidationError(
        `Telegram photo caption exceeds ${TELEGRAM_MAX_CAPTION_LENGTH} characters (${request.text.length})`,
      );
    }

    const photo = await this.#imageLoader(request.imagePath, TELEGRAM_MAX_PHOTO_BYTES);
    const caption = request.text.trim().length > 0 ? request.text : undefined;

    return this.#telegram.sendPhoto({
      chatId,
      photo,
      ...(caption !== undefined ? { caption } : {}),
      ...(request.parseMode !== undefined ? { parseMode: request.parseMode } : {}),
    });
  }

  async publishDiscord(request: PublishDiscordRequest): Promise<DiscordSentMessage> {
    const hasText = request.text !== undefined && request.text.trim().length > 0;
    const hasEmbed = request.embed !== undefined;
    const hasImage = request.imagePath !== undefined;

    if (!hasText && !hasEmbed && !hasImage) {
      throw new ValidationError('Discord message requires text, embed, or imagePath');
    }

    if (request.text !== undefined && request.text.length > DISCORD_MAX_TEXT_LENGTH) {
      throw new ValidationError(
        `Discord message exceeds ${DISCORD_MAX_TEXT_LENGTH} characters (${request.text.length})`,
      );
    }

    const attachment =
      request.imagePath !== undefined
        ? await this.#imageLoader(request.imagePath, DISCORD_MAX_ATTACHMENT_BYTES)
        : undefined;

    const basePayload = {
      channelId: request.channelId,
      ...(hasText ? { content: request.text } : {}),
      ...(request.embed !== undefined ? { embed: request.embed } : {}),
      ...(attachment !== undefined ? { attachment } : {}),
    };

    if (request.title !== undefined) {
      const trimmedTitle = request.title.trim();
      if (trimmedTitle.length === 0) {
        throw new ValidationError('Discord forum post title must not be empty');
      }
      if (trimmedTitle.length > DISCORD_MAX_FORUM_TITLE_LENGTH) {
        throw new ValidationError(
          `Discord forum post title exceeds ${DISCORD_MAX_FORUM_TITLE_LENGTH} characters (${trimmedTitle.length})`,
        );
      }

      return this.#discord.createForumPost({
        ...basePayload,
        title: trimmedTitle,
        ...(request.tagIds !== undefined ? { appliedTagIds: request.tagIds } : {}),
      });
    }

    return this.#discord.sendMessage(basePayload);
  }

  #resolveTelegramChatId(target: TelegramTarget): string {
    const chatId = this.#telegramTargets[target];
    if (chatId === undefined) {
      throw new ValidationError(
        `Telegram target "${target}" is not configured. Set TELEGRAM_CHAT_ID_${target.toUpperCase()} in .env`,
      );
    }
    return chatId;
  }
}
