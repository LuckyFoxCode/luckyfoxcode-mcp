import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ConfigError, loadConfig, parseConfig } from '../../src/config/env.js';

const validEnv: NodeJS.ProcessEnv = {
  TELEGRAM_BOT_TOKEN: '123456:test-telegram-secret',
  TELEGRAM_CHAT_ID_LUCKYFOXCODE: '@LuckyFoxCode',
  DISCORD_BOT_TOKEN: 'test-discord-secret',
  DISCORD_GUILD_ID: '123456789012345678',
};

describe('parseConfig', () => {
  it('parses a valid minimal environment without optional notes channel', () => {
    const config = parseConfig(validEnv);

    expect(config).toEqual({
      telegram: {
        botToken: '123456:test-telegram-secret',
        targets: {
          luckyfoxcode: '@LuckyFoxCode',
        },
      },
      discord: {
        botToken: 'test-discord-secret',
        guildId: '123456789012345678',
      },
    });
  });

  it('treats empty or whitespace-only TELEGRAM_CHAT_ID_NOTES as omitted', () => {
    const emptyConfig = parseConfig({ ...validEnv, TELEGRAM_CHAT_ID_NOTES: '' });
    const whitespaceConfig = parseConfig({ ...validEnv, TELEGRAM_CHAT_ID_NOTES: '   ' });

    expect('notes' in emptyConfig.telegram.targets).toBe(false);
    expect('notes' in whitespaceConfig.telegram.targets).toBe(false);
  });

  it('parses optional numeric TELEGRAM_CHAT_ID_NOTES and trims surrounding whitespace', () => {
    const config = parseConfig({
      TELEGRAM_BOT_TOKEN: '  123456:test-telegram-secret  ',
      TELEGRAM_CHAT_ID_LUCKYFOXCODE: '  @LuckyFoxCode  ',
      TELEGRAM_CHAT_ID_NOTES: '  -1001234567890  ',
      DISCORD_BOT_TOKEN: '  test-discord-secret  ',
      DISCORD_GUILD_ID: '  123456789012345678  ',
    });

    expect(config.telegram.botToken).toBe('123456:test-telegram-secret');
    expect(config.telegram.targets).toEqual({
      luckyfoxcode: '@LuckyFoxCode',
      notes: '-1001234567890',
    });
    expect(config.discord.botToken).toBe('test-discord-secret');
    expect(config.discord.guildId).toBe('123456789012345678');
  });

  it('throws ConfigError listing missing keys without leaking secret values', () => {
    const secretToken = 'SUPER_SECRET_SHOULD_NOT_APPEAR';

    try {
      parseConfig({
        TELEGRAM_BOT_TOKEN: secretToken,
        DISCORD_GUILD_ID: '123456789012345678',
      });
      expect.fail('Expected parseConfig to throw ConfigError');
    } catch (error) {
      expect(error).toBeInstanceOf(ConfigError);
      const configError = error as ConfigError;
      expect(configError.invalidKeys).toEqual([
        'TELEGRAM_CHAT_ID_LUCKYFOXCODE',
        'DISCORD_BOT_TOKEN',
      ]);
      expect(configError.message).not.toContain(secretToken);
    }
  });

  it('rejects malformed Telegram channel usernames missing @ prefix', () => {
    expect(() =>
      parseConfig({
        ...validEnv,
        TELEGRAM_CHAT_ID_LUCKYFOXCODE: 'LuckyFoxCode',
      }),
    ).toThrow(ConfigError);
  });

  it('rejects malformed optional TELEGRAM_CHAT_ID_NOTES without leaking value', () => {
    const badValue = 'not-a-valid-chat-id';

    try {
      parseConfig({
        ...validEnv,
        TELEGRAM_CHAT_ID_NOTES: badValue,
      });
      expect.fail('Expected parseConfig to throw ConfigError');
    } catch (error) {
      expect(error).toBeInstanceOf(ConfigError);
      const configError = error as ConfigError;
      expect(configError.invalidKeys).toEqual(['TELEGRAM_CHAT_ID_NOTES']);
      expect(configError.message).not.toContain(badValue);
    }
  });

  it('rejects non-snowflake Discord guild IDs', () => {
    expect(() =>
      parseConfig({
        ...validEnv,
        DISCORD_GUILD_ID: 'abc123',
      }),
    ).toThrow(ConfigError);
  });
});

describe('loadConfig', () => {
  const originalEnv = { ...process.env };
  const tempDirs: string[] = [];

  afterEach(() => {
    for (const key of Object.keys(process.env)) {
      if (!(key in originalEnv)) {
        delete process.env[key];
      }
    }
    Object.assign(process.env, originalEnv);

    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir !== undefined) {
        rmSync(dir, { recursive: true, force: true });
      }
    }
  });

  it('loads and validates variables from a specified .env file', () => {
    delete process.env.TELEGRAM_BOT_TOKEN;
    delete process.env.TELEGRAM_CHAT_ID_LUCKYFOXCODE;
    delete process.env.TELEGRAM_CHAT_ID_NOTES;
    delete process.env.DISCORD_BOT_TOKEN;
    delete process.env.DISCORD_GUILD_ID;

    const dir = mkdtempSync(join(tmpdir(), 'luckyfoxcode-mcp-'));
    tempDirs.push(dir);
    const envFile = join(dir, '.env');

    writeFileSync(
      envFile,
      [
        'TELEGRAM_BOT_TOKEN=123456:file-token',
        'TELEGRAM_CHAT_ID_LUCKYFOXCODE=@LuckyFoxCode',
        'TELEGRAM_CHAT_ID_NOTES=',
        'DISCORD_BOT_TOKEN=file-discord-token',
        'DISCORD_GUILD_ID=123456789012345678',
      ].join('\n'),
      'utf8',
    );

    const config = loadConfig(envFile);

    expect(config.telegram.botToken).toBe('123456:file-token');
    expect(config.telegram.targets).toEqual({ luckyfoxcode: '@LuckyFoxCode' });
    expect(config.discord.guildId).toBe('123456789012345678');
  });
});
