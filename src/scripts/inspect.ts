import { type DiscordChannel, DiscordClient } from '../clients/discord.js';
import { ApiError } from '../clients/errors.js';
import { TelegramClient } from '../clients/telegram.js';
import { loadConfig } from '../config/env.js';

const CHANNEL_TYPE_LABELS: Readonly<Record<number, string>> = {
  0: 'text',
  2: 'voice',
  4: 'category',
  5: 'announcement',
  13: 'stage',
  15: 'forum',
  16: 'media',
};

const MESSAGE_CHANNEL_TYPES = new Set([0, 5]);
const SAMPLE_MESSAGE_LIMIT = 10;

function formatChannelHeader(channel: DiscordChannel): string {
  const typeLabel = CHANNEL_TYPE_LABELS[channel.type] ?? `type:${channel.type}`;
  const topicSuffix = channel.topic ? ` — ${channel.topic}` : '';
  const tagsSuffix =
    channel.availableTags.length > 0
      ? ` [tags: ${channel.availableTags.map((tag) => tag.name).join(', ')}]`
      : '';

  return `#${channel.name} (${typeLabel}, id: ${channel.id})${tagsSuffix}${topicSuffix}`;
}

async function inspectDiscord(discord: DiscordClient, guildId: string): Promise<void> {
  const guild = await discord.getGuild(guildId);
  const channels = await discord.listChannels(guildId);

  console.log(`\n=== Discord Guild ===`);
  console.log(`Name: ${guild.name} (id: ${guild.id})`);
  if (guild.description) {
    console.log(`Description: ${guild.description}`);
  }
  console.log(`Total channels/categories: ${channels.length}`);

  const categories = channels
    .filter((channel) => channel.type === 4)
    .sort((a, b) => a.position - b.position);

  const nonCategories = channels.filter((channel) => channel.type !== 4);
  const uncategorized = nonCategories
    .filter((channel) => channel.parentId === null)
    .sort((a, b) => a.position - b.position);

  const printGroup = async (title: string, groupChannels: readonly DiscordChannel[]) => {
    console.log(`\n[${title}]`);
    if (groupChannels.length === 0) {
      console.log('  (empty)');
      return;
    }

    for (const channel of groupChannels) {
      console.log(`  - ${formatChannelHeader(channel)}`);

      if (!MESSAGE_CHANNEL_TYPES.has(channel.type)) {
        continue;
      }

      try {
        const messages = await discord.listMessages(channel.id, SAMPLE_MESSAGE_LIMIT);
        if (messages.length === 0) {
          console.log('      messages: 0');
          continue;
        }

        console.log(`      recent messages (up to ${SAMPLE_MESSAGE_LIMIT}): ${messages.length}`);
        for (const msg of [...messages].reverse()) {
          const tag = msg.authorIsBot ? 'BOT' : 'USER';
          const pin = msg.pinned ? ' [PIN]' : '';
          const preview = msg.content.replace(/\s+/g, ' ').trim().slice(0, 120);
          const extras: string[] = [];
          if (msg.attachments.length > 0) {
            extras.push(`files:${msg.attachments.length}`);
          }
          if (msg.embedTitles.length > 0) {
            extras.push(`embeds:${msg.embedTitles.join('/')}`);
          }
          const extraSuffix = extras.length > 0 ? ` (${extras.join(', ')})` : '';
          console.log(
            `        [${msg.timestamp.slice(0, 10)}] ${tag} ${msg.authorUsername}${pin}: ${preview || '(no text)'}${extraSuffix}`,
          );
        }
      } catch (error) {
        if (error instanceof ApiError) {
          console.log(`      messages: [skipped: HTTP ${error.status ?? 'err'} ${error.message}]`);
        } else {
          throw error;
        }
      }
    }
  };

  if (uncategorized.length > 0) {
    await printGroup('No Category', uncategorized);
  }

  for (const category of categories) {
    const children = nonCategories
      .filter((channel) => channel.parentId === category.id)
      .sort((a, b) => a.position - b.position);
    await printGroup(category.name, children);
  }
}

async function main(): Promise<void> {
  const config = loadConfig();

  const telegram = new TelegramClient({ botToken: config.telegram.botToken });
  const botProfile = await telegram.getMe();
  console.log('=== Telegram Bot ===');
  console.log(
    `Connected as: ${botProfile.firstName} (@${botProfile.username}, id: ${botProfile.id})`,
  );
  console.log(`Configured targets: ${Object.keys(config.telegram.targets).join(', ')}`);

  const discord = new DiscordClient({ botToken: config.discord.botToken });
  await inspectDiscord(discord, config.discord.guildId);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
