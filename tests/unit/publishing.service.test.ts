import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ImageAttachment } from '../../src/clients/errors.js';
import { loadImageAttachment, ValidationError } from '../../src/services/media.js';
import {
  DISCORD_MAX_FORUM_TITLE_LENGTH,
  DISCORD_MAX_TEXT_LENGTH,
  type DiscordSender,
  PublishingService,
  TELEGRAM_MAX_CAPTION_LENGTH,
  TELEGRAM_MAX_TEXT_LENGTH,
  type TelegramSender,
} from '../../src/services/publishing.js';

const sampleImage: ImageAttachment = {
  bytes: new Uint8Array([137, 80, 78, 71]),
  filename: 'shot.png',
  contentType: 'image/png',
};

function createMocks() {
  const telegram: TelegramSender = {
    sendMessage: vi.fn().mockResolvedValue({ messageId: 10, chatId: -100 }),
    sendPhoto: vi.fn().mockResolvedValue({ messageId: 11, chatId: -100 }),
  };
  const discord: DiscordSender = {
    sendMessage: vi.fn().mockResolvedValue({ id: '20', channelId: '200' }),
    createForumPost: vi.fn().mockResolvedValue({ id: '21', channelId: '200' }),
  };
  const imageLoader = vi.fn().mockResolvedValue(sampleImage);

  return { telegram, discord, imageLoader };
}

describe('loadImageAttachment', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir !== undefined) {
        rmSync(dir, { recursive: true, force: true });
      }
    }
  });

  function createTempDir(): string {
    const dir = mkdtempSync(join(tmpdir(), 'luckyfoxcode-media-'));
    tempDirs.push(dir);
    return dir;
  }

  it('reads a valid image file and detects its MIME type', async () => {
    const dir = createTempDir();
    const filePath = join(dir, 'overlay.PNG');
    writeFileSync(filePath, new Uint8Array([137, 80, 78, 71]));

    const attachment = await loadImageAttachment(filePath, 1024);

    expect(attachment.filename).toBe('overlay.PNG');
    expect(attachment.contentType).toBe('image/png');
    expect([...attachment.bytes]).toEqual([137, 80, 78, 71]);
  });

  it('rejects empty path, unsupported extensions, missing files, directories, and empty/large files', async () => {
    const dir = createTempDir();
    const txtFile = join(dir, 'notes.txt');
    const emptyPng = join(dir, 'empty.png');
    const largePng = join(dir, 'large.png');
    const subDir = join(dir, 'folder.png');

    writeFileSync(txtFile, 'hello');
    writeFileSync(emptyPng, new Uint8Array([]));
    writeFileSync(largePng, new Uint8Array([1, 2, 3, 4, 5]));
    mkdirSync(subDir);

    await expect(loadImageAttachment('   ', 1024)).rejects.toThrow(ValidationError);
    await expect(loadImageAttachment(txtFile, 1024)).rejects.toThrow(ValidationError);
    await expect(loadImageAttachment(join(dir, 'missing.png'), 1024)).rejects.toThrow(
      ValidationError,
    );
    await expect(loadImageAttachment(subDir, 1024)).rejects.toThrow(ValidationError);
    await expect(loadImageAttachment(emptyPng, 1024)).rejects.toThrow(ValidationError);
    await expect(loadImageAttachment(largePng, 4)).rejects.toThrow(ValidationError);
  });
});

describe('PublishingService', () => {
  it('publishes text messages to configured Telegram target', async () => {
    const { telegram, discord, imageLoader } = createMocks();
    const service = new PublishingService({
      telegram,
      discord,
      telegramTargets: { luckyfoxcode: '@testchannel' },
      imageLoader,
    });

    const result = await service.publishTelegram({
      target: 'luckyfoxcode',
      text: 'New release',
      parseMode: 'HTML',
    });

    expect(result).toEqual({ messageId: 10, chatId: -100 });
    expect(telegram.sendMessage).toHaveBeenCalledWith({
      chatId: '@testchannel',
      text: 'New release',
      parseMode: 'HTML',
    });
  });

  it('publishes photos with optional captions to Telegram', async () => {
    const { telegram, discord, imageLoader } = createMocks();
    const service = new PublishingService({
      telegram,
      discord,
      telegramTargets: { luckyfoxcode: '@testchannel' },
      imageLoader,
    });

    await service.publishTelegram({
      target: 'luckyfoxcode',
      text: '   ',
      imagePath: 'shot.png',
    });

    expect(telegram.sendPhoto).toHaveBeenCalledWith({
      chatId: '@testchannel',
      photo: sampleImage,
    });
  });

  it('rejects missing Telegram targets, empty text, and oversized text/caption', async () => {
    const { telegram, discord, imageLoader } = createMocks();
    const service = new PublishingService({
      telegram,
      discord,
      telegramTargets: { luckyfoxcode: '@testchannel' },
      imageLoader,
    });

    await expect(service.publishTelegram({ target: 'notes', text: 'Draft' })).rejects.toThrow(
      ValidationError,
    );
    await expect(service.publishTelegram({ target: 'luckyfoxcode', text: '   ' })).rejects.toThrow(
      ValidationError,
    );
    await expect(
      service.publishTelegram({
        target: 'luckyfoxcode',
        text: 'a'.repeat(TELEGRAM_MAX_TEXT_LENGTH + 1),
      }),
    ).rejects.toThrow(ValidationError);
    await expect(
      service.publishTelegram({
        target: 'luckyfoxcode',
        text: 'a'.repeat(TELEGRAM_MAX_CAPTION_LENGTH + 1),
        imagePath: 'shot.png',
      }),
    ).rejects.toThrow(ValidationError);
  });

  it('publishes Discord standard messages and forum posts with attachments', async () => {
    const { telegram, discord, imageLoader } = createMocks();
    const service = new PublishingService({
      telegram,
      discord,
      telegramTargets: { luckyfoxcode: '@testchannel' },
      imageLoader,
    });

    await service.publishDiscord({
      channelId: '200',
      text: 'Hello Discord',
      embed: { title: 'Update' },
      imagePath: 'shot.png',
    });

    expect(discord.sendMessage).toHaveBeenCalledWith({
      channelId: '200',
      content: 'Hello Discord',
      embed: { title: 'Update' },
      attachment: sampleImage,
    });

    await service.publishDiscord({
      channelId: '200',
      title: '  FoxSphere HUD  ',
      text: 'Compact overlay',
      tagIds: ['tag-1'],
    });

    expect(discord.createForumPost).toHaveBeenCalledWith({
      channelId: '200',
      title: 'FoxSphere HUD',
      content: 'Compact overlay',
      appliedTagIds: ['tag-1'],
    });
  });

  it('rejects empty Discord payloads, oversized content, and invalid forum titles', async () => {
    const { telegram, discord, imageLoader } = createMocks();
    const service = new PublishingService({
      telegram,
      discord,
      telegramTargets: { luckyfoxcode: '@testchannel' },
      imageLoader,
    });

    await expect(service.publishDiscord({ channelId: '200' })).rejects.toThrow(ValidationError);
    await expect(
      service.publishDiscord({
        channelId: '200',
        text: 'a'.repeat(DISCORD_MAX_TEXT_LENGTH + 1),
      }),
    ).rejects.toThrow(ValidationError);
    await expect(
      service.publishDiscord({ channelId: '200', title: '   ', text: 'Body' }),
    ).rejects.toThrow(ValidationError);
    await expect(
      service.publishDiscord({
        channelId: '200',
        title: 'a'.repeat(DISCORD_MAX_FORUM_TITLE_LENGTH + 1),
        text: 'Body',
      }),
    ).rejects.toThrow(ValidationError);
  });
});
