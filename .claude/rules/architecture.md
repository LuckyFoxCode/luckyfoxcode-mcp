---
description: Layered architecture, import boundaries, error handling, and Telegram/Discord gotchas. Always active.
---

# Architecture

## Layer Layout & Import Boundaries

Keep layers strictly separated so pure logic stays testable without network I/O or live tokens:

```text
src/
├── index.ts        # MCP server wiring (stdio transport) & thin tool handlers
├── config/         # zod-validated env vars & target/channel alias registry
├── clients/        # Isolated HTTP/SDK adapters (telegram, discord)
├── services/       # Orchestration, formatting, image/caption validation, audit log
└── scripts/        # One-off maintenance CLIs (e.g. Discord inspect/apply)
tests/
└── unit/           # Vitest unit tests (mocked clients/fetch, no live APIs)
```

Allowed dependency direction (inner layers never import outer layers):

- `src/index.ts` → `src/config/`, `src/services/`, `src/clients/`
- `src/scripts/` → `src/config/`, `src/services/`, `src/clients/`
- `src/services/` → `src/config/`, client interfaces (no raw `fetch` or `process.env`)
- `src/clients/` → typed errors and validated DTOs (no `process.env`, no MCP SDK)
- `src/config/` → `zod` + `dotenv` only

## Coding Standards

- TypeScript strictness: `strict: true`, `noUncheckedIndexedAccess: true`, `verbatimModuleSyntax: true`, ESM (`"type": "module"`).
- Validate every external boundary (`process.env`, MCP tool arguments, API payloads, file paths) with `zod`.
- Avoid `any` and unsafe type casts; model API responses and errors explicitly with discriminated unions or typed error classes carrying HTTP status and actionable context (never raw tokens or auth headers).
- Keep functions small, cohesive, and single-purpose. Handle every error explicitly—no empty `catch` blocks or silent fallbacks.

## Critical Platform Gotchas

- **MCP `stdout` purity:** `stdout` carries JSON-RPC stdio traffic exclusively. Every diagnostic log must go to `stderr` (`console.error`).
- **Telegram history limit:** Bot API cannot read posts published before the bot joined a channel. Use a manual Telegram Desktop JSON export in gitignored `exports/` to analyze prior style.
- **Telegram media captions:** Enforce Telegram caption length limits before calling the API (split or fail clearly rather than truncating silently).
- **Discord message reading:** Reading message text requires `Message Content Intent` enabled in the Discord Developer Portal.
- **Discord forum channels:** Creating a post in a forum channel creates a thread with optional tag IDs resolved against the channel's configured `available_tags`.
- **Image path safety:** Verify that local image paths exist, are regular files, use supported image extensions, and respect Telegram/Discord size limits before reading or uploading.
- **Confirmation gate:** Public-channel publishing and Discord structure mutations require showing the exact draft or change plan to the user before execution (unless explicitly instructed to run immediately).
