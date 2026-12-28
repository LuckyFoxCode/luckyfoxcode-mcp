import { config as loadDotenv } from 'dotenv';
import { z } from 'zod';

const TELEGRAM_CHAT_ID_PATTERN = /^(-?\d+|@[A-Za-z0-9_]{5,})$/;
const DISCORD_SNOWFLAKE_PATTERN = /^\d{17,20}$/;

const optionalTelegramChatIdSchema = z.preprocess((value) => {
  if (typeof value !== 'string') {
    return value;
  }
  const trimmed = value.trim();
  return trimmed.length === 0 ? undefined : trimmed;
}, z
  .string()
  .regex(TELEGRAM_CHAT_ID_PATTERN, 'Expected a numeric chat ID or @channel_username')
  .optional());

const envSchema = z.object({
  TELEGRAM_BOT_TOKEN: z.string().trim().min(1, 'Required'),
  TELEGRAM_CHAT_ID_LUCKYFOXCODE: z
    .string()
    .trim()
    .regex(TELEGRAM_CHAT_ID_PATTERN, 'Expected a numeric chat ID or @channel_username'),
  TELEGRAM_CHAT_ID_NOTES: optionalTelegramChatIdSchema,
  DISCORD_BOT_TOKEN: z.string().trim().min(1, 'Required'),
  DISCORD_GUILD_ID: z
    .string()
    .trim()
    .regex(DISCORD_SNOWFLAKE_PATTERN, 'Expected a 17-20 digit Discord snowflake ID'),
});

export type TelegramTarget = 'luckyfoxcode' | 'notes';

export interface AppConfig {
  readonly telegram: {
    readonly botToken: string;
    readonly targets: {
      readonly luckyfoxcode: string;
      readonly notes?: string;
    };
  };
  readonly discord: {
    readonly botToken: string;
    readonly guildId: string;
  };
}

export class ConfigError extends Error {
  public readonly invalidKeys: readonly string[];

  constructor(invalidKeys: readonly string[], details: readonly string[]) {
    // Only field names and validation reasons are included; raw values are never exposed.
    super(`Invalid configuration (${details.join('; ')})`);
    this.name = 'ConfigError';
    this.invalidKeys = invalidKeys;
  }
}

export function parseConfig(env: NodeJS.ProcessEnv): AppConfig {
  const result = envSchema.safeParse(env);

  if (!result.success) {
    const invalidKeys = new Set<string>();
    const details: string[] = [];

    for (const issue of result.error.issues) {
      const key = String(issue.path[0] ?? 'env');
      invalidKeys.add(key);
      details.push(`${key}: ${issue.message}`);
    }

    throw new ConfigError([...invalidKeys], details);
  }

  const {
    TELEGRAM_BOT_TOKEN,
    TELEGRAM_CHAT_ID_LUCKYFOXCODE,
    TELEGRAM_CHAT_ID_NOTES,
    DISCORD_BOT_TOKEN,
    DISCORD_GUILD_ID,
  } = result.data;

  const targets: { luckyfoxcode: string; notes?: string } = {
    luckyfoxcode: TELEGRAM_CHAT_ID_LUCKYFOXCODE,
  };

  if (TELEGRAM_CHAT_ID_NOTES !== undefined) {
    targets.notes = TELEGRAM_CHAT_ID_NOTES;
  }

  return {
    telegram: {
      botToken: TELEGRAM_BOT_TOKEN,
      targets,
    },
    discord: {
      botToken: DISCORD_BOT_TOKEN,
      guildId: DISCORD_GUILD_ID,
    },
  };
}

export function loadConfig(envPath?: string): AppConfig {
  // Suppress dotenv stdout logging so MCP stdio JSON-RPC framing stays clean.
  loadDotenv({ path: envPath, quiet: true });
  return parseConfig(process.env);
}
