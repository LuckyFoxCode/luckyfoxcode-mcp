# luckyfoxcode-mcp — Project Brief

Local `stdio` MCP server (Node.js 24+, TypeScript, ESM) acting as a personal remote control for Telegram and Discord. Registered once in Antigravity, it can be called from any project workspace (`FoxSphere Nuxt`, `Soundcheck`, or personal chats).

## 1. Purpose & Scope

- **Projects supported:**
  - **FoxSphere Nuxt** — custom stream overlay, Twitch bot, and widgets.
  - **Soundcheck** — audio/podcast studio booking platform.
  - **Personal notes (optional future target)** — private Telegram channel (`notes`) for raw thoughts, links, drafts, and screenshots.
- **Goals:**
  - Remove friction when publishing updates, devlogs, ideas, and screenshots to Telegram and Discord.
  - Practice production TypeScript, Node.js, REST APIs, Zod boundary validation, secrets hygiene (`.env`), Biome, Vitest, and the Model Context Protocol (MCP).
- **Non-goals / Out of scope:**
  - No local LLMs (zero heavy CPU/GPU load on the workstation).
  - No 24/7 hosted bot runtime in this repo. Always-on tasks (e.g. automatic Twitch live notifications, auto-roles, viewer commands) stay outside this repo (e.g. JuniperBot).

## 2. Architecture Overview

- **Brain:** Antigravity understands the project context, drafts copy, and asks for explicit confirmation before public actions.
- **Hands:** `luckyfoxcode-mcp` runs locally over `stdio` only while Antigravity is open, using native `fetch` against the Telegram Bot API and Discord REST API (no heavy `discord.js` gateway client).

### Platform Read Capabilities & Style Memory

- **Discord (Bot REST API):** Can read full server structure (categories, channels, forum tags, roles, descriptions, pins) and prior message history (text, embeds, attachments). Requires **Message Content Intent** enabled in the Discord Developer Portal.
- **Telegram (Bot API):** Cannot read channel posts published before the bot joined (platform limitation). To capture prior style, export chat history manually from Telegram Desktop (JSON + optional photos) into gitignored `exports/`.
- Once inspected, capture tone, length, tags, emoji, and visual preferences in a concise `STYLE.md` guide.

## 3. Target Channel Conventions

### Discord Server (`LuckyCode` / `LuckyFoxCode`)

Keep rooms minimal and active. Category and channel names in the sidebar are in English; descriptions and community content inside are in Russian.

- **INFO**
  - `#rules` — pinned intro card with links (Twitch, Telegram, GitHub)
  - `#announcements` — short announcements (also suitable for JuniperBot Twitch alerts)
- **PROJECTS**
  - `#devlog` *(forum channel with tags: `FoxSphere`, `Soundcheck`, `Tools`, `Games`)* — concise progress notes with screenshots
  - `#ideas` *(forum channel)* — feature, widget, and project ideas from the owner and viewers
- **LOUNGE**
  - `#chat` — single general lounge channel
- **VOICE**
  - `Talk`
  - `Coding...`

*(Inspect the live Discord server first before proposing or applying any structural changes.)*

### Telegram Channels

Rule of thumb: **1 post = 1 clear thought** (hook line, 2–4 concise lines, optional image/screenshot, optional tag such as `#foxsphere` or `#soundcheck`).

- `luckyfoxcode` — public channel for polished updates and devlogs.
- `notes` *(optional, future)* — private channel for raw ideas, bookmarks, and screenshots.

## 4. Roadmap (Small Reviewable Slices)

### Sprint 1 — Foundation & Access *(done)*
- Repository initialized (`git init`), agent rules (`CLAUDE.md`, `AGENTS.md`, `GEMINI.md`, `.claude/rules/`), `.gitignore`, `.env.example`, and local `.env` populated with Telegram and Discord credentials.
- Engineering scaffold: `package.json` (`pnpm@12.18.0`, Node 24+), `tsconfig.json` (`typescript@6.0.3`, strict), `tsconfig.build.json`, `biome.json` (`@biomejs/biome`), `vitest.config.ts`, `.editorconfig`.

### Sprint 2 — Core MCP Server (TypeScript + Vitest) *(done)*
- [x] `src/config/` + unit tests: `zod`-validated env loader and target/channel alias registry.
- [x] `src/clients/` + unit tests: isolated `telegram` and `discord` REST clients (text, images via `FormData`, Discord inspection).
- [x] `src/services/` + unit tests: local image path/size validation, Telegram caption limits, target resolution.
- [x] `src/scripts/`: read-only Discord inspection script (first live API verification).
- [x] `src/index.ts`: `stdio` MCP server exposing:
  - `send_telegram({ target, text, imagePath?, parseMode? })`
  - `send_discord({ channelId, text?, title?, tagIds?, imagePath?, embed? })`
  - `inspect_discord({ channelId?, limit? })`
- [x] Registered globally in Antigravity (`mcp_config.json`) and verified tool discovery.

### Sprint 3 — Audit, Style & Discord Setup
- Run `inspect_discord()` and review any Telegram export in `exports/` to write `STYLE.md`.
- Review and apply approved Discord structure updates and pinned `#rules` card.
- Pin a short introductory post in Telegram.

### Sprint 4 — Optional Enhancements
- Local append-only post audit log (`data/history.jsonl`, gitignored).
- Draft devlogs from recent `git log` entries in `FoxSphere Nuxt` and `Soundcheck`.

## 5. Rules Reference

Engineering standards, Git policy, verification commands, and security invariants live in [`CLAUDE.md`](../CLAUDE.md) and `.claude/rules/`.
