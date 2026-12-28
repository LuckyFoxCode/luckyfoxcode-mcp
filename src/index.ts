import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { DiscordClient } from './clients/discord.js';
import { TelegramClient } from './clients/telegram.js';
import { loadConfig } from './config/env.js';
import { PublishingService } from './services/publishing.js';

const CHANNEL_TYPE_LABELS: Readonly<Record<number, string>> = {
  0: 'text',
  2: 'voice',
  4: 'category',
  5: 'announcement',
  13: 'stage',
  15: 'forum',
  16: 'media',
};

function resolveDefaultEnvPath(): string {
  // Resolve relative to compiled dist/index.js so the server works from any workspace cwd.
  const currentDir = dirname(fileURLToPath(import.meta.url));
  return resolve(currentDir, '..', '.env');
}

function formatJsonResult(data: unknown) {
  return {
    content: [
      {
        type: 'text' as const,
        text: JSON.stringify(data, null, 2),
      },
    ],
  };
}

function formatErrorResult(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return {
    isError: true,
    content: [
      {
        type: 'text' as const,
        text: message,
      },
    ],
  };
}

function createServer(): McpServer {
  const config = loadConfig(resolveDefaultEnvPath());
  const telegram = new TelegramClient({ botToken: config.telegram.botToken });
  const discord = new DiscordClient({ botToken: config.discord.botToken });
  const publishing = new PublishingService({
    telegram,
    discord,
    telegramTargets: config.telegram.targets,
  });

  const server = new McpServer({
    name: 'luckyfoxcode-mcp',
    version: '0.1.0',
  });

  server.registerTool(
    'send_telegram',
    {
      title: 'Send Telegram Post',
      description:
        'Publish a text message or local image with optional caption to a configured Telegram channel alias. Show a draft and get user confirmation before publishing to public channels.',
      inputSchema: {
        target: z.enum(['luckyfoxcode', 'notes']).describe('Configured Telegram channel alias'),
        text: z
          .string()
          .describe(
            'Post text (max 4096 chars) or photo caption (max 1024 chars when imagePath is set)',
          ),
        imagePath: z
          .string()
          .optional()
          .describe('Optional local path to a PNG/JPG/WEBP/GIF image'),
        parseMode: z
          .enum(['HTML', 'MarkdownV2'])
          .optional()
          .describe('Optional Telegram formatting mode'),
      },
    },
    async (args) => {
      try {
        const result = await publishing.publishTelegram({
          target: args.target,
          text: args.text,
          ...(args.imagePath !== undefined ? { imagePath: args.imagePath } : {}),
          ...(args.parseMode !== undefined ? { parseMode: args.parseMode } : {}),
        });
        return formatJsonResult({ status: 'sent', target: args.target, ...result });
      } catch (error) {
        return formatErrorResult(error);
      }
    },
  );

  server.registerTool(
    'send_discord',
    {
      title: 'Send Discord Message or Forum Post',
      description:
        'Send a message (text, embed, and/or local image) to a Discord channel, or create a forum post thread when title is provided. Show a draft and get user confirmation before posting publicly.',
      inputSchema: {
        channelId: z.string().regex(/^\d{17,20}$/, 'Expected a Discord channel snowflake ID'),
        text: z.string().optional().describe('Optional message text (max 2000 chars)'),
        title: z
          .string()
          .optional()
          .describe('If provided, creates a new forum post thread with this title (max 100 chars)'),
        tagIds: z
          .array(z.string())
          .optional()
          .describe('Optional Discord forum tag IDs (used with title)'),
        imagePath: z
          .string()
          .optional()
          .describe('Optional local path to a PNG/JPG/WEBP/GIF image'),
        embed: z
          .object({
            title: z.string().optional(),
            description: z.string().optional(),
            color: z.number().int().min(0).max(0xffffff).optional(),
            url: z.string().url().optional(),
          })
          .optional()
          .describe('Optional Discord embed card'),
      },
    },
    async (args) => {
      try {
        const result = await publishing.publishDiscord({
          channelId: args.channelId,
          ...(args.text !== undefined ? { text: args.text } : {}),
          ...(args.title !== undefined ? { title: args.title } : {}),
          ...(args.tagIds !== undefined ? { tagIds: args.tagIds } : {}),
          ...(args.imagePath !== undefined ? { imagePath: args.imagePath } : {}),
          ...(args.embed !== undefined ? { embed: args.embed } : {}),
        });
        return formatJsonResult({
          status: 'sent',
          mode: args.title !== undefined ? 'forum_post' : 'message',
          ...result,
        });
      } catch (error) {
        return formatErrorResult(error);
      }
    },
  );

  server.registerTool(
    'inspect_discord',
    {
      title: 'Inspect Discord Server',
      description:
        'Read-only inspection of the configured Discord server: lists guild metadata and channels (with types, topics, and forum tags), or reads recent messages from a specific channelId.',
      inputSchema: {
        channelId: z
          .string()
          .regex(/^\d{17,20}$/, 'Expected a Discord channel snowflake ID')
          .optional()
          .describe('Optional channel ID to read recent messages from'),
        limit: z
          .number()
          .int()
          .min(1)
          .max(100)
          .optional()
          .describe('Number of messages to fetch when channelId is provided (default 20)'),
      },
    },
    async (args) => {
      try {
        if (args.channelId !== undefined) {
          const messages = await discord.listMessages(args.channelId, args.limit ?? 20);
          return formatJsonResult({ channelId: args.channelId, count: messages.length, messages });
        }

        const [guild, channels] = await Promise.all([
          discord.getGuild(config.discord.guildId),
          discord.listChannels(config.discord.guildId),
        ]);

        const formattedChannels = channels.map((channel) => ({
          id: channel.id,
          name: channel.name,
          type: CHANNEL_TYPE_LABELS[channel.type] ?? `type:${channel.type}`,
          parentId: channel.parentId,
          position: channel.position,
          topic: channel.topic,
          availableTags: channel.availableTags,
        }));

        return formatJsonResult({ guild, channels: formattedChannels });
      } catch (error) {
        return formatErrorResult(error);
      }
    },
  );

  return server;
}

async function main(): Promise<void> {
  const server = createServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('luckyfoxcode-mcp server running on stdio');
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
