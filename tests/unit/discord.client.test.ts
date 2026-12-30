import { describe, expect, it, vi } from 'vitest';
import { DiscordClient } from '../../src/clients/discord.js';
import { ApiError } from '../../src/clients/errors.js';

const TEST_TOKEN = 'SECRET_DISCORD_BOT_TOKEN';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('DiscordClient', () => {
  it('fetches guild metadata with Bot authorization header', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      jsonResponse({
        id: '123456789012345678',
        name: 'LuckyCode',
        description: null,
      }),
    );

    const client = new DiscordClient({ botToken: TEST_TOKEN, fetchImpl: fetchMock });
    const guild = await client.getGuild('123456789012345678');

    expect(guild).toEqual({
      id: '123456789012345678',
      name: 'LuckyCode',
      description: null,
    });

    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('https://discord.com/api/v10/guilds/123456789012345678');
    expect(new Headers(init?.headers).get('authorization')).toBe(`Bot ${TEST_TOKEN}`);
  });

  it('lists guild channels including forum tags', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      jsonResponse([
        {
          id: '200',
          name: 'devlog',
          type: 15,
          parent_id: '100',
          position: 2,
          topic: 'Project updates',
          available_tags: [{ id: 'tag-1', name: 'FoxSphere' }],
        },
      ]),
    );

    const client = new DiscordClient({ botToken: TEST_TOKEN, fetchImpl: fetchMock });
    const channels = await client.listChannels('123456789012345678');

    expect(channels).toEqual([
      {
        id: '200',
        name: 'devlog',
        type: 15,
        parentId: '100',
        position: 2,
        topic: 'Project updates',
        availableTags: [{ id: 'tag-1', name: 'FoxSphere' }],
      },
    ]);
  });

  it('lists channel messages and clamps limit into 1..100', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      jsonResponse([
        {
          id: 'msg-1',
          content: 'Hello world',
          timestamp: '2026-12-28T10:00:00.000Z',
          pinned: true,
          author: { username: 'luckyfox', bot: false },
          attachments: [{ filename: 'shot.png', content_type: 'image/png', size: 2048 }],
          embeds: [{ title: 'Rules' }],
        },
      ]),
    );

    const client = new DiscordClient({ botToken: TEST_TOKEN, fetchImpl: fetchMock });
    const messages = await client.listMessages('200', 500);

    expect(messages).toEqual([
      {
        id: 'msg-1',
        content: 'Hello world',
        timestamp: '2026-12-28T10:00:00.000Z',
        pinned: true,
        authorUsername: 'luckyfox',
        authorIsBot: false,
        attachments: [{ filename: 'shot.png', contentType: 'image/png', size: 2048 }],
        embedTitles: ['Rules'],
      },
    ]);

    const [url] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('https://discord.com/api/v10/channels/200/messages?limit=100');
  });

  it('sends JSON text and embed messages without attachments', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ id: '900', channel_id: '200' }));

    const client = new DiscordClient({ botToken: TEST_TOKEN, fetchImpl: fetchMock });
    const sent = await client.sendMessage({
      channelId: '200',
      content: 'Update',
      embed: { title: 'FoxSphere', description: 'New scene added' },
    });

    expect(sent).toEqual({ id: '900', channelId: '200' });
    const [, init] = fetchMock.mock.calls[0] ?? [];
    expect(JSON.parse(String(init?.body))).toEqual({
      content: 'Update',
      embeds: [{ title: 'FoxSphere', description: 'New scene added' }],
    });
  });

  it('uploads attachments using multipart payload_json and files[0]', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ id: '901', channel_id: '200' }));

    const client = new DiscordClient({ botToken: TEST_TOKEN, fetchImpl: fetchMock });
    const bytes = new Uint8Array([137, 80, 78, 71]);
    await client.sendMessage({
      channelId: '200',
      content: 'Screenshot',
      attachment: { bytes, filename: 'overlay.png', contentType: 'image/png' },
    });

    const [, init] = fetchMock.mock.calls[0] ?? [];
    expect(init?.body).toBeInstanceOf(FormData);
    const formData = init?.body as FormData;
    expect(JSON.parse(String(formData.get('payload_json')))).toEqual({
      content: 'Screenshot',
    });

    const file = formData.get('files[0]');
    expect(file).toBeInstanceOf(File);
    expect((file as File).name).toBe('overlay.png');
    expect((file as File).type).toBe('image/png');
  });

  it('creates a forum post thread with tags and optional attachment', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ id: 'thr-1', parent_id: '200', type: 11 }, 201));

    const client = new DiscordClient({ botToken: TEST_TOKEN, fetchImpl: fetchMock });
    const created = await client.createForumPost({
      channelId: '200',
      title: 'Overlay v2',
      content: 'Added compact HUD',
      appliedTagIds: ['tag-1'],
      attachment: {
        bytes: new Uint8Array([1, 2, 3]),
        filename: 'hud.png',
        contentType: 'image/png',
      },
    });

    expect(created).toEqual({ id: 'thr-1', channelId: '200' });
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('https://discord.com/api/v10/channels/200/threads');
    const formData = init?.body as FormData;
    expect(JSON.parse(String(formData.get('payload_json')))).toEqual({
      name: 'Overlay v2',
      message: { content: 'Added compact HUD' },
      applied_tags: ['tag-1'],
    });
  });

  it('throws ApiError with retryAfterSeconds on 429 and redacts token', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      jsonResponse(
        {
          message: `You are being rate limited (${TEST_TOKEN})`,
          retry_after: 2.5,
        },
        429,
      ),
    );

    const client = new DiscordClient({ botToken: TEST_TOKEN, fetchImpl: fetchMock });

    try {
      await client.listChannels('123456789012345678');
      expect.fail('Expected ApiError');
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      const apiError = error as ApiError;
      expect(apiError.provider).toBe('discord');
      expect(apiError.status).toBe(429);
      expect(apiError.retryAfterSeconds).toBe(2.5);
      expect(apiError.message).not.toContain(TEST_TOKEN);
      expect(apiError.message).toContain('[REDACTED]');
    }
  });

  it('throws ApiError on non-JSON responses', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('Bad Gateway', { status: 502 }));

    const client = new DiscordClient({ botToken: TEST_TOKEN, fetchImpl: fetchMock });

    await expect(client.getGuild('123456789012345678')).rejects.toMatchObject({
      name: 'ApiError',
      provider: 'discord',
      status: 502,
    });
  });

  it('updates guild description with PATCH', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      jsonResponse({
        id: '123456789012345678',
        name: 'LuckyCode',
        description: 'Code, streams, projects',
      }),
    );

    const client = new DiscordClient({ botToken: TEST_TOKEN, fetchImpl: fetchMock });
    const updated = await client.updateGuild({
      guildId: '123456789012345678',
      description: 'Code, streams, projects',
    });

    expect(updated.description).toBe('Code, streams, projects');
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('https://discord.com/api/v10/guilds/123456789012345678');
    expect(init?.method).toBe('PATCH');
    expect(JSON.parse(String(init?.body))).toEqual({ description: 'Code, streams, projects' });
  });

  it('creates a forum channel with tags, layout, and permission overwrites', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      jsonResponse({
        id: '300',
        name: 'devlog',
        type: 15,
        parent_id: '100',
        position: 0,
        topic: 'Project updates',
        available_tags: [{ id: 'tag-1', name: 'FoxSphere' }],
      }),
    );

    const client = new DiscordClient({ botToken: TEST_TOKEN, fetchImpl: fetchMock });
    const channel = await client.createChannel({
      guildId: '123456789012345678',
      name: 'devlog',
      type: 15,
      parentId: '100',
      position: 0,
      topic: 'Project updates',
      defaultForumLayout: 2,
      defaultSortOrder: 0,
      availableTags: [{ name: 'FoxSphere', emojiName: '🍀', moderated: true }],
      permissionOverwrites: [{ id: '123456789012345678', type: 0, allow: '0', deny: '2048' }],
    });

    expect(channel.id).toBe('300');
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('https://discord.com/api/v10/guilds/123456789012345678/channels');
    expect(init?.method).toBe('POST');
    expect(JSON.parse(String(init?.body))).toEqual({
      name: 'devlog',
      type: 15,
      parent_id: '100',
      position: 0,
      topic: 'Project updates',
      default_forum_layout: 2,
      default_sort_order: 0,
      available_tags: [{ name: 'FoxSphere', moderated: true, emoji_name: '🍀' }],
      permission_overwrites: [{ id: '123456789012345678', type: 0, allow: '0', deny: '2048' }],
    });
  });

  it('updates an existing channel with PATCH', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      jsonResponse({
        id: '200',
        name: 'rules',
        type: 0,
        parent_id: '100',
        position: 0,
        topic: 'Server rules',
      }),
    );

    const client = new DiscordClient({ botToken: TEST_TOKEN, fetchImpl: fetchMock });
    const updated = await client.updateChannel({
      channelId: '200',
      name: 'rules',
      parentId: '100',
      position: 0,
      topic: 'Server rules',
    });

    expect(updated.name).toBe('rules');
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('https://discord.com/api/v10/channels/200');
    expect(init?.method).toBe('PATCH');
  });

  it('handles 204 No Content for deleteChannel, deleteMessage, and pinMessage', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    const client = new DiscordClient({ botToken: TEST_TOKEN, fetchImpl: fetchMock });
    await client.deleteChannel('999');
    await client.deleteMessage('200', '888');
    await client.pinMessage('200', '777');

    expect(fetchMock.mock.calls[0]?.[0]).toBe('https://discord.com/api/v10/channels/999');
    expect(fetchMock.mock.calls[0]?.[1]?.method).toBe('DELETE');
    expect(fetchMock.mock.calls[1]?.[0]).toBe(
      'https://discord.com/api/v10/channels/200/messages/888',
    );
    expect(fetchMock.mock.calls[1]?.[1]?.method).toBe('DELETE');
    expect(fetchMock.mock.calls[2]?.[0]).toBe('https://discord.com/api/v10/channels/200/pins/777');
    expect(fetchMock.mock.calls[2]?.[1]?.method).toBe('PUT');
  });
});
