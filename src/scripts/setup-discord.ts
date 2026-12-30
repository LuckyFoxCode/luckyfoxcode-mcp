import {
  type DiscordChannel,
  DiscordClient,
  type DiscordEmbed,
  type DiscordForumTagInput,
  type DiscordPermissionOverwrite,
} from '../clients/discord.js';
import { loadConfig } from '../config/env.js';

const PERM_ADD_REACTIONS = 1n << 6n;
const PERM_VIEW_CHANNEL = 1n << 10n;
const PERM_SEND_MESSAGES = 1n << 11n;
const PERM_READ_MESSAGE_HISTORY = 1n << 16n;
const PERM_CREATE_PUBLIC_THREADS = 1n << 35n;
const PERM_SEND_MESSAGES_IN_THREADS = 1n << 38n;

const GUILD_DESCRIPTION =
  '🍀 LuckyCode — код, стримы, pet-проекты (FoxSphere, Soundcheck), идеи и ламповое общение. UA / RU / EN.';

const IDS = {
  infoCategory: '1073229511614812230',
  loungeCategory: '1180934209540460585',
  voiceCategory: '1073229511614812231',
  rulesChannel: '1073582242447769600',
  announcementsChannel: '1186245524576292935',
  welcomeChannel: '1180942167678656573',
  chatChannel: '1180934636134744237',
  screenshotsChannel: '1436427494076059678',
  talkVoice: '1182827116224585858',
  codingVoice: '1182844167697748019',
  deleteBotsChannel: '1182809334997057646',
  oldRulesTextMessage: '1182842453208866897',
} as const;

const CATEGORIES = {
  info: '🍀 INFO',
  projects: '🛠️ PROJECTS',
  lounge: '☕ LOUNGE',
  voice: '🔊 VOICE',
} as const;

const RULES_EMBED_TITLE = '🍀 Добро пожаловать в LuckyCode!';

const DEVLOG_TAGS: readonly DiscordForumTagInput[] = [
  { name: 'FoxSphere', emojiName: '🍀' },
  { name: 'Soundcheck', emojiName: '🎧' },
  { name: 'Tools', emojiName: '🛠️' },
  { name: 'WIP', emojiName: '🚧' },
  { name: 'Release', emojiName: '🚀' },
];

const IDEAS_TAGS: readonly DiscordForumTagInput[] = [
  { name: 'FoxSphere', emojiName: '🍀' },
  { name: 'Soundcheck', emojiName: '🎧' },
  { name: 'Stream', emojiName: '📺' },
  { name: 'Tools', emojiName: '🛠️' },
  { name: 'Bug', emojiName: '🐛' },
];

function readOnlyOverwrites(everyoneRoleId: string): readonly DiscordPermissionOverwrite[] {
  const allow = PERM_VIEW_CHANNEL | PERM_READ_MESSAGE_HISTORY | PERM_ADD_REACTIONS;
  const deny = PERM_SEND_MESSAGES | PERM_CREATE_PUBLIC_THREADS | PERM_SEND_MESSAGES_IN_THREADS;
  return [{ id: everyoneRoleId, type: 0, allow: allow.toString(), deny: deny.toString() }];
}

function curatedForumOverwrites(everyoneRoleId: string): readonly DiscordPermissionOverwrite[] {
  const allow =
    PERM_VIEW_CHANNEL |
    PERM_READ_MESSAGE_HISTORY |
    PERM_ADD_REACTIONS |
    PERM_SEND_MESSAGES_IN_THREADS;
  const deny = PERM_SEND_MESSAGES;
  return [{ id: everyoneRoleId, type: 0, allow: allow.toString(), deny: deny.toString() }];
}

function buildRulesEmbed(): DiscordEmbed {
  return {
    title: RULES_EMBED_TITLE,
    color: 0x2ecc71,
    description: [
      'Уютное пространство вокруг кода, стримов и pet-проектов. Делаем инструменты в открытую, делимся прогрессом и общаемся без пафоса.',
      '',
      '**📌 Правила**',
      '• Уважайте друг друга — без оскорблений, токсичности и срачей.',
      '• Без политики и спама / навязчивой саморекламы.',
      '• Языки общения: **UA / RU / EN** — пиши на том, на котором удобно.',
      '',
      '**🧭 Навигация**',
      `• <#${IDS.announcementsChannel}> — анонсы стримов и важные новости.`,
      '• <#1587448568346705990> — заметки о прогрессе и скриншоты по проектам (**FoxSphere**, **Soundcheck**, **Tools**).',
      '• <#1587448569156206675> — идеи для фич, виджетов и стримов *(1 пост = одна идея)*.',
      `• <#${IDS.chatChannel}> — общий чат обо всём.`,
      `• <#${IDS.screenshotsChannel}> — игровые скриншоты, сетапы и быстрые находки.`,
      '• `Talk` / `Coding...` — голосовые комнаты.',
      '',
      '**🔗 Ссылки**',
      '• Twitch: [twitch.tv/luckyfoxcode](https://www.twitch.tv/luckyfoxcode)',
      '• Telegram: [t.me/TheCodingFox](https://t.me/TheCodingFox)',
      '• GitHub: [github.com/LuckyFoxCode](https://github.com/LuckyFoxCode)',
      '',
      `*По вопросам — пингуй в <#${IDS.chatChannel}>.*`,
    ].join('\n'),
  };
}

function formatChannelChange(existing: DiscordChannel | undefined, targetName: string): string {
  if (!existing) return `MISSING (${targetName})`;
  return existing.name === targetName
    ? `keep "${targetName}"`
    : `"${existing.name}" -> "${targetName}"`;
}

async function main(): Promise<void> {
  const apply = process.argv.includes('--apply');
  const modeLabel = apply ? 'APPLY (LIVE MUTATIONS)' : 'DRY-RUN (read-only preview)';

  const config = loadConfig();
  const guildId = config.discord.guildId;
  const discord = new DiscordClient({ botToken: config.discord.botToken });

  console.log(`\n=== LuckyCode Discord Setup [${modeLabel}] ===`);

  const guild = await discord.getGuild(guildId);
  const channels = await discord.listChannels(guildId);
  const byId = new Map(channels.map((ch) => [ch.id, ch]));

  const findCategoryByName = (name: string) =>
    channels.find((ch) => ch.type === 4 && ch.name === name);
  const findForumByName = (name: string, parentId: string | undefined) =>
    channels.find((ch) => ch.type === 15 && ch.name === name && ch.parentId === parentId);

  const infoCat = byId.get(IDS.infoCategory);
  const loungeCat = byId.get(IDS.loungeCategory);
  const voiceCat = byId.get(IDS.voiceCategory);
  let projectsCat = findCategoryByName(CATEGORIES.projects);
  const botsChannel = byId.get(IDS.deleteBotsChannel);

  const rulesMessages = await discord.listMessages(IDS.rulesChannel, 20);
  const hasOldRulesText = rulesMessages.some((m) => m.id === IDS.oldRulesTextMessage);
  const hasNewRulesCard = rulesMessages.some((m) => m.embedTitles.includes(RULES_EMBED_TITLE));

  console.log('\nPlanned actions:');
  console.log(`- Guild description: "${guild.description ?? '(empty)'}" -> "${GUILD_DESCRIPTION}"`);
  console.log(`- Category: ${formatChannelChange(infoCat, CATEGORIES.info)} (pos 0)`);
  console.log(
    `- Category: ${projectsCat ? `keep "${CATEGORIES.projects}" (${projectsCat.id})` : `CREATE "${CATEGORIES.projects}"`} (pos 1)`,
  );
  console.log(`- Category: ${formatChannelChange(loungeCat, CATEGORIES.lounge)} (pos 2)`);
  console.log(`- Category: ${formatChannelChange(voiceCat, CATEGORIES.voice)} (pos 3)`);

  console.log(`- Channel: ${formatChannelChange(byId.get(IDS.rulesChannel), 'rules')} [read-only]`);
  console.log(
    `- Channel: ${formatChannelChange(byId.get(IDS.announcementsChannel), 'announcements')} [read-only]`,
  );
  console.log(
    `- Channel: ${formatChannelChange(byId.get(IDS.welcomeChannel), 'welcome')} [read-only]`,
  );

  const existingDevlog = findForumByName('devlog', projectsCat?.id);
  const existingIdeas = findForumByName('ideas', projectsCat?.id);
  console.log(
    `- Forum: ${existingDevlog ? `keep "devlog" (${existingDevlog.id})` : 'CREATE "devlog" [tags: FoxSphere, Soundcheck, Tools, WIP, Release] [curated]'}`,
  );
  console.log(
    `- Forum: ${existingIdeas ? `keep "ideas" (${existingIdeas.id})` : 'CREATE "ideas" [tags: FoxSphere, Soundcheck, Stream, Tools, Bug]'}`,
  );

  console.log(`- Channel: ${formatChannelChange(byId.get(IDS.chatChannel), 'chat')}`);
  console.log(`- Channel: ${formatChannelChange(byId.get(IDS.screenshotsChannel), 'screenshots')}`);
  console.log(`- Voice: ${formatChannelChange(byId.get(IDS.talkVoice), 'Talk')}`);
  console.log(`- Voice: ${formatChannelChange(byId.get(IDS.codingVoice), 'Coding...')}`);
  console.log(
    `- Delete: ${botsChannel ? `DELETE "${botsChannel.name}" (${botsChannel.id})` : 'already removed'}`,
  );
  console.log(
    `- #rules old text (${IDS.oldRulesTextMessage}): ${hasOldRulesText ? 'DELETE (keep image.gif)' : 'already removed'}`,
  );
  console.log(
    `- #rules card embed: ${hasNewRulesCard ? 'already posted' : 'POST + PIN (without links block)'}`,
  );
  console.log('- server-hub (type:20): UNTOUCHED');

  if (!apply) {
    console.log('\nDry-run complete. Re-run with --apply to execute these changes.');
    return;
  }

  console.log('\nApplying changes...');

  if (guild.description !== GUILD_DESCRIPTION) {
    await discord.updateGuild({ guildId, description: GUILD_DESCRIPTION });
    console.log('✓ Updated guild description');
  }

  if (infoCat) {
    await discord.updateChannel({
      channelId: infoCat.id,
      name: CATEGORIES.info,
      position: 0,
    });
    console.log(`✓ Category -> ${CATEGORIES.info}`);
  }

  if (!projectsCat) {
    projectsCat = await discord.createChannel({
      guildId,
      name: CATEGORIES.projects,
      type: 4,
      position: 1,
    });
    console.log(`✓ Created category ${CATEGORIES.projects} (${projectsCat.id})`);
  }

  if (loungeCat) {
    await discord.updateChannel({
      channelId: loungeCat.id,
      name: CATEGORIES.lounge,
      position: 2,
    });
    console.log(`✓ Category -> ${CATEGORIES.lounge}`);
  }

  if (voiceCat) {
    await discord.updateChannel({
      channelId: voiceCat.id,
      name: CATEGORIES.voice,
      position: 3,
    });
    console.log(`✓ Category -> ${CATEGORIES.voice}`);
  }

  const readOnly = readOnlyOverwrites(guildId);
  await discord.updateChannel({
    channelId: IDS.rulesChannel,
    name: 'rules',
    parentId: IDS.infoCategory,
    position: 0,
    topic: 'Правила, навигация по серверу и важные ссылки LuckyCode.',
    permissionOverwrites: readOnly,
  });
  console.log('✓ Updated #rules');

  await discord.updateChannel({
    channelId: IDS.announcementsChannel,
    name: 'announcements',
    parentId: IDS.infoCategory,
    position: 1,
    topic: 'Анонсы стримов (автоматически от JuniperBot) и важные новости.',
    permissionOverwrites: readOnly,
  });
  console.log('✓ Updated #announcements');

  await discord.updateChannel({
    channelId: IDS.welcomeChannel,
    name: 'welcome',
    parentId: IDS.infoCategory,
    position: 2,
    topic: 'Приветствия новых участников. Добро пожаловать!',
    permissionOverwrites: readOnly,
  });
  console.log('✓ Updated #welcome');

  let devlogChannel = existingDevlog;
  if (!devlogChannel) {
    devlogChannel = await discord.createChannel({
      guildId,
      name: 'devlog',
      type: 15,
      parentId: projectsCat.id,
      position: 0,
      topic: 'Прогресс по проектам: обновления, WIP-скриншоты и короткие заметки.',
      defaultForumLayout: 2,
      defaultSortOrder: 0,
      availableTags: DEVLOG_TAGS,
      permissionOverwrites: curatedForumOverwrites(guildId),
    });
    console.log(`✓ Created forum #devlog (${devlogChannel.id})`);
  }

  let ideasChannel = existingIdeas;
  if (!ideasChannel) {
    ideasChannel = await discord.createChannel({
      guildId,
      name: 'ideas',
      type: 15,
      parentId: projectsCat.id,
      position: 1,
      topic: 'Идеи фич, виджетов, улучшений для проектов и стримов. Один пост = одна идея.',
      defaultForumLayout: 1,
      defaultSortOrder: 0,
      availableTags: IDEAS_TAGS,
    });
    console.log(`✓ Created forum #ideas (${ideasChannel.id})`);
  }

  await discord.updateChannel({
    channelId: IDS.chatChannel,
    name: 'chat',
    parentId: IDS.loungeCategory,
    position: 0,
    topic: 'Общий чат обо всём: код, стримы, игры, жизнь. UA / RU / EN.',
  });
  console.log('✓ Updated #chat');

  await discord.updateChannel({
    channelId: IDS.screenshotsChannel,
    name: 'screenshots',
    parentId: IDS.loungeCategory,
    position: 1,
    topic: 'Скриншоты из игр (PoE и др.), рабочие столы, находки и быстрые дропы.',
  });
  console.log('✓ Updated #screenshots');

  await discord.updateChannel({
    channelId: IDS.talkVoice,
    name: 'Talk',
    parentId: IDS.voiceCategory,
    position: 0,
  });
  console.log('✓ Updated voice Talk');

  await discord.updateChannel({
    channelId: IDS.codingVoice,
    name: 'Coding...',
    parentId: IDS.voiceCategory,
    position: 1,
  });
  console.log('✓ Updated voice Coding...');

  if (botsChannel) {
    await discord.deleteChannel(botsChannel.id);
    console.log(`✓ Deleted ${botsChannel.name}`);
  }

  if (hasOldRulesText) {
    await discord.deleteMessage(IDS.rulesChannel, IDS.oldRulesTextMessage);
    console.log('✓ Deleted old #rules text message (kept image.gif)');
  }

  if (!hasNewRulesCard) {
    const sent = await discord.sendMessage({
      channelId: IDS.rulesChannel,
      embed: buildRulesEmbed(),
    });
    await discord.pinMessage(IDS.rulesChannel, sent.id);
    console.log(`✓ Posted and pinned #rules card (${sent.id})`);
  }

  console.log('\nDone! Verify with inspect_discord.');
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
