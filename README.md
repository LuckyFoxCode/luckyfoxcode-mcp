# luckyfoxcode-mcp

![Node.js](https://img.shields.io/badge/Node.js_24+-5FA04E?style=flat&logo=nodedotjs&logoColor=white) ![TypeScript](https://img.shields.io/badge/TypeScript_6-3178C6?style=flat&logo=typescript&logoColor=white) ![MCP](https://img.shields.io/badge/MCP-stdio-18181B?style=flat) ![Zod](https://img.shields.io/badge/Zod_4-3E67B1?style=flat&logo=zod&logoColor=white) ![Biome](https://img.shields.io/badge/Biome_2-60A5FA?style=flat&logo=biome&logoColor=white) ![Vitest](https://img.shields.io/badge/Vitest-6E9F18?style=flat&logo=vitest&logoColor=white) ![Telegram](https://img.shields.io/badge/Telegram_Bot_API-26A5E4?style=flat&logo=telegram&logoColor=white) ![Discord](https://img.shields.io/badge/Discord_REST_v10-5865F2?style=flat&logo=discord&logoColor=white)

Local `stdio` **Model Context Protocol (MCP)** server for publishing updates, devlogs, ideas, and screenshots to **Telegram** and **Discord** — plus inspecting existing Discord server structure and message history — directly from any AI-assisted workspace.

Built as a thin, zero-hosting personal remote control: native `fetch`, strict TypeScript, Zod boundary validation, defensive token redaction, Biome, and Vitest unit tests.

## Features

- **`send_telegram`** — Publish text messages (`HTML` / `MarkdownV2`) or local images (`PNG`, `JPG`, `WEBP`, `GIF`) with captions to configured Telegram channel aliases (`luckyfoxcode`, optional private `notes`).
- **`send_discord`** — Send messages, embeds, and local image attachments to Discord channels, or create **forum post threads** with tags (`title` + `tagIds`).
- **`inspect_discord`** — Read-only inspection of guild metadata, channels (types, topics, forum tags), and recent message history.
- **Safety first** — `stdout` carries JSON-RPC exclusively (diagnostics go to `stderr`); tokens are redacted from every API and network error; secrets, exports, and logs are gitignored; `.env` resolves relative to `dist/index.js` so the server works from any workspace directory.

## Tech Stack

- **Runtime & Language:** Node.js 24+, pnpm 12, TypeScript 6 (`strict`, `noUncheckedIndexedAccess`, `verbatimModuleSyntax`), ESM
- **Protocol & Validation:** `@modelcontextprotocol/sdk`, Zod 4, dotenv
- **API Clients:** Native `fetch` + `FormData` + `AbortSignal.timeout` (Telegram Bot API & Discord REST v10, no heavy gateway SDK)
- **Code Quality & Testing:** Biome 2 (`biome check`: lint + format + import sorting) and Vitest (`@vitest/coverage-v8`)

## Project Structure

```text
src/
├── index.ts        # MCP stdio server wiring & thin tool handlers
├── config/         # Zod-validated env loader & target alias registry
├── clients/        # Isolated Telegram & Discord REST adapters + ApiError
├── services/       # Local image validation, platform limits, publishing orchestration
└── scripts/        # One-off CLIs (read-only Telegram & Discord inspection)
tests/
└── unit/           # Vitest unit tests (mocked fetch, no live API calls)
docs/
└── BRIEF.md        # Product brief, channel structure, and sprint roadmap
```

## Getting Started

Requires **Node.js >= 24** and **pnpm 12**.

```bash
pnpm install
Copy-Item .env.example .env   # macOS/Linux: cp .env.example .env
pnpm build
pnpm inspect                  # Read-only check: verifies Telegram getMe & inspects Discord
```

### Environment Variables

See [`.env.example`](.env.example):

- `TELEGRAM_BOT_TOKEN` — bot token from `@BotFather` (bot must be an admin with post permission in each target channel)
- `TELEGRAM_CHAT_ID_LUCKYFOXCODE` — public channel username (e.g. `@channel_name`) or numeric ID
- `TELEGRAM_CHAT_ID_NOTES` _(optional)_ — private personal channel numeric ID (`-100...`)
- `DISCORD_BOT_TOKEN` — Discord bot token (enable **Message Content Intent** in Developer Portal to read message history)
- `DISCORD_GUILD_ID` — target Discord server snowflake ID

### Connect to an MCP Client

Register the compiled server globally so it can be called from any project workspace:

```json
{
  "mcpServers": {
    "luckyfoxcode-mcp": {
      "command": "node",
      "args": ["/absolute/path/to/luckyfoxcode-mcp/dist/index.js"]
    }
  }
}
```

## Scripts

```bash
pnpm check           # Run Biome format + lint + import sorting
pnpm check:write     # Auto-fix Biome formatting, imports, and safe lint fixes
pnpm typecheck       # Run TypeScript check (tsc --noEmit)
pnpm test            # Run Vitest unit tests
pnpm test:coverage   # Run unit tests with coverage thresholds for src/config & src/services
pnpm build           # Compile TypeScript to dist/
pnpm start           # Run the stdio MCP server
pnpm inspect         # Read-only live check for Telegram and Discord
```
